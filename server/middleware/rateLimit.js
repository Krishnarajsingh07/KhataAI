'use strict';
/**
 * Rate limiting middleware built on express-rate-limit.
 *
 * Exports:
 *   - globalLimiter — broad per-IP cap for all routes
 *   - authLimiter   — tighter cap for login/auth routes (only failed attempts count)
 *   - heavyLimiter  — cap for expensive routes (reports, exports, AI, etc.)
 *
 * No custom key generators: the default per-IP key is used. `trust proxy` is
 * configured in app.js so the real client IP is seen behind Render's proxy.
 */
const { rateLimit } = require('express-rate-limit');

const isProd = process.env.NODE_ENV === 'production';

// Emit the current IETF draft RateLimit headers; drop the legacy X-RateLimit-* ones.
const standardHeaders = 'draft-8';
const legacyHeaders = false;

const globalLimiter = rateLimit({
  windowMs: 60_000,
  limit: 200,
  standardHeaders,
  legacyHeaders,
  message: { error: 'Too many requests. Please slow down.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: isProd ? 10 : 100,
  skipSuccessfulRequests: true,
  standardHeaders,
  legacyHeaders,
  message: { error: 'Too many login attempts. Try again in 15 minutes.' },
});

const heavyLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders,
  legacyHeaders,
});

module.exports = { globalLimiter, authLimiter, heavyLimiter };
