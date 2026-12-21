'use strict';
const mongoose = require('mongoose');
const {
  BUSINESS_TYPES,
  BUSINESS_TYPE_KIND,
  CATEGORY_TO_TYPE,
  DEFAULT_BUSINESS_TYPE,
  deriveBusinessType,
  businessTypeKind,
  billTypeForBusinessType,
  modulesForType,
  terminologyForType,
} = require('../config/businessModules');

const BUSINESS_CATEGORIES = [
  'tractor_services',
  'transport',
  'kirana',
  'agriculture',
  'workshop',
  'equipment_rental',
  'general_store',
  'agricultural_chemicals',
  'electronics',
  'clothing',
  'hardware',
  'dairy',
  'automobile',
  'restaurant',
  'other',
];

const CATEGORY_ICONS = {
  tractor_services:       '🚜',
  transport:              '🚛',
  kirana:                 '🏪',
  agriculture:            '🌾',
  workshop:               '🔧',
  equipment_rental:       '⚙️',
  general_store:          '🛒',
  agricultural_chemicals: '🌿',
  electronics:            '📱',
  clothing:               '👕',
  hardware:               '🧱',
  dairy:                  '🥛',
  automobile:             '🛠️',
  restaurant:             '🍽️',
  other:                  '💼',
};

const businessSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Business name is required'],
      trim: true,
      maxlength: [100, 'Business name cannot exceed 100 characters'],
    },
    category: {
      type: String,
      enum: { values: BUSINESS_CATEGORIES, message: 'Invalid business category' },
      required: [true, 'Business category is required'],
    },
    // Operational business type that drives modules, terminology and the
    // shop/tractor billing split. Always kept in sync with `category`.
    businessType: {
      type: String,
      enum: { values: BUSINESS_TYPES, message: 'Invalid business type' },
      default: DEFAULT_BUSINESS_TYPE,
    },
    ownerName:   { type: String, trim: true, default: '' },
    phone:       { type: String, trim: true, default: '' },
    address:     { type: String, trim: true, maxlength: 500, default: '' },
    gstNumber:   { type: String, trim: true, default: '' },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    logoUrl:     { type: String, trim: true, default: '' },
    isActive:    { type: Boolean, default: true },
    // The first business created by a user becomes their default
    isDefault:   { type: Boolean, default: false },
    // Soft-delete support
    deletedAt:   { type: Date, default: null },
    deletedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // Idempotency key for createBusiness — prevents duplicate creations
    // when the user double-submits the form.
    requestId:   { type: String, default: null, index: true },
  },
  { timestamps: true }
);

// Index for fast lookup by owner
businessSchema.index({ owner: 1 }, { unique: true });

// Unique name per owner (case-insensitive), blocks reuse for active businesses only
businessSchema.index(
  { owner: 1, name: 1 },
  { 
    unique: true, 
    collation: { locale: 'en', strength: 2 },  // case-insensitive
    partialFilterExpression: { isActive: true }  // only active businesses block reuse
  }
);

businessSchema.index({ owner: 1, createdAt: -1 });
businessSchema.index({ owner: 1, isDefault: 1 });

// Idempotency: one create per (owner, requestId). Prevents duplicate
// business creation from double-submits / retries.
businessSchema.index({ owner: 1, requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $exists: true, $ne: null } } });

// Keep `businessType` derived from `category` on every save so the two can
// never drift (e.g. legacy records created before this field existed, or a
// category changed later via updateBusiness).
businessSchema.pre('validate', function syncBusinessType() {
  this.businessType = deriveBusinessType(this.category);
});

/** The shop/tractor billing bucket for this business. */
businessSchema.methods.billType = function billType() {
  return billTypeForBusinessType(this.businessType);
};

/** Module keys this business may show. */
businessSchema.methods.modules = function modules() {
  return modulesForType(this.businessType);
};

/** Business-specific terminology labels. */
businessSchema.methods.terminology = function terminology() {
  return terminologyForType(this.businessType);
};

const Business = mongoose.model('Business', businessSchema);

module.exports = Business;
module.exports.BUSINESS_CATEGORIES = BUSINESS_CATEGORIES;
module.exports.CATEGORY_ICONS      = CATEGORY_ICONS;
module.exports.BUSINESS_TYPES      = BUSINESS_TYPES;
module.exports.BUSINESS_TYPE_KIND  = BUSINESS_TYPE_KIND;
module.exports.CATEGORY_TO_TYPE    = CATEGORY_TO_TYPE;
module.exports.DEFAULT_BUSINESS_TYPE = DEFAULT_BUSINESS_TYPE;
module.exports.deriveBusinessType  = deriveBusinessType;
module.exports.businessTypeKind    = businessTypeKind;
module.exports.billTypeForBusinessType = billTypeForBusinessType;
