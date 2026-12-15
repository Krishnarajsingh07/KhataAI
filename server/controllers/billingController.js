'use strict';
const mongoose = require('mongoose');
const Bill        = require('../models/Bill');
const Service     = require('../models/Service');
const Transaction = require('../models/Transaction');
const { BILLING_UNITS }                            = require('../models/Service');
const { BILL_PAYMENT_STATUSES, BILL_PAYMENT_METHODS } = require('../models/Bill');
const Customer    = require('../models/Customer');
const inventoryService = require('../services/inventoryService');
const billService = require('../services/billService');
const { businessFilter } = require('../middleware/businessScope');
const { billTypeForBusinessType } = require('../config/businessModules');
const { istStartOfDay, istEndOfDay } = require('../utils/analyticsDate');

// ─── Shared helpers ────────────────────────────────────────────────────────

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected.' });
    return false;
  }
  return true;
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const assertServiceOwner = async (serviceId, userId, res, scope = {}) => {
  if (!mongoose.Types.ObjectId.isValid(serviceId)) {
    res.status(400).json({ success: false, message: 'Invalid service ID.' });
    return null;
  }
  const s = await Service.findOne({ _id: serviceId, owner: userId, ...scope });
  if (!s) { res.status(404).json({ success: false, message: 'Service not found.' }); return null; }
  return s;
};

/**
 * When the request is business-scoped, a bill from another business must be
 * invisible. Returns true when access is allowed (and already responded to
 * otherwise).
 */
const assertBillInScope = (bill, req, res) => {
  if (req.businessId && (!bill.business || bill.business.toString() !== req.businessId.toString())) {
    res.status(404).json({ success: false, message: 'Bill not found.' });
    return false;
  }
  return true;
};

/**
 * Validates the optional Inventory Intelligence fields shared by service
 * create/update. Only the fields actually present in the request are returned,
 * so partial updates never reset other inventory settings.
 * `stockQuantity` is intentionally NOT settable here — it is owned by the stock
 * ledger (services/inventoryService.js).
 */
const parseInventoryFields = (body) => {
  const fields = {};

  if (body.minStockLevel !== undefined && body.minStockLevel !== null && body.minStockLevel !== '') {
    const v = Number(body.minStockLevel);
    if (!Number.isFinite(v) || v < 0) return { error: 'Minimum stock level cannot be negative.' };
    fields.minStockLevel = round2(v);
  }
  if (body.costPrice !== undefined && body.costPrice !== null && body.costPrice !== '') {
    const v = Number(body.costPrice);
    if (!Number.isFinite(v) || v < 0) return { error: 'Cost price cannot be negative.' };
    fields.costPrice = round2(v);
  }
  if (body.expiryDate !== undefined) {
    if (body.expiryDate === null || body.expiryDate === '') {
      fields.expiryDate = null;
    } else {
      const d = new Date(body.expiryDate);
      if (Number.isNaN(d.getTime())) return { error: 'Invalid expiry date.' };
      fields.expiryDate = d;
    }
  }
  if (typeof body.supplier === 'string') fields.supplier = body.supplier.trim().slice(0, 80);
  if (typeof body.supplierPhone === 'string') fields.supplierPhone = body.supplierPhone.trim().slice(0, 15);
  if (body.trackInventory !== undefined) fields.trackInventory = Boolean(body.trackInventory);
  if (body.allowNegativeStock !== undefined) fields.allowNegativeStock = Boolean(body.allowNegativeStock);

  return { fields };
};

// ─────────────────────────────────────────────────────────────────────────────
// SERVICE CRUD
// ─────────────────────────────────────────────────────────────────────────────

