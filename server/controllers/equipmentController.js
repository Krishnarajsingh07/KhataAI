'use strict';
const mongoose = require('mongoose');
const Equipment = require('../models/Equipment');
const EquipmentUsage = require('../models/EquipmentUsage');
const { EQUIPMENT_STATUSES } = require('../models/Equipment');
const { USAGE_UNITS } = require('../models/EquipmentUsage');
const { businessFilter } = require('../middleware/businessScope');

/**
 * Equipment Management (tractor / machinery businesses).
 *
 * Every handler is strictly business-scoped: `attachBusinessScope` has already
 * verified the business belongs to the caller, and every query additionally
 * filters by that business. Cross-business access is impossible.
 */

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected.' });
    return false;
  }
  return true;
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const requireBusiness = (req, res) => {
  if (!req.businessId) {
    res.status(400).json({ success: false, message: 'businessId is required for equipment operations.' });
    return false;
  }
  return true;
};

const serialize = (e) => ({
  _id: e._id,
  business: e.business,
  name: e.name,
  type: e.type,
  registrationNumber: e.registrationNumber,
  hourlyRate: e.hourlyRate,
  fixedServiceRate: e.fixedServiceRate,
  status: e.status,
  notes: e.notes,
  isActive: e.isActive,
  createdAt: e.createdAt,
  updatedAt: e.updatedAt,
});

/** Resolve an equipment doc that belongs to THIS owner AND business. */
const assertEquipmentOwner = async (equipmentId, ownerId, businessId, res) => {
  if (!mongoose.Types.ObjectId.isValid(equipmentId)) {
    res.status(400).json({ success: false, message: 'Invalid equipment ID.' });
    return null;
  }
  const equipment = await Equipment.findOne({ _id: equipmentId, owner: ownerId, business: businessId });
  if (!equipment) {
    res.status(404).json({ success: false, message: 'Equipment not found in this business.' });
    return null;
  }
  return equipment;
};

const parseEquipmentInput = (body = {}, { isUpdate = false } = {}) => {
  const fields = {};

  if (!isUpdate || body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return { error: 'Equipment name is required.' };
    fields.name = name;
  }
  if (body.type !== undefined) fields.type = typeof body.type === 'string' ? body.type.trim().slice(0, 60) : '';
  if (body.registrationNumber !== undefined) {
    fields.registrationNumber = typeof body.registrationNumber === 'string' ? body.registrationNumber.trim().slice(0, 30) : '';
  }

  for (const rateField of ['hourlyRate', 'fixedServiceRate']) {
    if (body[rateField] !== undefined && body[rateField] !== null && body[rateField] !== '') {
      const v = Number(body[rateField]);
      if (!Number.isFinite(v) || v < 0) return { error: 'Rates cannot be negative.' };
      fields[rateField] = round2(v);
    }
  }

  if (body.status !== undefined) {
    if (!EQUIPMENT_STATUSES.includes(body.status)) return { error: 'Invalid equipment status.' };
    fields.status = body.status;
  }
  if (body.notes !== undefined) fields.notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
  if (body.isActive !== undefined) fields.isActive = Boolean(body.isActive);

  return { fields };
};

