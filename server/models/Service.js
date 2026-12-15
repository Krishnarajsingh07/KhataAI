'use strict';
const mongoose = require('mongoose');
const { defaultItemsForType, deriveBusinessType } = require('../config/businessModules');

// Predefined units — displayed in dropdowns
const BILLING_UNITS = [
  'hour', 'day', 'bigha', 'acre', 'hectare',
  'kg', 'gram', 'litre', 'ml',
  'piece', 'pair', 'box', 'packet', 'bag', 'bottle',
  'plate', 'glass',
  'km', 'trip', 'tonne', 'quantity', 'fixed',
  'custom', // sentinel value → actual unit string is in customUnit field
];

const serviceSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
      maxlength: [100, 'Service name cannot exceed 100 characters'],
    },
    rate: {
      type: Number,
      required: [true, 'Rate is required'],
      min: [0.01, 'Rate must be greater than 0'],
      validate: {
        validator: (v) => typeof v === 'number' && Number.isFinite(v) && v > 0,
        message: 'Rate must be a valid positive number',
      },
    },
    // unit stores the enum value or 'custom'
    unit: {
      type: String,
      required: [true, 'Billing unit is required'],
      validate: {
        validator(v) {
          return BILLING_UNITS.includes(v);
        },
        message: `Unit must be one of the predefined values or 'custom'.`,
      },
    },
    // Free-text unit name used when unit === 'custom'
    customUnit: {
      type: String,
      trim: true,
      maxlength: [50, 'Custom unit cannot exceed 50 characters'],
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, 'Description cannot exceed 300 characters'],
      default: '',
    },
    // ── Optional product metadata (Product Sales Analytics) ─────────────────
    // Free-text product category (e.g. Pesticide, Fertilizer, Seeds). Kept as
    // free text so every business category can name its own groups.
    category: {
      type: String,
      trim: true,
      maxlength: [60, 'Category cannot exceed 60 characters'],
      default: '',
    },
    // Free-text brand / manufacturer (e.g. Bayer, IFFCO, Mahindra).
    brand: {
      type: String,
      trim: true,
      maxlength: [60, 'Brand cannot exceed 60 characters'],
      default: '',
    },
    // Distinguishes a reusable ASSET (tractor, harvester…) that is measured in
    // operating hours / rental jobs from a consumable PRODUCT (pesticide,
    // fertilizer…) that is measured in quantity sold.
    isEquipment: {
      type: Boolean,
      default: false,
    },
    // ── Inventory Intelligence ──────────────────────────────────────────────
    // Opt-in: only products with trackInventory get stock deducted when billed,
    // so service businesses (a tractor on an hourly rate) are unaffected.
    trackInventory: {
      type: Boolean,
      default: false,
    },
    // Cached balance. NEVER set directly — always derived from StockMovement
    // rows through services/inventoryService.js so history stays consistent.
    stockQuantity: {
      type: Number,
      default: 0,
    },
    // Custom minimum level that drives low-stock alerts.
    minStockLevel: {
      type: Number,
      default: 0,
      min: [0, 'Minimum stock level cannot be negative'],
    },
    // Purchase price per unit — used for inventory valuation. 0 = not captured.
    costPrice: {
      type: Number,
      default: 0,
      min: [0, 'Cost price cannot be negative'],
    },
    supplier: {
      type: String,
      trim: true,
      maxlength: [80, 'Supplier name cannot exceed 80 characters'],
      default: '',
    },
    supplierPhone: {
      type: String,
      trim: true,
      maxlength: [15, 'Supplier phone cannot exceed 15 characters'],
      default: '',
    },
    expiryDate: {
      type: Date,
      default: null,
    },
    // When true, a sale is allowed to drive the balance below zero.
    allowNegativeStock: {
      type: Boolean,
      default: false,
    },
    lastStockAt: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // Optional business reference — null = legacy / single-business records
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      default: null,
      index: true,
    },
  },
  { timestamps: true }
);

// Name is unique per-business (not per-owner) so the same product/service name
// can exist independently in two different businesses.
serviceSchema.index({ owner: 1, business: 1, name: 1 }, { unique: true });
serviceSchema.index({ owner: 1, createdAt: -1 });
serviceSchema.index({ owner: 1, trackInventory: 1 });
serviceSchema.index({ owner: 1, business: 1, isEquipment: 1 });

/** Returns the display label for a service's unit */
serviceSchema.methods.unitLabel = function () {
  return this.unit === 'custom' && this.customUnit ? this.customUnit : this.unit;
};

const Service = mongoose.model('Service', serviceSchema);

/**
 * Safely migrates legacy name-uniqueness indexes so that an item name is unique
 * per BUSINESS instead of per OWNER.
 *
 * A stale global `owner_1_name_1` unique index (created before business
 * isolation existed) makes the same item name impossible to register in two of
 * an owner's businesses — the cause of the "already exists" error — and makes
 * the default-item insert collide. Dropping it lets the declared
 * `owner + business + name` compound index take over.
 */
Service.ensureIndexesUpToDate = async () => {
  try {
    const indexes = await Service.collection.indexes();
    for (const name of ['owner_1_name_1']) {
      if (indexes.some((i) => i.name === name)) {
        try {
          await Service.collection.dropIndex(name);
        } catch {
          // Index already gone — safe to ignore.
        }
      }
    }
    // Removes any other index no longer declared on the schema and creates the
    // declared owner+business+name unique index.
    await Service.syncIndexes();
  } catch (err) {
    // Collection may not exist yet on a fresh DB; syncIndexes creates it safely.
    if (err.codeName !== 'NamespaceNotFound') {
      console.error('Service index sync warning:', err.message);
    }
  }
};

/**
 * Idempotently seeds the business-specific default item catalogue for one
 * business. Uses an upsert keyed on (owner, business, name), so it never
 * creates duplicates when a user refreshes the page, switches businesses or the
 * server restarts — and never overwrites a default the user has since edited,
 * disabled or re-priced.
 *
 * Seeded items start with `trackInventory: false` so billing a default item is
 * never blocked by an unset stock balance.
 */
Service.seedDefaultsForBusiness = async ({ owner, business }) => {
  const businessId = business?._id || business;
  const businessType = business?.businessType || deriveBusinessType(business?.category);
  // Category-specific catalogue wins when one exists (e.g. electronics), else
  // the catalogue for the business type (shop / tractor).
  const catalogue = defaultItemsForType(businessType, business?.category);
  if (!owner || !businessId || !catalogue.length) return { inserted: 0, skipped: 0 };

  const ops = catalogue.map((item) => ({
    updateOne: {
      filter: { owner, business: businessId, name: item.name },
      update: {
        $setOnInsert: {
          owner,
          business: businessId,
          name: item.name,
          rate: item.rate,
          unit: item.unit,
          customUnit: '',
          category: item.category || '',
          description: item.description || '',
          costPrice: item.costPrice || 0,
          isEquipment: Boolean(item.isEquipment),
          trackInventory: false,
          isActive: true,
        },
      },
      upsert: true,
    },
  }));

  try {
    const result = await Service.bulkWrite(ops, { ordered: false });
    const inserted = result.upsertedCount || 0;
    return { inserted, skipped: catalogue.length - inserted };
  } catch (err) {
    // Seeding is best-effort — a failure must never block business creation.
    console.error('seedDefaultsForBusiness:', err.message);
    return { inserted: 0, skipped: catalogue.length };
  }
};

module.exports = Service;
module.exports.BILLING_UNITS = BILLING_UNITS;
