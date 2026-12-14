'use strict';
const mongoose = require('mongoose');

/**
 * Equipment — an independent master record for tractor / machinery businesses.
 *
 * Equipment NEVER lives in the shop `Service`/inventory catalogue, so tractor
 * equipment can never leak into shop inventory (and vice-versa). Each record is
 * strictly scoped to one business.
 */

const EQUIPMENT_STATUSES = ['available', 'in_use', 'maintenance'];

const equipmentSchema = new mongoose.Schema(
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
    name: {
      type: String,
      required: [true, 'Equipment name is required'],
      trim: true,
      maxlength: [100, 'Equipment name cannot exceed 100 characters'],
    },
    // e.g. Tractor, Harvester, Rotavator, Plough, Thresher.
    type: {
      type: String,
      trim: true,
      maxlength: [60, 'Equipment type cannot exceed 60 characters'],
      default: '',
    },
    registrationNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [30, 'Registration number cannot exceed 30 characters'],
      default: '',
    },
    // Billing rates — hourly for usage, or a flat charge for a fixed service.
    hourlyRate: {
      type: Number,
      default: 0,
      min: [0, 'Hourly rate cannot be negative'],
    },
    fixedServiceRate: {
      type: Number,
      default: 0,
      min: [0, 'Fixed service rate cannot be negative'],
    },
    status: {
      type: String,
      enum: { values: EQUIPMENT_STATUSES, message: 'Invalid equipment status' },
      default: 'available',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

equipmentSchema.index({ owner: 1, business: 1, name: 1 }, { unique: true });
equipmentSchema.index({ owner: 1, business: 1, status: 1 });
equipmentSchema.index({ owner: 1, business: 1, createdAt: -1 });

module.exports = mongoose.model('Equipment', equipmentSchema);
module.exports.EQUIPMENT_STATUSES = EQUIPMENT_STATUSES;
