'use strict';
const mongoose = require('mongoose');

/**
 * StockMovement — the single source of truth for inventory.
 *
 * Every change to Service.stockQuantity must be accompanied by exactly one row
 * here (plus a duplicate-blocking `dedupeKey`). The cached balance on Service
 * is only ever written by services/inventoryService.js, never by a controller.
 *
 * Directions:
 *   in  → opening, purchase, return_in (customer sends goods back),
 *         bill_cancel / bill_delete (a billed sale is reversed)
 *   out → sale, return_out (goods returned to the supplier), adjustment
 */

const STOCK_MOVEMENT_TYPES = [
  'opening',      // initial / added stock
  'purchase',     // stock bought from a supplier
  'sale',         // deducted automatically when a bill is created
  'adjustment',   // manual correction (damage, count fix, theft…)
  'return_in',    // customer returned goods → stock increases
  'return_out',   // goods returned to supplier → stock decreases
  'bill_cancel',  // cancelled bill → stock restored
  'bill_delete',  // deleted bill → stock restored
];

const INBOUND_TYPES = ['opening', 'purchase', 'return_in', 'bill_cancel', 'bill_delete'];
const OUTBOUND_TYPES = ['sale', 'return_out'];

const movementSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
      index: true,
    },
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      default: null,
      index: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: [true, 'Service is required'],
      index: true,
    },
    // Snapshot so history survives a renamed or deleted product.
    serviceName: { type: String, required: true, trim: true },
    type: {
      type: String,
      required: true,
      enum: { values: STOCK_MOVEMENT_TYPES, message: 'Invalid stock movement type' },
    },
    direction: {
      type: String,
      required: true,
      enum: { values: ['in', 'out'], message: 'Direction must be "in" or "out"' },
    },
    // Always stored positive; `direction` carries the sign.
    quantity: {
      type: Number,
      required: true,
      validate: {
        validator: (v) => Number.isFinite(v) && v > 0,
        message: 'Quantity must be greater than 0',
      },
    },
    unit: { type: String, trim: true, default: '' },
    // Purchase-price snapshot (only meaningful for stock intake).
    unitCost:  { type: Number, default: 0, min: [0, 'Unit cost cannot be negative'] },
    totalCost: { type: Number, default: 0, min: [0, 'Total cost cannot be negative'] },
    // Cached balance of the product immediately after this movement.
    balanceAfter: { type: Number, default: null },
    reason: { type: String, trim: true, maxlength: [300, 'Reason cannot exceed 300 characters'], default: '' },
    // Supplier details (stock intake only).
    supplier:      { type: String, trim: true, maxlength: [80, 'Supplier name cannot exceed 80 characters'], default: '' },
    supplierPhone: { type: String, trim: true, maxlength: [15, 'Supplier phone cannot exceed 15 characters'], default: '' },
    // Batch expiry captured at intake, when the supplier provides one.
    expiryDate: { type: Date, default: null },
    // Back-references (bill sales, customer returns).
    bill:     { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', default: null, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    movementDate: { type: Date, default: Date.now, index: true },
    // Idempotency guard: a repeated operation with the same key can never be
    // applied twice (DB-level uniqueness, not just an application check).
    dedupeKey: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

movementSchema.index({ owner: 1, service: 1, movementDate: -1 });
movementSchema.index({ owner: 1, movementDate: -1 });
movementSchema.index({ owner: 1, type: 1, movementDate: -1 });
// The duplicate-stock-deduction guard.
movementSchema.index({ owner: 1, dedupeKey: 1 }, { unique: true });

module.exports = mongoose.model('StockMovement', movementSchema);
module.exports.STOCK_MOVEMENT_TYPES = STOCK_MOVEMENT_TYPES;
module.exports.INBOUND_TYPES = INBOUND_TYPES;
module.exports.OUTBOUND_TYPES = OUTBOUND_TYPES;
