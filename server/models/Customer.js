const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true, // Index for fast owner-based queries
    },
    // Business this customer belongs to. The same phone/name may exist
    // independently under different businesses of the same owner.
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      default: null,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: (v) => !v || /^[6-9]\d{9}$/.test(v),
        message: 'Please enter a valid 10-digit Indian mobile number (digits only, starting with 6-9)',
      },
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      validate: {
        validator: (v) => !v || /^\S+@\S+\.\S+$/.test(v),
        message: 'Please enter a valid email address',
      },
    },
    address: {
      type: String,
      trim: true,
      maxlength: [500, 'Address cannot exceed 500 characters'],
      default: '',
    },
    whatsappConsent: {
      type: Boolean,
      default: false,
    },
    whatsappConsentAt: {
      type: Date,
      default: null,
    },
    whatsappConsentSource: {
      type: String,
      enum: ['manual', 'terms', 'onboarding', 'admin'],
      default: null,
    },
    whatsappOptOut: {
      type: Boolean,
      default: false,
    },
    whatsappOptOutAt: {
      type: Date,
      default: null,
    },
    preferredMessageLanguage: {
      type: String,
      enum: ['en', 'hi', 'hinglish', 'mr', 'gu'],
      default: 'en',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
      default: '',
    },
    deletedAt:   { type: Date, default: null },
    deletedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

// Partial unique index: prevents duplicate non-empty phone numbers within the
// SAME business, while allowing the same customer to exist independently under
// multiple businesses and allowing empty/missing phone numbers.
customerSchema.index(
  { owner: 1, business: 1, phone: 1 },
  {
    unique: true,
    partialFilterExpression: { phone: { $type: 'string', $gt: '' } },
  }
);
// Index to speed up paginated owner customer listings sorted by newest
customerSchema.index({ owner: 1, createdAt: -1 });
customerSchema.index({ owner: 1, business: 1, createdAt: -1 });

const Customer = mongoose.model('Customer', customerSchema);

/**
 * Safely migrates legacy phone-uniqueness indexes in MongoDB so that
 *   1. optional/empty phone numbers never trigger duplicate-key errors, and
 *   2. phone uniqueness is enforced per-business instead of per-owner.
 */
Customer.ensureIndexesUpToDate = async () => {
  try {
    const indexes = await Customer.collection.indexes();
    // Drop the legacy owner-scoped phone index (partial or not) so the new
    // owner+business index takes over. syncIndexes() below also removes any
    // index that is no longer declared on the schema.
    for (const name of ['owner_1_phone_1']) {
      const idx = indexes.find((i) => i.name === name);
      if (idx) {
        try {
          await Customer.collection.dropIndex(name);
        } catch {
          // Index already gone — safe to ignore.
        }
      }
    }
    await Customer.syncIndexes();
  } catch (err) {
    // Collection may not exist yet on a fresh DB; syncIndexes creates it safely
    if (err.codeName !== 'NamespaceNotFound') {
      console.error('Customer index sync warning:', err.message);
    }
  }
};

module.exports = Customer;
