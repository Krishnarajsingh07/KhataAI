'use strict';
const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Service = require('../models/Service');
const Equipment = require('../models/Equipment');
const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { BILL_PAYMENT_METHODS } = require('../models/Bill');
const inventoryService = require('./inventoryService');

/**
 * Shared bill-creation core.
 *
 * Extracted from billingController.createBill (Phase 4) so the OCR review flow
 * can create a confirmed bill WITHOUT duplicating the ownership checks, the
 * MongoDB transaction, the ledger entries or the inventory deduction. The HTTP
 * controller is now a thin wrapper around `createBillForUser`.
 *
 * Throws errors carrying a `status` field (and optional `details`) instead of
 * writing to the response, so any caller can map them.
 */
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const fail = (status, message, details) => {
  const err = new Error(message);
  err.status = status;
  if (details !== undefined) err.details = details;
  return err;
};

const resolveUnitLabel = (service) =>
  service.unit === 'custom' && service.customUnit ? service.customUnit : service.unit;

const generateInvoiceNumber = async (ownerId) => {
  const year = new Date().getFullYear();
  const count = await Bill.countDocuments({ owner: ownerId });
  return `KAI-${year}-${String(count + 1).padStart(4, '0')}`;
};

/** Owner + business-scoped lookups — foreign/cross-business records are never usable. */
const assertCustomerOwner = async (customerId, ownerId, businessId = null) => {
  if (!customerId || !mongoose.Types.ObjectId.isValid(customerId)) {
    throw fail(400, 'Invalid customer ID.');
  }
  const filter = { _id: customerId, owner: ownerId };
  if (businessId) filter.business = businessId;
  const customer = await Customer.findOne(filter);
  if (!customer) {
    if (businessId) {
      const owned = await Customer.findOne({ _id: customerId, owner: ownerId }).select('business');
      if (owned && String(owned.business || '') !== String(businessId)) {
        throw fail(403, 'Access denied. This customer belongs to another business.');
      }
    }
    throw fail(404, 'Customer not found.');
  }
  return customer;
};

const assertServiceOwner = async (serviceId, ownerId, businessId = null) => {
  if (!serviceId || !mongoose.Types.ObjectId.isValid(serviceId)) {
    throw fail(400, 'Invalid service ID.');
  }
  const filter = { _id: serviceId, owner: ownerId };
  if (businessId) filter.business = businessId;
  const service = await Service.findOne(filter);
  if (!service) throw fail(404, 'Service not found.');
  return service;
};

/** Tractor line: resolve the equipment used inside THIS business. */
const assertEquipmentOwner = async (equipmentId, ownerId, businessId = null) => {
  if (!equipmentId || !mongoose.Types.ObjectId.isValid(equipmentId)) {
    throw fail(400, 'Invalid equipment ID.');
  }
  const filter = { _id: equipmentId, owner: ownerId, isActive: true };
  if (businessId) filter.business = businessId;
  const equipment = await Equipment.findOne(filter);
  if (!equipment) throw fail(404, 'Equipment not found in this business.');
  return equipment;
};

/**
 * Create a bill for a user inside a single MongoDB transaction.
 * @param {{ ownerId, businessId?, billType?, input: object }} params
 * @returns {Promise<{ bill, invoiceNumber, stockDeducted }>}
 */
