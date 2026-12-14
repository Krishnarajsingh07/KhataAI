const mongoose = require('mongoose');

const callLogSchema = new mongoose.Schema(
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
    providerCallId: {
      type: String,
      index: true,
    },
    phoneNumber: {
      type: String,
      trim: true,
      validate: {
        validator: (v) => !v || /^[6-9]\d{9}$/.test(v),
        message: 'Please enter a valid 10-digit Indian mobile number',
      },
    },
    callPurpose: {
      type: String,
      enum: [
        'outstanding_payment_reminder',
        'payment_commitment_followup',
        'general_account_reminder',
        'custom',
      ],
      default: 'outstanding_payment_reminder',
    },
    language: {
      type: String,
      enum: ['en', 'hi', 'hinglish', 'mr', 'gu'],
      default: 'en',
    },
    status: {
      type: String,
      enum: [
        'queued',
        'initiated',
        'ringing',
        'answered',
        'completed',
        'busy',
        'no_answer',
        'failed',
        'cancelled',
      ],
      default: 'queued',
    },
    startTime: {
      type: Date,
      default: Date.now,
    },
    endTime: {
      type: Date,
    },
    duration: {
      type: Number,
      default: 0,
    },
    transcript: {
      type: String,
      default: '',
    },
    summary: {
      type: String,
      default: '',
    },
    failureReason: {
      type: String,
      default: '',
    },
    customerResponse: {
      type: String,
      default: '',
    },
    promisedAmount: {
      type: Number,
      default: 0,
    },
    promisedDate: {
      type: Date,
      default: null,
    },
    callbackRequested: {
      type: Boolean,
      default: false,
    },
    callbackScheduledFor: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Index for paginated listings sorted by newest
callLogSchema.index({ userId: 1, startTime: -1 });

// Index for customer-based queries
callLogSchema.index({ customerId: 1, startTime: -1 });

module.exports = mongoose.model('CallLog', callLogSchema);