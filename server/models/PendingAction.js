const mongoose = require('mongoose');

const PENDING_ACTION_TYPES = ['credit', 'payment', 'purchase', 'adjustment'];
const PENDING_ACTION_STATUSES = ['pending', 'confirmed', 'cancelled', 'expired'];

/**
 * Day 10 — PendingAction model.
 *
 * Represents a voice-initiated financial transaction awaiting explicit user
 * confirmation before it is persisted as a real Transaction.
 *
 * Security properties:
 *   • Authenticated user ownership (owner ref, always scoped).
 *   • Customer ownership verification (customer must belong to the same user).
 *   • Transaction type + amount captured at creation.
 *   • Expiration timestamp (expiresAt) so stale actions never confirm.
 *   • Status lifecycle: pending → confirmed/cancelled/expired.
 *   • Idempotency key prevents duplicate submissions.
 *   • Atomic confirmation via findOneAndUpdate with status transition guard.
 *
 * No raw microphone recordings are ever stored.
 */
const pendingActionSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'Customer is required'],
      index: true,
    },
    type: {
      type: String,
      enum: {
        values: PENDING_ACTION_TYPES,
        message: 'Transaction type must be credit, payment, purchase, or adjustment',
      },
      required: [true, 'Transaction type is required'],
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than 0'],
      validate: {
        validator: (v) => typeof v === 'number' && Number.isFinite(v) && v > 0,
        message: 'Amount must be a valid positive number',
      },
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, 'Description cannot exceed 300 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: {
        values: PENDING_ACTION_STATUSES,
        message: 'Invalid status',
      },
      default: 'pending',
      index: true,
    },
    expiresAt: {
      type: Date,
      required: [true, 'Expiration timestamp is required'],
    },
    idempotencyKey: {
      type: String,
      required: [true, 'Idempotency key is required'],
      unique: true,
      trim: true,
    },
    transaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
  },
  { timestamps: true }
);

// TTL index: MongoDB automatically removes expired pending actions.
pendingActionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Compound index for efficient owner-scoped expiry/status queries.
pendingActionSchema.index({ owner: 1, status: 1, expiresAt: 1 });

// Compound index for owner + customer lookups.
pendingActionSchema.index({ owner: 1, customer: 1 });

pendingActionSchema.statics.PENDING_ACTION_TYPES = PENDING_ACTION_TYPES;
pendingActionSchema.statics.PENDING_ACTION_STATUSES = PENDING_ACTION_STATUSES;

module.exports = mongoose.model('PendingAction', pendingActionSchema);