// ─── GET /api/equipment ────────────────────────────────────────────────────
const listEquipment = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    if (!requireBusiness(req, res)) return;

    const { status, search } = req.query;
    const filter = { owner: req.user._id, ...businessFilter(req) };
    if (status && EQUIPMENT_STATUSES.includes(status)) filter.status = status;
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { type: regex }, { registrationNumber: regex }];
    }

    const [equipment, usageAgg] = await Promise.all([
      Equipment.find(filter).sort({ name: 1 }).lean(),
      EquipmentUsage.aggregate([
        { $match: { owner: req.user._id, business: req.businessId } },
        { $group: { _id: '$equipment', hours: { $sum: '$quantity' }, revenue: { $sum: '$amount' }, records: { $sum: 1 } } },
      ]),
    ]);

    const usageById = new Map(usageAgg.map((r) => [String(r._id), r]));
    const rows = equipment.map((e) => {
      const u = usageById.get(String(e._id)) || {};
      return {
        ...serialize(e),
        totalUsage: round2(u.hours || 0),
        totalHours: round2(u.hours || 0),
        totalRevenue: round2(u.revenue || 0),
        usageRecords: u.records || 0,
      };
    });

    return res.status(200).json({ success: true, count: rows.length, equipment: rows });
  } catch (err) {
    console.error('listEquipment:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── POST /api/equipment ───────────────────────────────────────────────────
const createEquipment = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    if (!requireBusiness(req, res)) return;

    const { fields, error } = parseEquipmentInput(req.body, { isUpdate: false });
    if (error) return res.status(400).json({ success: false, message: error });

    const equipment = await Equipment.create({
      ...fields,
      owner: req.user._id,
      business: req.businessId,
    });
    return res.status(201).json({ success: true, message: 'Equipment added.', equipment: serialize(equipment) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ success: false, message: 'Equipment with this name already exists in this business.' });
    if (err.name === 'ValidationError') return res.status(400).json({ success: false, message: Object.values(err.errors).map((e) => e.message).join('. ') });
    console.error('createEquipment:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/equipment/:id ────────────────────────────────────────────────
const getEquipment = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    if (!requireBusiness(req, res)) return;

    const equipment = await assertEquipmentOwner(req.params.id, req.user._id, req.businessId, res);
    if (!equipment) return;

    const usage = await EquipmentUsage.find({ owner: req.user._id, business: req.businessId, equipment: equipment._id })
      .sort({ usageDate: -1, createdAt: -1 })
      .limit(100)
      .lean();

    const totals = usage.reduce(
      (acc, u) => ({ hours: round2(acc.hours + (u.quantity || 0)), revenue: round2(acc.revenue + (u.amount || 0)) }),
      { hours: 0, revenue: 0 }
    );

    return res.status(200).json({
      success: true,
      equipment: serialize(equipment),
      usageSummary: { ...totals, records: usage.length },
      usage,
    });
  } catch (err) {
    console.error('getEquipment:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── PUT /api/equipment/:id ────────────────────────────────────────────────
const updateEquipment = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    if (!requireBusiness(req, res)) return;

    const equipment = await assertEquipmentOwner(req.params.id, req.user._id, req.businessId, res);
    if (!equipment) return;

    const { fields, error } = parseEquipmentInput(req.body, { isUpdate: true });
    if (error) return res.status(400).json({ success: false, message: error });

    Object.assign(equipment, fields);
    await equipment.save();
    return res.status(200).json({ success: true, message: 'Equipment updated.', equipment: serialize(equipment) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ success: false, message: 'Equipment with this name already exists in this business.' });
    if (err.name === 'ValidationError') return res.status(400).json({ success: false, message: Object.values(err.errors).map((e) => e.message).join('. ') });
    console.error('updateEquipment:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── DELETE /api/equipment/:id ─────────────────────────────────────────────
const deleteEquipment = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    if (!requireBusiness(req, res)) return;

    const equipment = await assertEquipmentOwner(req.params.id, req.user._id, req.businessId, res);
    if (!equipment) return;

    equipment.isActive = false;
    equipment.status = 'maintenance';
    await equipment.save();
    return res.status(200).json({ success: true, message: 'Equipment removed.' });
  } catch (err) {
    console.error('deleteEquipment:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── POST /api/equipment/usage ─────────────────────────────────────────────
const createUsage = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    if (!requireBusiness(req, res)) return;

    const { equipmentId, customerId, servicePerformed, unit = 'hour', quantity, rate, usageDate, notes } = req.body || {};

    const equipment = await assertEquipmentOwner(equipmentId, req.user._id, req.businessId, res);
    if (!equipment) return;

    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return res.status(400).json({ success: false, message: 'Usage quantity must be greater than 0.' });
    if (!USAGE_UNITS.includes(unit)) return res.status(400).json({ success: false, message: `Unit must be one of: ${USAGE_UNITS.join(', ')}.` });

    // Rate defaults to the equipment's stored rate for the chosen unit.
    const resolvedRate = rate !== undefined && rate !== null && rate !== ''
      ? Number(rate)
      : (unit === 'fixed' ? equipment.fixedServiceRate : equipment.hourlyRate);
    if (!Number.isFinite(resolvedRate) || resolvedRate < 0) return res.status(400).json({ success: false, message: 'Rate cannot be negative.' });

    let customer = null;
    if (customerId) {
      if (!mongoose.Types.ObjectId.isValid(customerId)) return res.status(400).json({ success: false, message: 'Invalid customer ID.' });
      const Customer = require('../models/Customer');
      customer = await Customer.findOne({ _id: customerId, owner: req.user._id, business: req.businessId }).select('_id');
      if (!customer) return res.status(404).json({ success: false, message: 'Customer not found in this business.' });
    }

    const parsedDate = usageDate ? new Date(usageDate) : new Date();
    if (Number.isNaN(parsedDate.getTime())) return res.status(400).json({ success: false, message: 'Invalid usage date.' });

    const usage = await EquipmentUsage.create({
      owner: req.user._id,
      business: req.businessId,
      equipment: equipment._id,
      equipmentName: equipment.name,
      customer: customer ? customer._id : null,
      servicePerformed: typeof servicePerformed === 'string' ? servicePerformed.trim().slice(0, 200) : '',
      unit,
      quantity: round2(qty),
      rate: round2(resolvedRate),
      amount: round2(qty * resolvedRate),
      usageDate: parsedDate,
      notes: typeof notes === 'string' ? notes.trim().slice(0, 500) : '',
    });

    return res.status(201).json({ success: true, message: 'Equipment usage recorded.', usage });
  } catch (err) {
    if (err.name === 'ValidationError') return res.status(400).json({ success: false, message: Object.values(err.errors).map((e) => e.message).join('. ') });
    console.error('createUsage:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/equipment/usage ──────────────────────────────────────────────
const listUsage = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    if (!requireBusiness(req, res)) return;

    const filter = { owner: req.user._id, ...businessFilter(req) };
    if (req.query.equipmentId && mongoose.Types.ObjectId.isValid(req.query.equipmentId)) {
      filter.equipment = req.query.equipmentId;
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));

    const [usage, total] = await Promise.all([
      EquipmentUsage.find(filter)
        .populate('equipment', 'name type registrationNumber')
        .populate('customer', 'name phone')
        .sort({ usageDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      EquipmentUsage.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: usage.length,
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      usage,
    });
  } catch (err) {
    console.error('listUsage:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

module.exports = {
  listEquipment,
  createEquipment,
  getEquipment,
  updateEquipment,
  deleteEquipment,
  createUsage,
  listUsage,
};
