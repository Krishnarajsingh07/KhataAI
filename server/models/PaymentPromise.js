const mongoose = require('mongoose');

const PROMISE_STATUSES = ['pending', 'confirmed', 'partially_paid', 'paid', 'overdue', 'cancelled'];

const followUpNoteSchema = new mongoose.Schema(
  {
    note: { type: String, required: true, trim: true, maxlength: 1000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const paymentPromiseSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    callId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CallLog',
    },
    outstandingAtCallTime: {
      type: Number,
      required: true,
    },
    promisedAmount: {
      type: Number,
      required: true,
    },
    promisedDate: {
      type: Date,
      required: true,
    },
    followUpDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: PROMISE_STATUSES,
      default: 'pending',
    },
    customerResponse: {
      type: String,
      default: '',
    },
    // Phase 5 — shopkeeper follow-up notes recorded against the promise
    followUpNotes: {
      type: [followUpNoteSchema],
      default: [],
    },
    promiseCreationDate: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Index for user-based queries
paymentPromiseSchema.index({ userId: 1, status: 1 });
// Index for customer-based queries
paymentPromiseSchema.index({ customerId: 1, status: 1 });

module.exports = mongoose.model('PaymentPromise', paymentPromiseSchema);
module.exports.PROMISE_STATUSES = PROMISE_STATUSES;