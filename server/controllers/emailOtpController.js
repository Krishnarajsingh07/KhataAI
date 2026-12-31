'use strict';

const mongoose = require('mongoose');
const User = require('../models/User');
const OtpCode = require('../models/OtpCode');
const generateToken = require('../utils/generateToken');
const { findOrCreateUserByEmail } = require('../services/authHelpers');
const { isConfigured, generateOtp, hashOtp, otpTtlMinutes, sendOtpEmail } = require('../services/emailService');
const { createRateLimiter } = require('../middleware/rateLimiter');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const emailOtpRequestLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: 'Too many OTP requests from this IP. Please try again later.',
});

const perEmailLimiter = (() => {
  const hits = new Map();
  return (email) => {
    const now = Date.now();
    const cutoff = now - 10 * 60 * 1000;
    const recent = (hits.get(email) || []).filter((ts) => ts > cutoff);
    if (recent.length >= 3) return false;
    recent.push(now);
    hits.set(email, recent);
    return true;
  };
})();

const checkDbReady = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected. Please try again later.' });
    return false;
  }
  return true;
};

const userPayload = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  createdAt: user.createdAt,
});

const requestEmailOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body && req.body.email);

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ success: false, code: 'INVALID_EMAIL', message: 'Enter a valid email address.' });
    }

    if (!process.env.EMAIL_PROVIDER_API_KEY) {
      return res.status(501).json({ success: false, code: 'OTP_NOT_CONFIGURED_EMAIL', message: 'Email OTP is not configured on the server yet. Please sign in with email and password.' });
    }

    if (!checkDbReady(res)) return;

    // IP-level rate limit handled by middleware; per-email rate limit here
    if (!perEmailLimiter(email)) {
      return res.status(429).json({ success: false, code: 'OTP_RATE_LIMITED', message: 'Too many OTP requests for this email. Please try again later.' });
    }

    // Find user by email (do not leak existence)
    const user = await User.findOne({ email });

    // Generate OTP
    const otp = generateOtp();
    const otpHash = hashOtp(otp);
    const expiresAt = new Date(Date.now() + otpTtlMinutes() * 60 * 1000);

    // Remove any prior unexpired codes for this email
    await OtpCode.deleteMany({ email, channel: 'email' });

    await OtpCode.create({
      email,
      phone: null,
      otp_hash: otpHash,
      channel: 'email',
      expires_at: expiresAt,
      attempts: 0,
    });

    // Send email via Resend (do NOT log OTP)
    await sendOtpEmail({ to: email, otp });

    return res.status(200).json({
      success: true,
      message: 'OTP sent successfully.',
      email,
      expiresInSeconds: otpTtlMinutes() * 60,
    });
  } catch (err) {
    if (err && err.statusCode) {
      return res.status(err.statusCode).json({ success: false, code: err.code || 'EMAIL_SEND_FAILED', message: err.message });
    }
    console.error('requestEmailOtp error:', err && err.message);
    return res.status(500).json({ success: false, code: 'OTP_INTERNAL_ERROR', message: 'Unable to process OTP request right now.' });
  }
};

const verifyEmailOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body && req.body.email);
    const code = String((req.body && req.body.code) || '').trim();

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ success: false, code: 'INVALID_EMAIL', message: 'Enter a valid email address.' });
    }
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ success: false, code: 'INVALID_OTP_FORMAT', message: 'Enter a valid 6-digit numeric OTP.' });
    }

    if (!checkDbReady(res)) return;

    const record = await OtpCode.findOne({ email, channel: 'email' }).sort({ created_at: -1 });

    if (!record) {
      return res.status(400).json({ success: false, code: 'OTP_NOT_REQUESTED', message: 'No active OTP found. Please request a new OTP.' });
    }

    if (record.expires_at.getTime() <= Date.now()) {
      await OtpCode.deleteOne({ _id: record._id });
      return res.status(410).json({ success: false, code: 'OTP_EXPIRED', message: 'OTP has expired. Please request a new OTP.' });
    }

    if (record.attempts >= 5) {
      return res.status(429).json({ success: false, code: 'TOO_MANY_ATTEMPTS', message: 'Too many failed OTP attempts. Please request a new OTP.' });
    }

    const submittedHash = hashOtp(code);
    if (submittedHash !== record.otp_hash) {
      await OtpCode.updateOne({ _id: record._id }, { $inc: { attempts: 1 } });
      const updated = await OtpCode.findById(record._id);
      const remaining = Math.max(0, 5 - (updated ? updated.attempts : record.attempts + 1));
      if (remaining === 0) {
        return res.status(429).json({ success: false, code: 'TOO_MANY_ATTEMPTS', message: 'Too many failed OTP attempts. Please request a new OTP.' });
      }
      return res.status(400).json({ success: false, code: 'INVALID_OTP', message: `Invalid OTP. ${remaining} attempt(s) remaining.` });
    }

    // Correct — delete row and issue session
    await OtpCode.deleteOne({ _id: record._id });

    const user = await findOrCreateUserByEmail(email);

    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      message: 'OTP verified successfully.',
      token,
      user: userPayload(user),
    });
  } catch (err) {
    console.error('verifyEmailOtp error:', err && err.message);
    return res.status(500).json({ success: false, code: 'OTP_INTERNAL_ERROR', message: 'Unable to process OTP request right now.' });
  }
};

module.exports = {
  emailOtpRequestLimiter,
  requestEmailOtp,
  verifyEmailOtp,
};
