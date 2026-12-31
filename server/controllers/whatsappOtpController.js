'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const WhatsAppSession = require('../models/WhatsAppSession');
const generateToken = require('../utils/generateToken');
const { normalizeIndianPhone } = require('../utils/phone');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { findOrCreateUserByPhone } = require('../services/authHelpers');

const ALPHANUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // excludes ambiguous O,0,I,1

function generateCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ALPHANUM[Math.floor(Math.random() * ALPHANUM.length)];
  }
  return code;
}

function hashCode(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

const whatsappOtpRequestLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: 'Too many OTP requests from this IP. Please try again later.',
});

const perPhoneLimiter = (() => {
  const hits = new Map();
  return (phone) => {
    const now = Date.now();
    const cutoff = now - 10 * 60 * 1000;
    const recent = (hits.get(phone) || []).filter((ts) => ts > cutoff);
    if (recent.length >= 3) return false;
    recent.push(now);
    hits.set(phone, recent);
    return true;
  };
})();

const webhookLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Too many inbound messages. Please try again later.',
});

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

const requestWhatsAppOtp = async (req, res) => {
  try {
    const rawPhone = (req.body && req.body.phone) || '';
    const normalized = normalizeIndianPhone(rawPhone);

    if (!normalized.valid) {
      return res.status(400).json({ success: false, code: 'INVALID_PHONE', message: normalized.message });
    }

    if (!checkDbReady(res)) return;

    if (!perPhoneLimiter(normalized.phone10)) {
      return res.status(429).json({ success: false, code: 'OTP_RATE_LIMITED', message: 'Too many OTP requests for this phone. Please try again later.' });
    }

    const botNumber = String(process.env.WHATSAPP_BOT_NUMBER || '').replace(/\D/g, '');
    if (!botNumber) {
      return res.status(501).json({ success: false, code: 'OTP_NOT_CONFIGURED', message: 'WhatsApp OTP is not configured on the server yet.' });
    }

    const code = generateCode(6);
    const codeHash = hashCode(code);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    // Remove any prior pending sessions for this phone
    await WhatsAppSession.deleteMany({ phone: normalized.phone10 });

    const session = await WhatsAppSession.create({
      phone: normalized.phone10,
      wa_code: codeHash,
      status: 'pending',
      expires_at: expiresAt,
    });

    const waLink = `https://wa.me/${botNumber}?text=${encodeURIComponent(`KHATA-LOGIN ${code}`)}`;

    return res.status(200).json({
      success: true,
      message: 'WhatsApp login code generated. Open the link and send the message.',
      session_id: session._id.toString(),
      wa_link: waLink,
      expiresInSeconds: 600,
    });
  } catch (err) {
    console.error('requestWhatsAppOtp error:', err && err.message);
    return res.status(500).json({ success: false, code: 'OTP_INTERNAL_ERROR', message: 'Unable to process OTP request right now.' });
  }
};

const verifyWhatsAppOtp = async (req, res) => {
  try {
    const rawPhone = (req.body && req.body.phone) || '';
    const normalized = normalizeIndianPhone(rawPhone);
    if (!normalized.valid) {
      return res.status(400).json({ success: false, code: 'INVALID_PHONE', message: normalized.message });
    }

    const sessionId = String((req.body && req.body.session_id) || '').trim();
    if (!sessionId) {
      return res.status(400).json({ success: false, code: 'INVALID_SESSION', message: 'session_id is required.' });
    }

    if (!checkDbReady(res)) return;

    const session = await WhatsAppSession.findById(sessionId);
    if (!session || session.phone !== normalized.phone10) {
      return res.status(404).json({ success: false, code: 'SESSION_NOT_FOUND', message: 'No session found for this phone.' });
    }

    if (session.expires_at.getTime() <= Date.now()) {
      await WhatsAppSession.updateOne({ _id: session._id }, { $set: { status: 'expired' } });
      return res.status(410).json({ success: false, code: 'SESSION_EXPIRED', message: 'Session has expired. Please request a new code.' });
    }

    if (session.status === 'pending') {
      return res.status(400).json({ success: false, code: 'WAITING_FOR_MESSAGE', message: 'Waiting for the WhatsApp message. Please send the code to the bot number.' });
    }

    if (session.status === 'expired') {
      return res.status(410).json({ success: false, code: 'SESSION_EXPIRED', message: 'Session has expired. Please request a new code.' });
    }

    if (session.status !== 'verified') {
      return res.status(400).json({ success: false, code: 'NOT_VERIFIED', message: 'Session is not verified.' });
    }

    const user = await findOrCreateUserByPhone(normalized.phone10);

    // Consume session
    await WhatsAppSession.deleteOne({ _id: session._id });

    const token = generateToken(user._id);
    return res.status(200).json({
      success: true,
      message: 'WhatsApp OTP verified successfully.',
      token,
      user: userPayload(user),
    });
  } catch (err) {
    console.error('verifyWhatsAppOtp error:', err && err.message);
    return res.status(500).json({ success: false, code: 'OTP_INTERNAL_ERROR', message: 'Unable to process OTP request right now.' });
  }
};

const verifyInboundWebhook = async (req, res) => {
  try {
    const secret = String(req.headers['x-webhook-secret'] || '').trim();
    const expected = String(process.env.WHATSAPP_WEBHOOK_SECRET || '').trim();
    if (!expected || secret !== expected) {
      return res.status(403).json({ success: false, message: 'Invalid webhook secret.' });
    }

    const from = String((req.body && req.body.from) || '').replace(/\D/g, '');
    const text = String((req.body && req.body.text) || '').trim();

    if (!from || !text) {
      return res.status(400).json({ success: false, code: 'INVALID_PAYLOAD', message: 'from and text are required.' });
    }

    // Whitelist: only accept messages from the configured bot number
    const botNumber = String(process.env.WHATSAPP_BOT_NUMBER || '').replace(/\D/g, '');
    if (botNumber && from !== botNumber) {
      return res.status(403).json({ success: false, code: 'UNAUTHORIZED_SENDER', message: 'Messages are only accepted from the configured bot number.' });
    }

    const match = text.match(/^KHATA-LOGIN\s+(\S+)/i);
    if (!match) {
      return res.status(400).json({ success: false, code: 'INVALID_FORMAT', message: 'Expected "KHATA-LOGIN <code>".' });
    }

    const code = match[1];
    const codeHash = hashCode(code);

    if (!checkDbReady(res)) return;

    const session = await WhatsAppSession.findOne({ wa_code: codeHash, status: 'pending' });
    if (!session) {
      return res.status(404).json({ success: false, code: 'SESSION_NOT_FOUND', message: 'No matching pending session.' });
    }

    if (session.expires_at.getTime() <= Date.now()) {
      await WhatsAppSession.updateOne({ _id: session._id }, { $set: { status: 'expired' } });
      return res.status(410).json({ success: false, code: 'SESSION_EXPIRED', message: 'Session has expired.' });
    }

    await WhatsAppSession.updateOne({ _id: session._id }, { $set: { status: 'verified' } });

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('verifyInboundWebhook error:', err && err.message);
    return res.status(500).json({ success: false, code: 'OTP_INTERNAL_ERROR', message: 'Unable to process inbound message right now.' });
  }
};

module.exports = {
  whatsappOtpRequestLimiter,
  perPhoneLimiter,
  webhookLimiter,
  requestWhatsAppOtp,
  verifyWhatsAppOtp,
  verifyInboundWebhook,
};
