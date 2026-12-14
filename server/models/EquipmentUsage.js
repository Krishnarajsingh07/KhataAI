'use strict';
const mongoose = require('mongoose');

/**
 * EquipmentUsage — an operating record / service record for one piece of
 * equipment (working hours, rate, amount). Usage is strictly business-scoped
 * and may optionally be linked to the bill and customer it was billed to.
 *
 * This is the "Equipment Usage Records / Hourly Usage Tracking / Service
 * Records" module for tractor businesses.
 */

const USAGE_UNITS = ['hour', 'day', 'trip', 'acre', 'fixed'];

const equipmentUsageSchema = new mongoose.Schema(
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
      required: [true, 'Business is required'],
      index: true,
    },
    equipment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Equipment',
      required: [true, 'Equipment is required'],
      index: true,
    },
    equipmentName: { type: String, trim: true, default: '' },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
    },
    // What was done (e.g. Land preparation, Ploughing).
    servicePerformed: {
      type: String,
      trim: true,
      maxlength: [200, 'Service description cannot exceed 200 characters'],
      default: '',
    },
    unit: {
      type: String,
      enum: { values: USAGE_UNITS, message: 'Invalid usage unit' },
      default: 'hour',
    },
    // Working hours (or days/trips) for this record.
    quantity: {
      type: Number,
      required: [true, 'Usage quantity is required'],
      min: [0.01, 'Usage quantity must be greater than 0'],
    },
    rate: {
      type: Number,
      required: [true, 'Rate is required'],
      min: [0, 'Rate cannot be negative'],
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0, 'Amount cannot be negative'],
    },
    usageDate: { type: Date, required: true, default: Date.now, index: true },
    // Populated when the usage was billed.
    bill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bill',
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
  },
  { timestamps: true }
);

equipmentUsageSchema.index({ owner: 1, business: 1, usageDate: -1 });
equipmentUsageSchema.index({ owner: 1, business: 1, equipment: 1, usageDate: -1 });

module.exports = mongoose.model('EquipmentUsage', equipmentUsageSchema);
module.exports.USAGE_UNITS = USAGE_UNITS;
