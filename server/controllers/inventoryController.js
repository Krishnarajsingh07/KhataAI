'use strict';
const mongoose = require('mongoose');
const Service = require('../models/Service');
const { STOCK_MOVEMENT_TYPES } = require('../models/StockMovement');
const { resolveReportingRange, serializeReportingRange } = require('../utils/reportingRange');
const { businessFilter } = require('../middleware/businessScope');
const inventoryService = require('../services/inventoryService');

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected.' });
    return false;
  }
  return true;
};

const handleError = (res, err, scope) => {
  if (err.status) {
    return res.status(err.status).json({ success: false, message: err.message, details: err.details });
  }
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: Object.values(err.errors).map((e) => e.message).join('. '),
    });
  }
  if (err.code === 11000) {
    return res.status(200).json({ success: true, duplicate: true, message: 'This stock movement was already applied.' });
  }
  console.error(`${scope}:`, err.message);
  return res.status(500).json({ success: false, message: 'Internal server error.' });
};

const uniqueKey = (prefix) =>
  `${prefix}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`;

const isValidDate = (value) => {
  const d = new Date(value);
  return !Number.isNaN(d.getTime());
};

const loadOwnedService = async (serviceId, userId, res, scope = {}) => {
  if (!serviceId || !mongoose.Types.ObjectId.isValid(serviceId)) {
    res.status(400).json({ success: false, message: 'A valid serviceId is required.' });
    return null;
  }
  const service = await Service.findOne({ _id: serviceId, owner: userId, ...scope });
  if (!service) {
    res.status(404).json({ success: false, message: 'Product not found.' });
    return null;
  }
  return service;
};

/**
 * Shared validation for every stock write.
 * Returns { error } (string) when the payload is unusable.
 */
const parseStockPayload = (body = {}) => {
  const quantity = Number(body.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) return { error: 'Quantity must be greater than 0.' };
  if (quantity > 1000000000) return { error: 'Quantity is too large.' };

  const direction = body.direction;
  if (direction !== undefined && !['in', 'out'].includes(direction)) {
    return { error: 'Direction must be "in" or "out".' };
  }

  let unitCost = 0;
  if (body.unitCost !== undefined && body.unitCost !== null && body.unitCost !== '') {
    unitCost = Number(body.unitCost);
    if (!Number.isFinite(unitCost) || unitCost < 0) return { error: 'Unit cost cannot be negative.' };
  }

  let expiryDate = null;
  if (body.expiryDate) {
    if (!isValidDate(body.expiryDate)) return { error: 'Invalid expiry date.' };
    expiryDate = new Date(body.expiryDate);
  }

  let movementDate = new Date();
  if (body.movementDate) {
    if (!isValidDate(body.movementDate)) return { error: 'Invalid movement date.' };
    movementDate = new Date(body.movementDate);
  }

  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  const supplier = typeof body.supplier === 'string' ? body.supplier.trim().slice(0, 80) : '';
  const supplierPhone = typeof body.supplierPhone === 'string' ? body.supplierPhone.trim().slice(0, 15) : '';

  return { quantity, direction, unitCost, expiryDate, movementDate, reason, supplier, supplierPhone };
};

// ─────────────────────────────────────────────────────────────────────────────
// READS
// ─────────────────────────────────────────────────────────────────────────────

const getOverview = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const range = resolveReportingRange(req.query);
    if (range.error) return res.status(400).json({ success: false, message: range.error });

    const data = await inventoryService.getOverview(req.user._id, range, businessFilter(req));
    return res.status(200).json({ success: true, range: serializeReportingRange(range), ...data });
  } catch (err) {
    return handleError(res, err, 'inventory getOverview');
  }
};

const getProducts = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const range = resolveReportingRange(req.query);
    if (range.error) return res.status(400).json({ success: false, message: range.error });

    const data = await inventoryService.getProductStock(req.user._id, range, businessFilter(req));
    return res.status(200).json({ success: true, range: serializeReportingRange(range), ...data });
  } catch (err) {
    return handleError(res, err, 'inventory getProducts');
  }
};

const getCatalogue = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const data = await inventoryService.getCatalogue(req.user._id, businessFilter(req));
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return handleError(res, err, 'inventory getCatalogue');
  }
};

const getMovements = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const { serviceId, type } = req.query;

    if (serviceId && !mongoose.Types.ObjectId.isValid(serviceId)) {
      return res.status(400).json({ success: false, message: 'Invalid serviceId.' });
    }
    if (type && !STOCK_MOVEMENT_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: `Invalid type. Allowed: ${STOCK_MOVEMENT_TYPES.join(', ')}.` });
    }

    // Optional date window — reuses the same IST presets as the analytics pages.
    let start = null;
    let end = null;
    if (req.query.range || req.query.startDate || req.query.endDate) {
      const range = resolveReportingRange(req.query);
      if (range.error) return res.status(400).json({ success: false, message: range.error });
      start = range.start;
      end = range.end;
    }

    const data = await inventoryService.getMovements(req.user._id, {
      serviceId,
      type,
      start,
      end,
      page: req.query.page,
      limit: req.query.limit,
    }, businessFilter(req));
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return handleError(res, err, 'inventory getMovements');
  }
};

