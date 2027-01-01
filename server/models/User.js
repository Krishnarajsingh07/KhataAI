const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address'],
    },
    googleId: {
      type: String,
      default: null,
      index: true,
    },
    authProvider: {
      type: String,
      enum: ['local', 'google', 'otp'],
      default: 'local',
    },
    phone: {
      type: String,
      required: false,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian mobile number'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false, // never returned in queries by default
    },
    // ─── Profile & preferences ─────────────────────────────────────────────
    profilePhoto: {
      type: String,
      default: '',
    },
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
    // ─── Notification preferences ──────────────────────────────────────────
    notifications: {
      paymentReminders: { type: Boolean, default: true },
      overdueAlerts: { type: Boolean, default: true },
      dailySummaries: { type: Boolean, default: true },
      transactionNotifications: { type: Boolean, default: true },
      lowStockAlerts: { type: Boolean, default: true },
      morningGreetings: { type: Boolean, default: true },
      noonGreetings: { type: Boolean, default: true },
      eveningGreetings: { type: Boolean, default: true },
    },
    // ─── Business profile ──────────────────────────────────────────────────
    business: {
      businessName: { type: String, default: '' },
      ownerName: { type: String, default: '' },
      businessPhone: { type: String, default: '' },
      businessEmail: { type: String, default: '' },
      businessAddress: { type: String, default: '' },
      gstNumber: { type: String, default: '' },
      currency: { type: String, default: 'INR' },
      timezone: { type: String, default: 'Asia/Kolkata' },
    },
    // ─── WhatsApp integration ──────────────────────────────────────────────
    whatsapp: {
      connected: { type: Boolean, default: false },
      phoneNumberId: { type: String, default: '' },
      businessAccountId: { type: String, default: '' },
      autoPaymentReminders: { type: Boolean, default: false },
      sendReceipts: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

// Hash password before saving
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

// Instance method: compare plain password with stored hash
userSchema.methods.matchPassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

userSchema.set('toJSON', {
  transform: (_, ret) => {
    delete ret.password;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