const createBillForUser = async ({ ownerId, businessId = null, billType = 'shop', input = {} }) => {
  const {
    customerId,
    lines,
    billDate,
    discountAmount: rawDiscount = 0,
    additionalCharges: rawCharges = 0,
    taxAmount: rawTax = 0,
    paidAmount: rawPaid = 0,
    paymentMethod = 'cash',
    description = '',
    notes = '',
  } = input;

  const isTractor = billType === 'tractor';

  const session = await mongoose.startSession();
  session.startTransaction();
  let committed = false;

  try {
    const customer = await assertCustomerOwner(customerId, ownerId, businessId);

    if (!Array.isArray(lines) || lines.length === 0) {
      throw fail(400, 'At least one bill line is required.');
    }

    const resolvedLines = [];
    let totalAmount = 0;

    for (const line of lines) {
      if (isTractor) {
        // ── Tractor line: driven by equipment usage (working hours / fixed) ──
        // A tractor bill MUST carry equipment per line — this validation stays
        // active and is never relaxed for shop businesses.
        if (!line || !line.equipmentId) {
          throw fail(400, 'Equipment is required for every line of a tractor bill.');
        }
        const equipment = await assertEquipmentOwner(line.equipmentId, ownerId, businessId);

        const qty = Number(line.quantity);
        const unit = line.unit || 'hour';
        const defaultRate = unit === 'fixed' ? equipment.fixedServiceRate : equipment.hourlyRate;
        const rate = Number(line.rate ?? defaultRate);

        if (!Number.isFinite(qty) || qty <= 0) {
          throw fail(400, `Invalid quantity for equipment "${equipment.name}".`);
        }
        if (!Number.isFinite(rate) || rate <= 0) {
          throw fail(400, `Invalid rate for equipment "${equipment.name}".`);
        }

        const lineTotal = round2(rate * qty);
        resolvedLines.push({
          service: null,
          serviceName: equipment.name,
          equipment: equipment._id,
          equipmentName: equipment.name,
          servicePerformed: typeof line.servicePerformed === 'string' ? line.servicePerformed.trim().slice(0, 200) : '',
          rate: round2(rate),
          unit,
          quantity: round2(qty),
          lineTotal,
        });
        totalAmount += lineTotal;
      } else {
        // ── Shop line: driven by a product / service from the catalogue ──
        // A shop bill is product-based — equipment is NOT required or validated.
        if (!line || !line.serviceId) {
          throw fail(400, 'A product is required for every line of a shop bill.');
        }
        const service = await assertServiceOwner(line.serviceId, ownerId, businessId);

        const qty = Number(line.quantity);
        const rate = Number(line.rate ?? service.rate);

        if (!Number.isFinite(qty) || qty <= 0) {
          throw fail(400, `Invalid quantity for service "${service.name}".`);
        }
        if (!Number.isFinite(rate) || rate <= 0) {
          throw fail(400, `Invalid rate for service "${service.name}".`);
        }

        const lineTotal = round2(rate * qty);
        resolvedLines.push({
          service: service._id,
          serviceName: service.name,
          equipment: null,
          rate: round2(rate),
          unit: resolveUnitLabel(service),
          quantity: round2(qty),
          lineTotal,
        });
        totalAmount += lineTotal;
      }
    }

    totalAmount = round2(totalAmount);

    // Optional extras. Both default to 0, so a bill that never sets them keeps
    // the exact grand total it had before these fields existed.
    const additionalCharges = round2(Number(rawCharges) || 0);
    if (!Number.isFinite(additionalCharges) || additionalCharges < 0) {
      throw fail(400, 'Additional charges cannot be negative.');
    }
    const taxAmount = round2(Number(rawTax) || 0);
    if (!Number.isFinite(taxAmount) || taxAmount < 0) {
      throw fail(400, 'Tax cannot be negative.');
    }

    const discountAmount = round2(Number(rawDiscount) || 0);
    if (discountAmount < 0 || discountAmount > totalAmount) {
      throw fail(400, 'Discount cannot exceed total amount.');
    }
    // Final Amount = Subtotal + Additional Charges + Tax − Discount
    const grandTotal = round2(totalAmount + additionalCharges + taxAmount - discountAmount);
    if (grandTotal < 0) {
      throw fail(400, 'Grand total cannot be negative.');
    }

    const paidAmount = round2(Number(rawPaid) || 0);
    if (paidAmount < 0 || paidAmount > grandTotal) {
      throw fail(400, `Paid amount cannot exceed grand total (₹${grandTotal}).`);
    }
    if (!BILL_PAYMENT_METHODS.includes(paymentMethod)) {
      throw fail(400, 'Invalid payment method.');
    }

    const pendingAmount = round2(grandTotal - paidAmount);
    const paymentStatus = pendingAmount <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
    const parsedDate = billDate ? new Date(billDate) : new Date();
    if (Number.isNaN(parsedDate.getTime())) {
      throw fail(400, 'Invalid bill date.');
    }

    const invoiceNumber = await generateInvoiceNumber(ownerId);

    const [bill] = await Bill.create([{
      owner: ownerId,
      business: businessId || null,
      billType: isTractor ? 'tractor' : 'shop',
      customer: customer._id,
      invoiceNumber,
      billDate: parsedDate,
      lines: resolvedLines,
      totalAmount,
      discountAmount,
      additionalCharges,
      taxAmount,
      grandTotal,
      paidAmount,
      pendingAmount,
      paymentStatus,
      paymentMethod,
      status: 'active',
      description: typeof description === 'string' ? description.trim() : '',
      notes: typeof notes === 'string' ? notes.trim() : '',
      paymentTransactionIds: [],
    }], { session });

    // Auto-create credit transaction for the pending amount.
    if (pendingAmount > 0) {
      const txDesc = `Bill ${invoiceNumber} – ${pendingAmount < grandTotal ? 'pending' : 'full'} amount`;
      const [creditTx] = await Transaction.create([{
        customer: customer._id,
        owner: ownerId,
        business: businessId || null,
        type: 'credit',
        amount: pendingAmount,
        transactionDate: parsedDate,
        paymentMethod: 'other',
        description: txDesc.slice(0, 300),
        notes: `Auto-created from Bill ${invoiceNumber}`,
      }], { session });
      bill.creditTransactionId = creditTx._id;
      await bill.save({ session });
    }

    // Record a payment transaction when money was received up-front.
    if (paidAmount > 0 && paymentMethod !== 'credit') {
      const [payTx] = await Transaction.create([{
        customer: customer._id,
        owner: ownerId,
        business: businessId || null,
        type: 'payment',
        amount: paidAmount,
        transactionDate: parsedDate,
        paymentMethod,
        description: `Bill ${invoiceNumber} – payment received`.slice(0, 300),
        notes: `Auto-created from Bill ${invoiceNumber}`,
      }], { session });
      bill.paymentTransactionIds = [payTx._id];
      await bill.save({ session });
    }

    // Automatic inventory deduction — opt-in per product (Service.trackInventory).
    // Runs in the same transaction, so insufficient stock rolls the bill back.
    // Tractor lines carry no product, so nothing is deducted for them.
    const stock = await inventoryService.applyStockForBill({
      owner: ownerId,
      bill,
      session,
    });

    await session.commitTransaction();
    committed = true;
    session.endSession();

    await bill.populate(['customer', { path: 'lines.service', select: 'name unit customUnit rate' }]);

    return { bill, invoiceNumber, stockDeducted: stock.applied };
  } catch (err) {
    if (!committed) {
      try {
        await session.abortTransaction();
      } catch {
        // Aborting an already-aborted/ended session is not actionable.
      }
    }
    try {
      session.endSession();
    } catch {
      // Session already ended.
    }
    throw err;
  }
};

module.exports = {
  round2,
  createBillForUser,
};
