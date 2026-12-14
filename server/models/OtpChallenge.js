const mongoose = require('mongoose');

/**
 * Tracks server-side OTP verification challenges without storing any plaintext OTP.
 * The SMS provider (MSG91 / 2Factor) handles OTP generation and verification;
 * any provider session token is encrypted with AES-256-GCM before storage.
 */
const otpChallengeSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Invalid Indian mobile number'],
    },
    provider: {
      type: String,
      required: true,
      enum: ['msg91', 'twofactor'],
    },
    providerSessionCipher: {
      type: String,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    lastSentAt: {
      type: Date,
      required: true,
    },
    requestWindowStart: {
      type: Date,
      required: true,
    },
    requestCount: {
      type: Number,
      default: 1,
      min: 0,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxAttempts: {
      type: Number,
      default: 5,
      min: 1,
    },
    consumedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Automatically clean up stale challenges once their window/TTL elapses.
otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });

module.exports = mongoose.model('OtpChallenge', otpChallengeSchema);
