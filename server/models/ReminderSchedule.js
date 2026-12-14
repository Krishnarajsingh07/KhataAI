const mongoose = require('mongoose');

/**
 * Phase 5 — Automatic payment reminder configuration.
 *
 * This model does NOT store reminders themselves (that stays in `Reminder`).
 * It only stores the *owner-level rules* that the reminder scheduler uses to
 * generate `Reminder` documents automatically. One document per owner.
 */

const SCHEDULE_CHANNELS = ['in_app', 'whatsapp', 'sms', 'email'];
const SCHEDULE_LANGUAGES = ['en', 'hi', 'hinglish', 'mr', 'gu'];

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const isValidTimeOfDay = (v) => HHMM_RE.test(String(v || '').trim());

// A single relative trigger (before due / on due / after due).
const triggerSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    // Negative = days BEFORE due date, 0 = on due date, positive = days AFTER due date.
    offsetDays: { type: Number, default: 0, min: -365, max: 365 },
    channel: {
      type: String,
      enum: { values: SCHEDULE_CHANNELS, message: 'Invalid reminder channel' },
      default: 'in_app',
    },
    timeOfDay: {
      type: String,
      default: '09:00',
      validate: { validator: isValidTimeOfDay, message: 'timeOfDay must be HH:mm (24h)' },
    },
  },
  { _id: false }
);

const customTriggerSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, maxlength: 60, default: 'Custom reminder' },
    enabled: { type: Boolean, default: true },
    offsetDays: { type: Number, required: true, min: -365, max: 365 },
    channel: {
      type: String,
      enum: { values: SCHEDULE_CHANNELS, message: 'Invalid reminder channel' },
      default: 'in_app',
    },
    timeOfDay: {
      type: String,
      default: '09:00',
      validate: { validator: isValidTimeOfDay, message: 'timeOfDay must be HH:mm (24h)' },
    },
  },
  { _id: false }
);

const reminderScheduleSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
      unique: true,
      index: true,
    },
    enabled: { type: Boolean, default: false },

    // Reminder N days before the payment due date
    beforeDue: {
      type: triggerSchema,
      default: () => ({ enabled: false, offsetDays: -3, channel: 'in_app', timeOfDay: '09:00' }),
    },
    // Reminder on the due date
    onDue: {
      type: triggerSchema,
      default: () => ({ enabled: false, offsetDays: 0, channel: 'in_app', timeOfDay: '09:00' }),
    },
    // Reminder N days after the due date
    afterDue: {
      type: triggerSchema,
      default: () => ({ enabled: false, offsetDays: 1, channel: 'in_app', timeOfDay: '09:00' }),
    },
    // Repeat once per day while the account stays overdue
    dailyOverdue: {
      type: triggerSchema,
      default: () => ({ enabled: false, offsetDays: 0, channel: 'in_app', timeOfDay: '10:00' }),
    },
    // Repeat every `intervalDays` while overdue (weekly follow-up by default)
    weeklyFollowUp: {
      enabled: { type: Boolean, default: false },
      intervalDays: { type: Number, default: 7, min: 1, max: 30 },
      channel: {
        type: String,
        enum: { values: SCHEDULE_CHANNELS, message: 'Invalid reminder channel' },
        default: 'in_app',
      },
      timeOfDay: {
        type: String,
        default: '10:00',
        validate: { validator: isValidTimeOfDay, message: 'timeOfDay must be HH:mm (24h)' },
      },
    },
    customSchedules: { type: [customTriggerSchema], default: [] },

    defaultChannel: {
      type: String,
      enum: { values: SCHEDULE_CHANNELS, message: 'Invalid reminder channel' },
      default: 'in_app',
    },
    defaultLanguage: {
      type: String,
      enum: { values: SCHEDULE_LANGUAGES, message: 'Invalid language' },
      default: 'en',
    },
    // Optional quiet hours (IST) during which automatic reminders are not scheduled.
    quietHours: {
      enabled: { type: Boolean, default: false },
      start: {
        type: String,
        default: '21:00',
        validate: { validator: isValidTimeOfDay, message: 'start must be HH:mm (24h)' },
      },
      end: {
        type: String,
        default: '08:00',
        validate: { validator: isValidTimeOfDay, message: 'end must be HH:mm (24h)' },
      },
    },

    lastRunAt: { type: Date, default: null },
    lastRunDateKey: { type: String, default: '' },
    lastRunCreated: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const ReminderSchedule = mongoose.model('ReminderSchedule', reminderScheduleSchema);

module.exports = ReminderSchedule;
module.exports.SCHEDULE_CHANNELS = SCHEDULE_CHANNELS;
module.exports.SCHEDULE_LANGUAGES = SCHEDULE_LANGUAGES;
module.exports.isValidTimeOfDay = isValidTimeOfDay;
