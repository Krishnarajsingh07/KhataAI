const mongoose = require('mongoose');

const REMINDER_TYPES = ['payment_reminder', 'overdue_reminder', 'follow_up'];
const REMINDER_STATUSES = ['pending', 'scheduled', 'sent', 'completed', 'cancelled', 'failed'];
const REMINDER_CHANNELS = ['in_app', 'whatsapp', 'sms', 'email'];
const DELIVERY_STATUSES = ['not_sent', 'prepared', 'sent', 'failed'];

const reminderSchema = new mongoose.Schema(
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
    transaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
    amount: {
      type: Number,
      required: [true, 'Reminder amount is required'],
      min: [0.01, 'Reminder amount must be greater than 0'],
      validate: {
        validator: (v) => typeof v === 'number' && Number.isFinite(v) && v > 0,
        message: 'Reminder amount must be a valid positive number',
      },
    },
    dueDate: {
      type: Date,
      required: [true, 'Payment due date is required'],
    },
    scheduledAt: {
      type: Date,
      required: [true, 'Reminder scheduled date and time is required'],
    },
    message: {
      type: String,
      trim: true,
      maxlength: [1000, 'Message cannot exceed 1000 characters'],
      default: '',
    },
    reminderType: {
      type: String,
      enum: {
        values: REMINDER_TYPES,
        message: 'Invalid reminder type',
      },
      default: 'payment_reminder',
    },
    status: {
      type: String,
      enum: {
        values: REMINDER_STATUSES,
        message: 'Invalid reminder status',
      },
      default: 'scheduled',
    },
    channel: {
      type: String,
      enum: {
        values: REMINDER_CHANNELS,
        message: 'Invalid reminder channel',
      },
      default: 'in_app',
    },
    deliveryStatus: {
      type: String,
      enum: {
        values: DELIVERY_STATUSES,
        message: 'Invalid delivery status',
      },
      default: 'not_sent',
    },
    sentAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    failureReason: {
      type: String,
      trim: true,
      maxlength: [500, 'Failure reason cannot exceed 500 characters'],
      default: '',
    },
    autoResolvedReason: {
      type: String,
      trim: true,
      maxlength: [200, 'Reason cannot exceed 200 characters'],
      default: '',
    },
    deletedAt:   { type: Date, default: null },
    deletedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

reminderSchema.index({ owner: 1, status: 1, scheduledAt: 1 });
reminderSchema.index({ owner: 1, customer: 1, status: 1 });
reminderSchema.index({ owner: 1, dueDate: 1 });

module.exports = mongoose.model('Reminder', reminderSchema);
module.exports.REMINDER_TYPES = REMINDER_TYPES;
module.exports.REMINDER_STATUSES = REMINDER_STATUSES;
module.exports.REMINDER_CHANNELS = REMINDER_CHANNELS;
module.exports.DELIVERY_STATUSES = DELIVERY_STATUSES;
