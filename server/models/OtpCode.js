'use strict';

const mongoose = require('mongoose');

const otpCodeSchema = new mongoose.Schema(
  {
    email: { type: String, trim: true, lowercase: true, default: null },
    phone: { type: String, trim: true, default: null },
    otp_hash: { type: String, required: true },
    channel: { type: String, required: true, enum: ['email', 'whatsapp'] },
    expires_at: { type: Date, required: true },
    attempts: { type: Number, default: 0, min: 0 },
    created_at: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

otpCodeSchema.index({ email: 1 });
otpCodeSchema.index({ phone: 1 });

module.exports = mongoose.model('OtpCode', otpCodeSchema);
