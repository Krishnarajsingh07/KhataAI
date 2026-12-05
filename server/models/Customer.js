const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true, // Index for fast owner-based queries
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
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
      default: '',
    },
  },
  { timestamps: true }
);

// Partial unique index: prevents duplicate non-empty phone numbers per owner,
// while allowing multiple customers with empty/missing phone numbers.
customerSchema.index(
  { owner: 1, phone: 1 },
  {
    unique: true,
    partialFilterExpression: { phone: { $type: 'string', $gt: '' } },
  }
);
// Index to speed up paginated owner customer listings sorted by newest
customerSchema.index({ owner: 1, createdAt: -1 });

const Customer = mongoose.model('Customer', customerSchema);

/**
 * Safely migrates legacy non-partial owner_1_phone_1 index in MongoDB
 * so optional/empty phone numbers never trigger duplicate-key errors.
 */
Customer.ensureIndexesUpToDate = async () => {
  try {
    const indexes = await Customer.collection.indexes();
    const phoneIdx = indexes.find((idx) => idx.name === 'owner_1_phone_1');
    if (phoneIdx && !phoneIdx.partialFilterExpression) {
      await Customer.collection.dropIndex('owner_1_phone_1');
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