const getProductHistory = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid product ID.' });
    }
    const data = await inventoryService.getProductHistory(req.user._id, req.params.id, {
      page: req.query.page,
      limit: req.query.limit,
    }, businessFilter(req));
    if (data.notFound) return res.status(404).json({ success: false, message: 'Product not found.' });
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return handleError(res, err, 'inventory getProductHistory');
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// WRITES — all transactional and idempotent
// ─────────────────────────────────────────────────────────────────────────────

/** Wraps one manual stock operation in a transaction. */
const runStockWrite = async (req, res, { prefix, build }) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    if (!checkDB(res)) {
      await session.abortTransaction();
      session.endSession();
      return undefined;
    }

    const service = await loadOwnedService(req.body?.serviceId, req.user._id, res, businessFilter(req));
    if (!service) {
      await session.abortTransaction();
      session.endSession();
      return undefined;
    }

    const result = await inventoryService.recordMovement({
      owner: req.user._id,
      service,
      business: req.businessId || service.business || null,
      session,
      dedupeKey: uniqueKey(prefix),
      ...build(),
    });

    await session.commitTransaction();
    session.endSession();

    return res.status(201).json({
      success: true,
      message: 'Stock updated.',
      movement: result.movement,
      product: {
        _id: String(result.service._id),
        name: result.service.name,
        unit: result.service.unit,
        stockQuantity: Math.round((result.service.stockQuantity || 0) * 100) / 100,
        trackInventory: Boolean(result.service.trackInventory),
      },
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    return handleError(res, err, 'inventory stock write');
  }
};

/** "Add new stock" / "Purchase stock" — increases inventory. */
const addStock = async (req, res) => {
  const payload = parseStockPayload(req.body);
  if (payload.error) return res.status(400).json({ success: false, message: payload.error });

  const rawType = req.body?.type === 'opening' ? 'opening' : 'purchase';
  return runStockWrite(req, res, {
    prefix: rawType,
    build: () => ({
      type: rawType,
      direction: 'in',
      quantity: payload.quantity,
      unitCost: payload.unitCost,
      reason: payload.reason,
      supplier: payload.supplier,
      supplierPhone: payload.supplierPhone,
      expiryDate: payload.expiryDate,
      movementDate: payload.movementDate,
    }),
  });
};

/** Manual correction: damage, theft, recount. Reason is required. */
const adjustStock = async (req, res) => {
  const payload = parseStockPayload(req.body);
  if (payload.error) return res.status(400).json({ success: false, message: payload.error });
  if (!payload.direction) {
    return res.status(400).json({ success: false, message: 'Direction ("in" or "out") is required for an adjustment.' });
  }
  if (!payload.reason) {
    return res.status(400).json({ success: false, message: 'A reason is required for a stock adjustment.' });
  }

  return runStockWrite(req, res, {
    prefix: 'adjustment',
    build: () => ({
      type: 'adjustment',
      direction: payload.direction,
      quantity: payload.quantity,
      reason: payload.reason,
      movementDate: payload.movementDate,
    }),
  });
};

/** Customer return (in) or goods returned to the supplier (out). */
const returnStock = async (req, res) => {
  const payload = parseStockPayload(req.body);
  if (payload.error) return res.status(400).json({ success: false, message: payload.error });
  if (!payload.direction) {
    return res.status(400).json({ success: false, message: 'Direction ("in" or "out") is required for a return.' });
  }
  if (!payload.reason) {
    return res.status(400).json({ success: false, message: 'A reason is required for a stock return.' });
  }

  const customerId = req.body?.customerId;
  if (customerId && !mongoose.Types.ObjectId.isValid(customerId)) {
    return res.status(400).json({ success: false, message: 'Invalid customerId.' });
  }

  return runStockWrite(req, res, {
    prefix: 'return',
    build: () => ({
      type: payload.direction === 'in' ? 'return_in' : 'return_out',
      direction: payload.direction,
      quantity: payload.quantity,
      unitCost: payload.unitCost,
      reason: payload.reason,
      supplier: payload.supplier,
      supplierPhone: payload.supplierPhone,
      expiryDate: payload.expiryDate,
      movementDate: payload.movementDate,
      customer: customerId || null,
    }),
  });
};

module.exports = {
  getOverview,
  getProducts,
  getCatalogue,
  getMovements,
  getProductHistory,
  addStock,
  adjustStock,
  returnStock,
};
