'use strict';
const mongoose = require('mongoose');

const BILL_PAYMENT_STATUSES = ['unpaid', 'partial', 'paid'];
const BILL_STATUSES         = ['active', 'cancelled'];
const BILL_PAYMENT_METHODS  = ['cash', 'upi', 'bank_transfer', 'cheque', 'credit', 'other'];
// Shop bills are driven by products; tractor bills are driven by equipment
// usage (working hours / fixed service). Every bill carries exactly one type so
// shop and tractor billing can never be mixed.
const BILL_TYPES            = ['shop', 'tractor'];

const billLineSchema = new mongoose.Schema(
  {
    // A shop line references a Product (Service). Optional so a tractor line can
    // reference equipment instead — exactly one of the two is always present.
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      default: null,
    },
    serviceName: { type: String, required: true, trim: true },
    // Tractor line: the equipment used (Equipment doc) + the service performed.
    equipment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Equipment',
      default: null,
    },
    equipmentName: { type: String, trim: true, default: '' },
    servicePerformed: { type: String, trim: true, maxlength: 200, default: '' },
    rate:        { type: Number, required: true, min: [0.01, 'Rate must be greater than 0'] },
    // unit is a free string — no enum — so custom units from Service.customUnit survive
    unit:        { type: String, required: true },
    quantity:    { type: Number, required: [true, 'Quantity is required'], min: [0.01, 'Quantity must be > 0'] },
    lineTotal:   { type: Number, required: true, min: [0, 'Line total cannot be negative'] },
  },
  { _id: false }
);

// Each line must be either a product (shop) or an equipment usage (tractor).
billLineSchema.pre('validate', function ensureLineSource() {
  if (!this.service && !this.equipment) {
    throw new Error('Each bill line needs a product or an equipment reference.');
  }
});

const billSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
      index: true,
    },
    // Optional business reference — null = legacy single-business records
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      default: null,
      index: true,
    },
    // 'shop' (products) or 'tractor' (equipment usage) — kept in sync with the
    // owning business's type so billing interfaces never mix.
    billType: {
      type: String,
      enum: { values: BILL_TYPES, message: 'Invalid bill type' },
      default: 'shop',
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'Customer is required'],
      index: true,
    },
    invoiceNumber: { type: String, required: true, trim: true },
    billDate: { type: Date, required: [true, 'Bill date is required'], default: Date.now },
    lines: {
      type: [billLineSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'A bill must have at least one service line',
      },
    },
    totalAmount:    { type: Number, required: true, min: [0.01, 'Total must be > 0'] },
    discountAmount: { type: Number, default: 0, min: [0, 'Discount cannot be negative'] },
    // Extra charges (transport, labour, packing…) and tax are OPTIONAL and
    // default to 0, so every bill created before these fields existed still
    // reads back with the same grand total it was saved with.
    //   grandTotal = totalAmount + additionalCharges + taxAmount - discountAmount
    additionalCharges: { type: Number, default: 0, min: [0, 'Additional charges cannot be negative'] },
    taxAmount:         { type: Number, default: 0, min: [0, 'Tax cannot be negative'] },
    grandTotal:     { type: Number, required: true, min: [0, 'Grand total cannot be negative'] },
    paidAmount:     { type: Number, required: true, default: 0, min: [0, 'Paid amount cannot be negative'] },
    pendingAmount:  { type: Number, required: true, default: 0, min: [0, 'Pending amount cannot be negative'] },

    paymentStatus: {
      type: String,
      enum: { values: BILL_PAYMENT_STATUSES, message: 'Invalid payment status' },
      default: 'unpaid',
    },
    paymentMethod: {
      type: String,
      enum: { values: BILL_PAYMENT_METHODS, message: 'Invalid payment method' },
      default: 'cash',
    },

    // Bill lifecycle status — 'cancelled' blocks payment collection
    status: {
      type: String,
      enum: { values: BILL_STATUSES, message: 'Invalid bill status' },
      default: 'active',
    },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, trim: true, maxlength: 500, default: '' },

    description: { type: String, trim: true, maxlength: 500, default: '' },
    notes:       { type: String, trim: true, maxlength: 1000, default: '' },

    // IDs of auto-created ledger transactions
    creditTransactionId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
    paymentTransactionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Transaction' }],
    deletedAt:   { type: Date, default: null },
    deletedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

billSchema.index({ owner: 1, billDate: -1 });
billSchema.index({ owner: 1, customer: 1, billDate: -1 });
billSchema.index({ owner: 1, paymentStatus: 1 });
billSchema.index({ owner: 1, status: 1 });
billSchema.index({ owner: 1, business: 1, billDate: -1 });
billSchema.index({ owner: 1, business: 1, billType: 1, status: 1 });
billSchema.index({ owner: 1, invoiceNumber: 1 }, { unique: true });

module.exports = mongoose.model('Bill', billSchema);
module.exports.BILL_PAYMENT_STATUSES = BILL_PAYMENT_STATUSES;
module.exports.BILL_PAYMENT_METHODS  = BILL_PAYMENT_METHODS;
module.exports.BILL_STATUSES         = BILL_STATUSES;
module.exports.BILL_TYPES            = BILL_TYPES;
