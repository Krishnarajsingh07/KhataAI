const mongoose = require('mongoose');

const callbackScheduleSchema = new mongoose.Schema(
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
    paymentPromiseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentPromise',
    },
    scheduledDate: {
      type: Date,
      required: true,
    },
    scheduledTime: {
      type: String,
      required: true,
    },
    reason: {
      type: String,
      enum: [
        'ai_conversation',
        'payment_promise_followup',
        'manual',
        'customer_profile',
        'overdue_reminder',
      ],
      default: 'manual',
    },
    status: {
      type: String,
      enum: [
        'scheduled',
        'due',
        'in_progress',
        'completed',
        'missed',
        'cancelled',
      ],
      default: 'scheduled',
    },
    notes: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

// Index for user-based queries
callbackScheduleSchema.index({ userId: 1, status: 1 });

// Index for customer-based queries
callbackScheduleSchema.index({ customerId: 1, status: 1 });

// Index for payment promise queries
callbackScheduleSchema.index({ paymentPromiseId: 1 });

module.exports = mongoose.model('CallbackSchedule', callbackScheduleSchema);
