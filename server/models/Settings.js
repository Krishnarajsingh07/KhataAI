const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Business details
    businessName: {
      type: String,
      default: '',
      trim: true,
    },
    ownerName: {
      type: String,
      default: '',
      trim: true,
    },
    businessPhone: {
      type: String,
      default: '',
      trim: true,
    },
    businessEmail: {
      type: String,
      default: '',
      trim: true,
    },
    businessAddress: {
      type: String,
      default: '',
      trim: true,
    },
    gstNumber: {
      type: String,
      default: '',
      trim: true,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
    },
    // Preferences
    language: {
      type: String,
      enum: ['en', 'hi', 'hinglish', 'mr', 'gu'],
      default: 'en',
    },
    theme: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'system',
    },
    // Notification preferences
    notifications: {
      paymentReminders: {
        type: Boolean,
        default: true,
      },
      overdueAlerts: {
        type: Boolean,
        default: true,
      },
      dailySummaries: {
        type: Boolean,
        default: true,
      },
      transactionNotifications: {
        type: Boolean,
        default: true,
      },
      lowStockAlerts: {
        type: Boolean,
        default: true,
      },
      morningGreetings: {
        type: Boolean,
        default: true,
      },
      noonGreetings: {
        type: Boolean,
        default: true,
      },
      eveningGreetings: {
        type: Boolean,
        default: true,
      },
      // WhatsApp settings
      whatsapp: {
        connected: {
          type: Boolean,
          default: false,
        },
        phoneNumberId: {
          type: String,
          default: '',
        },
        businessAccountId: {
          type: String,
          default: '',
        },
        autoPaymentReminders: {
          type: Boolean,
          default: false,
        },
        sendReceipts: {
          type: Boolean,
          default: false,
        },
      },
      // Data backup
      lastBackup: {
        type: Date,
        default: null,
      },
      // Consent tracking
      consents: {
        whatsappReminders: {
          type: Boolean,
          default: false,
        },
        smsReminders: {
          type: Boolean,
          default: false,
        },
        aiAssistant: {
          type: Boolean,
          default: false,
        },
      },
    },
    // Audit metadata
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Index for fast lookup by owner
settingsSchema.index({ owner: 1 }, { unique: true });

const Settings = mongoose.model('Settings', settingsSchema);

module.exports = Settings;
