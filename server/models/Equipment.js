'use strict';
const mongoose = require('mongoose');
const { defaultEquipmentForType, deriveBusinessType } = require('../config/businessModules');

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

/**
 * Idempotently seeds the business-type default EQUIPMENT catalogue for one
 * business.
 *
 * Equipment is deliberately a separate collection from the shop product
 * catalogue, and creating a business previously seeded only products — so a
 * tractor business had zero equipment and its billing dropdown came up empty.
 * This seeder fills that gap without any manual setup.
 *
 * Uses an upsert keyed on (owner, business, name), so it never creates
 * duplicates when the server restarts, a page is refreshed or a business is
 * switched — and never overwrites equipment the user has since edited,
 * re-priced or disabled.
 */
const Equipment = mongoose.model('Equipment', equipmentSchema);

Equipment.seedDefaultsForBusiness = async ({ owner, business }) => {
  const businessId = business?._id || business;
  const businessType = business?.businessType || deriveBusinessType(business?.category);
  const catalogue = defaultEquipmentForType(businessType);
  if (!owner || !businessId || !catalogue.length) return { inserted: 0, skipped: 0 };

  const ops = catalogue.map((item) => ({
    updateOne: {
      filter: { owner, business: businessId, name: item.name },
      update: {
        $setOnInsert: {
          owner,
          business: businessId,
          name: item.name,
          type: item.type || '',
          registrationNumber: '',
          hourlyRate: item.hourlyRate || 0,
          fixedServiceRate: item.fixedServiceRate || 0,
          status: 'available',
          notes: item.description || '',
          isActive: true,
        },
      },
      upsert: true,
    },
  }));

  try {
    const result = await Equipment.bulkWrite(ops, { ordered: false });
    const inserted = result.upsertedCount || 0;
    return { inserted, skipped: catalogue.length - inserted };
  } catch (err) {
    // Seeding is best-effort — a failure must never block business creation.
    console.error('Equipment.seedDefaultsForBusiness:', err.message);
    return { inserted: 0, skipped: catalogue.length };
  }
};

Equipment.EQUIPMENT_STATUSES = EQUIPMENT_STATUSES;

module.exports = Equipment;