const createService = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const { name, rate, unit, customUnit, description, category, brand, isEquipment } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim())
      return res.status(400).json({ success: false, message: 'Service name is required.' });

    if (!unit || !BILLING_UNITS.includes(unit))
      return res.status(400).json({ success: false, message: `Unit must be one of: ${BILLING_UNITS.join(', ')}.` });

    if (unit === 'custom' && (!customUnit || typeof customUnit !== 'string' || !customUnit.trim()))
      return res.status(400).json({ success: false, message: 'Custom unit label is required when unit is "custom".' });

    const parsedRate = Number(rate);
    if (!rate || !Number.isFinite(parsedRate) || parsedRate <= 0)
      return res.status(400).json({ success: false, message: 'Rate must be a positive number.' });

    const inv = parseInventoryFields(req.body || {});
    if (inv.error) return res.status(400).json({ success: false, message: inv.error });

    const service = await Service.create({
      owner:       req.user._id,
      business:    req.businessId || null,
      name:        name.trim(),
      rate:        round2(parsedRate),
      unit,
      customUnit:  unit === 'custom' ? customUnit.trim() : '',
      description: typeof description === 'string' ? description.trim() : '',
      category:    typeof category === 'string' ? category.trim().slice(0, 60) : '',
      brand:       typeof brand === 'string' ? brand.trim().slice(0, 60) : '',
      isEquipment: Boolean(isEquipment),
      ...inv.fields,
    });
    return res.status(201).json({ success: true, service });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ success: false, message: 'A service with this name already exists.' });
    if (err.name === 'ValidationError') return res.status(400).json({ success: false, message: Object.values(err.errors).map((e) => e.message).join('. ') });
    console.error('createService:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

const getServices = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const services = await Service.find({ owner: req.user._id, ...businessFilter(req), isActive: true }).sort({ name: 1 });
    return res.status(200).json({ success: true, count: services.length, services });
  } catch (err) {
    console.error('getServices:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

const updateService = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const service = await assertServiceOwner(req.params.id, req.user._id, res, businessFilter(req));
    if (!service) return;

    const { name, rate, unit, customUnit, description, category, brand, isEquipment } = req.body || {};
    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) return res.status(400).json({ success: false, message: 'Service name cannot be empty.' });
      service.name = name.trim();
    }
    if (rate !== undefined) {
      const p = Number(rate);
      if (!Number.isFinite(p) || p <= 0) return res.status(400).json({ success: false, message: 'Rate must be a positive number.' });
      service.rate = round2(p);
    }
    if (unit !== undefined) {
      if (!BILLING_UNITS.includes(unit)) return res.status(400).json({ success: false, message: `Unit must be one of: ${BILLING_UNITS.join(', ')}.` });
      if (unit === 'custom' && (!customUnit || typeof customUnit !== 'string' || !customUnit.trim()))
        return res.status(400).json({ success: false, message: 'Custom unit label is required.' });
      service.unit = unit;
      service.customUnit = unit === 'custom' ? customUnit.trim() : '';
    }
    if (description !== undefined) service.description = typeof description === 'string' ? description.trim() : '';
    if (category !== undefined) service.category = typeof category === 'string' ? category.trim().slice(0, 60) : '';
    if (brand !== undefined) service.brand = typeof brand === 'string' ? brand.trim().slice(0, 60) : '';
    if (isEquipment !== undefined) service.isEquipment = Boolean(isEquipment);

    const inv = parseInventoryFields(req.body || {});
    if (inv.error) return res.status(400).json({ success: false, message: inv.error });
    Object.assign(service, inv.fields);

    await service.save();
    return res.status(200).json({ success: true, message: 'Service updated.', service });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ success: false, message: 'A service with this name already exists.' });
    if (err.name === 'ValidationError') return res.status(400).json({ success: false, message: Object.values(err.errors).map((e) => e.message).join('. ') });
    console.error('updateService:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

const deleteService = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const service = await assertServiceOwner(req.params.id, req.user._id, res, businessFilter(req));
    if (!service) return;
    service.isActive = false;
    await service.save();
    return res.status(200).json({ success: true, message: 'Service deleted.' });
  } catch (err) {
    console.error('deleteService:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// BILL CRUD
// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /api/billing/bills
 * Ownership checks, the DB transaction, ledger entries and inventory deduction
 * now live in services/billService.js so the OCR "confirmed bill" flow reuses
 * exactly the same logic. This handler only maps the result to HTTP.
 */
const createBill = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    // billType is derived from the selected business's type, never trusted from
    // the client, so shop and tractor billing can never be mixed.
    if (!req.businessId) {
      return res.status(400).json({ success: false, message: 'Select a business to save this bill.' });
    }
    const billType = req.businessType
      ? billTypeForBusinessType(req.businessType)
      : (req.body?.billType === 'tractor' ? 'tractor' : 'shop');
    const { bill, invoiceNumber, stockDeducted } = await billService.createBillForUser({
      ownerId: req.user._id,
      businessId: req.businessId,
      billType,
      input: req.body || {},
    });
    return res.status(201).json({
      success: true,
      message: 'Bill created successfully.',
      bill,
      invoiceNumber,
      stockDeducted,
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message, details: err.details });
    if (err.name === 'ValidationError') return res.status(400).json({ success: false, message: Object.values(err.errors).map((e) => e.message).join('. ') });
    console.error('createBill:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

const getBills = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const { customerId, paymentStatus, status, billType, search, from, to, page = 1, limit = 20 } = req.query;
    const filter = { owner: req.user._id, ...businessFilter(req) };
    if (customerId) {
      if (!mongoose.Types.ObjectId.isValid(customerId)) return res.status(400).json({ success: false, message: 'Invalid customer ID.' });
      filter.customer = customerId;
    }
    // A business only ever sees its own bill type (shop vs tractor).
    if (billType === 'shop' || billType === 'tractor') filter.billType = billType;
    else if (req.businessType) filter.billType = billTypeForBusinessType(req.businessType);
    if (paymentStatus && BILL_PAYMENT_STATUSES.includes(paymentStatus)) filter.paymentStatus = paymentStatus;
    if (status === 'active' || status === 'cancelled') filter.status = status;

    // Date range — calendar days are resolved in IST, like the rest of KhataAI,
    // so "1 Dec to 15 Dec" means those IST days inclusive.
    if (from || to) {
      const range = {};
      if (from && !Number.isNaN(new Date(from).getTime())) range.$gte = istStartOfDay(from);
      if (to && !Number.isNaN(new Date(to).getTime())) range.$lte = istEndOfDay(to);
      if (Object.keys(range).length) filter.billDate = range;
    }

    // Free-text search across the invoice number and the customer name. Names are
    // resolved to customer ids WITHIN this business first, so a search can never
    // surface (or even hint at) another business's customer.
    const searchTerm = typeof search === 'string' ? search.trim().slice(0, 60) : '';
    if (searchTerm) {
      const rx = new RegExp(escapeRegex(searchTerm), 'i');
      const matchingCustomers = await Customer.find({ owner: req.user._id, ...businessFilter(req), name: rx })
        .select('_id')
        .limit(200)
        .lean();
      filter.$or = [
        { invoiceNumber: rx },
        { customer: { $in: matchingCustomers.map((c) => c._id) } },
      ];
    }

    const pageNum  = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const [bills, total] = await Promise.all([
      Bill.find(filter).populate('customer', 'name phone').sort({ billDate: -1, createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
      Bill.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, count: bills.length, total, page: pageNum, totalPages: Math.max(1, Math.ceil(total / limitNum)), bills });
  } catch (err) {
    console.error('getBills:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

const getBillById = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    if (!mongoose.Types.ObjectId.isValid(req.params.id))
      return res.status(400).json({ success: false, message: 'Invalid bill ID.' });

    const bill = await Bill.findById(req.params.id)
      .populate('customer', 'name phone email address')
      .populate({ path: 'lines.service', select: 'name unit customUnit rate' })
      .populate({ path: 'lines.equipment', select: 'name type registrationNumber' });
    if (!bill) return res.status(404).json({ success: false, message: 'Bill not found.' });
    if (bill.owner.toString() !== req.user._id.toString()) return res.status(403).json({ success: false, message: 'Access denied.' });
    if (!assertBillInScope(bill, req, res)) return;
    return res.status(200).json({ success: true, bill });
  } catch (err) {
    console.error('getBillById:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

const deleteBill = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    if (!checkDB(res)) { await session.abortTransaction(); session.endSession(); return; }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      await session.abortTransaction(); session.endSession();
      return res.status(400).json({ success: false, message: 'Invalid bill ID.' });
    }
    const bill = await Bill.findById(req.params.id).session(session);
    if (!bill) { await session.abortTransaction(); session.endSession(); return res.status(404).json({ success: false, message: 'Bill not found.' }); }
    if (bill.owner.toString() !== req.user._id.toString()) { await session.abortTransaction(); session.endSession(); return res.status(403).json({ success: false, message: 'Access denied.' }); }
    if (req.businessId && (!bill.business || bill.business.toString() !== req.businessId.toString())) {
      await session.abortTransaction(); session.endSession();
      return res.status(404).json({ success: false, message: 'Bill not found.' });
    }

    // Remove linked transactions
    if (bill.creditTransactionId) await Transaction.findByIdAndDelete(bill.creditTransactionId).session(session);
    if (bill.paymentTransactionIds?.length) await Transaction.deleteMany({ _id: { $in: bill.paymentTransactionIds } }).session(session);

    // A hard-deleted bill must not keep stock deducted.
    await inventoryService.reverseStockForBill({ owner: req.user._id, bill, session, type: 'bill_delete' });

    await bill.deleteOne({ session });
    await session.commitTransaction();
    session.endSession();
    return res.status(200).json({ success: true, message: 'Bill deleted.' });
  } catch (err) {
    await session.abortTransaction(); session.endSession();
    console.error('deleteBill:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PRIORITY 2 — COLLECT PENDING PAYMENT
// PATCH /api/billing/bills/:id/collect
// ─────────────────────────────────────────────────────────────────────────────

const collectPayment = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    if (!checkDB(res)) { await session.abortTransaction(); session.endSession(); return; }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      await session.abortTransaction(); session.endSession();
      return res.status(400).json({ success: false, message: 'Invalid bill ID.' });
    }

    const bill = await Bill.findById(req.params.id).session(session);
    if (!bill) { await session.abortTransaction(); session.endSession(); return res.status(404).json({ success: false, message: 'Bill not found.' }); }
    if (bill.owner.toString() !== req.user._id.toString()) { await session.abortTransaction(); session.endSession(); return res.status(403).json({ success: false, message: 'Access denied.' }); }
    if (req.businessId && (!bill.business || bill.business.toString() !== req.businessId.toString())) {
      await session.abortTransaction(); session.endSession();
      return res.status(404).json({ success: false, message: 'Bill not found.' });
    }
    if (bill.status === 'cancelled') { await session.abortTransaction(); session.endSession(); return res.status(400).json({ success: false, message: 'Cannot collect payment on a cancelled bill.' }); }
    if (bill.paymentStatus === 'paid') { await session.abortTransaction(); session.endSession(); return res.status(400).json({ success: false, message: 'This bill is already fully paid.' }); }

    const { amount: rawAmount, paymentMethod = 'cash', description = '', paymentDate } = req.body || {};

    const amount = round2(Number(rawAmount));
    if (!rawAmount || !Number.isFinite(amount) || amount <= 0)
      return (await session.abortTransaction(), session.endSession(), res.status(400).json({ success: false, message: 'Payment amount must be greater than ₹0.' }));
    if (amount > bill.pendingAmount)
      return (await session.abortTransaction(), session.endSession(), res.status(400).json({ success: false, message: `Amount (₹${amount}) exceeds pending balance (₹${bill.pendingAmount}).` }));
    if (!BILL_PAYMENT_METHODS.includes(paymentMethod) || paymentMethod === 'credit')
      return (await session.abortTransaction(), session.endSession(), res.status(400).json({ success: false, message: 'Invalid payment method.' }));

    const txDate = paymentDate ? new Date(paymentDate) : new Date();
    if (Number.isNaN(txDate.getTime()))
      return (await session.abortTransaction(), session.endSession(), res.status(400).json({ success: false, message: 'Invalid payment date.' }));

    // 1. Create payment transaction in the ledger
    const [payTx] = await Transaction.create([{
      customer: bill.customer, owner: req.user._id, business: bill.business || null, type: 'payment',
      amount, transactionDate: txDate, paymentMethod,
      description: (description || `Bill ${bill.invoiceNumber} – payment collected`).slice(0, 300),
      notes: `Collected against Bill ${bill.invoiceNumber}`,
    }], { session });

    // 2. Reduce credit transaction (or create a reversed credit) to reconcile ledger
    //    Strategy: reduce the original credit transaction by the amount collected.
    //    This keeps the ledger correct without creating phantom entries.
    if (bill.creditTransactionId) {
      const creditTx = await Transaction.findById(bill.creditTransactionId).session(session);
      if (creditTx) {
        const newCreditAmt = round2(creditTx.amount - amount);
        if (newCreditAmt <= 0) {
          // Credit fully cleared — delete the original credit entry
          await creditTx.deleteOne({ session });
          bill.creditTransactionId = null;
        } else {
          creditTx.amount = newCreditAmt;
          await creditTx.save({ session });
        }
      }
    }

    // 3. Update bill amounts
    const newPaid    = round2(bill.paidAmount + amount);
    const newPending = round2(bill.grandTotal - newPaid);
    bill.paidAmount   = newPaid;
    bill.pendingAmount = newPending;
    bill.paymentStatus = newPending <= 0 ? 'paid' : 'partial';
    if (!bill.paymentTransactionIds) bill.paymentTransactionIds = [];
    bill.paymentTransactionIds.push(payTx._id);
    await bill.save({ session });

    await session.commitTransaction();
    session.endSession();

    await bill.populate('customer', 'name phone');
    return res.status(200).json({ success: true, message: 'Payment collected successfully.', bill });
  } catch (err) {
    await session.abortTransaction(); session.endSession();
    if (err.name === 'ValidationError') return res.status(400).json({ success: false, message: Object.values(err.errors).map((e) => e.message).join('. ') });
    console.error('collectPayment:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PRIORITY 3 — CANCEL BILL
// PATCH /api/billing/bills/:id/cancel
// ─────────────────────────────────────────────────────────────────────────────

const cancelBill = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    if (!checkDB(res)) { await session.abortTransaction(); session.endSession(); return; }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      await session.abortTransaction(); session.endSession();
      return res.status(400).json({ success: false, message: 'Invalid bill ID.' });
    }

    const bill = await Bill.findById(req.params.id).session(session);
    if (!bill) { await session.abortTransaction(); session.endSession(); return res.status(404).json({ success: false, message: 'Bill not found.' }); }
    if (bill.owner.toString() !== req.user._id.toString()) { await session.abortTransaction(); session.endSession(); return res.status(403).json({ success: false, message: 'Access denied.' }); }
    if (req.businessId && (!bill.business || bill.business.toString() !== req.businessId.toString())) {
      await session.abortTransaction(); session.endSession();
      return res.status(404).json({ success: false, message: 'Bill not found.' });
    }
    if (bill.status === 'cancelled') { await session.abortTransaction(); session.endSession(); return res.status(400).json({ success: false, message: 'Bill is already cancelled.' }); }

    const { reason = '' } = req.body || {};

    // Reverse credit transaction (udhaar entry that was created when bill was made)
    if (bill.creditTransactionId) {
      await Transaction.findByIdAndDelete(bill.creditTransactionId).session(session);
      bill.creditTransactionId = null;
    }

    // Reverse any payment transactions — refund them by creating offsetting credit entries
    if (bill.paymentTransactionIds?.length) {
      for (const txId of bill.paymentTransactionIds) {
        const payTx = await Transaction.findById(txId).session(session);
        if (payTx) {
          // Create a reversing credit entry so the net ledger effect is zero
          await Transaction.create([{
            customer: bill.customer, owner: req.user._id, business: bill.business || null, type: 'credit',
            amount: payTx.amount, transactionDate: new Date(),
            paymentMethod: 'other',
            description: `Reversal: Bill ${bill.invoiceNumber} cancelled`.slice(0, 300),
            notes: `Reversal of payment transaction ${txId}`,
          }], { session });
          await payTx.deleteOne({ session });
        }
      }
      bill.paymentTransactionIds = [];
    }

    // Mark bill as cancelled — do NOT delete it (audit trail)
    bill.status       = 'cancelled';
    bill.cancelledAt  = new Date();
    bill.cancelReason = typeof reason === 'string' ? reason.trim().slice(0, 500) : '';
    await bill.save({ session });

    // Give the deducted stock back to inventory (idempotent per bill line).
    const stock = await inventoryService.reverseStockForBill({
      owner: req.user._id,
      bill,
      session,
      type: 'bill_cancel',
    });

    await session.commitTransaction();
    session.endSession();

    return res.status(200).json({
      success: true,
      message: 'Bill cancelled. Linked transactions reversed.',
      bill,
      stockRestored: stock.restored,
    });
  } catch (err) {
    await session.abortTransaction(); session.endSession();
    console.error('cancelBill:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// SUMMARY
// ─────────────────────────────────────────────────────────────────────────────

const getBillingSummary = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    // Business-scoped: totals never combine figures across businesses.
    const ownerMatch = { owner: req.user._id, status: 'active', ...businessFilter(req) };
    if (req.businessType) ownerMatch.billType = billTypeForBusinessType(req.businessType);
    const [agg] = await Bill.aggregate([
      { $match: ownerMatch },
      {
        $group: {
          _id: null,
          totalBills:     { $sum: 1 },
          totalRevenue:   { $sum: '$grandTotal' },
          totalCollected: { $sum: '$paidAmount' },
          totalPending:   { $sum: '$pendingAmount' },
          paidCount:    { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] },    1, 0] } },
          partialCount: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'partial'] }, 1, 0] } },
          unpaidCount:  { $sum: { $cond: [{ $eq: ['$paymentStatus', 'unpaid'] },  1, 0] } },
        },
      },
    ]);
    const isTractor = req.businessType ? billTypeForBusinessType(req.businessType) === 'tractor' : false;
    return res.status(200).json({
      success: true,
      summary: {
        businessId: req.businessId || null,
        billType: req.businessType ? billTypeForBusinessType(req.businessType) : null,
        totalBills:     agg?.totalBills     || 0,
        // `totalRevenue` is the business-specific headline; shop billing and
        // tractor billing are surfaced under their own key for clarity.
        totalRevenue:   round2(agg?.totalRevenue   || 0),
        totalSales:     isTractor ? 0 : round2(agg?.totalRevenue || 0),
        totalTractorBilling: isTractor ? round2(agg?.totalRevenue || 0) : 0,
        totalCollected: round2(agg?.totalCollected || 0),
        totalPending:   round2(agg?.totalPending   || 0),
        paidCount:    agg?.paidCount    || 0,
        partialCount: agg?.partialCount || 0,
        unpaidCount:  agg?.unpaidCount  || 0,
      },
    });
  } catch (err) {
    console.error('getBillingSummary:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

module.exports = {
  createService, getServices, updateService, deleteService,
  createBill, getBills, getBillById, deleteBill,
  collectPayment, cancelBill,
  getBillingSummary,
};
