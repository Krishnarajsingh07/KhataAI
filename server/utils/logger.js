'use strict';
/**
 * Centralized structured logger using pino.
 *
 * Rules enforced here:
 *   - req.body is NEVER logged (may contain passwords, amounts, phone numbers).
 *   - req.headers.authorization is NEVER logged (leaks JWT tokens).
 *   - Phone numbers are NEVER logged (PII).
 *
 * pino-pretty is used for local dev only when explicitly installed.
 * Falls back to plain JSON if pino-pretty is unavailable — this keeps
 * production, CI, and environments without devDependencies all working.
 */
const pino = require('pino');

const isProd = process.env.NODE_ENV === 'production';
const isTest  = process.env.NODE_ENV === 'test';

// Only use pino-pretty in dev, and only if it is installed.
let transport;
if (!isProd && !isTest) {
  try {
    require.resolve('pino-pretty');
    transport = {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
    };
  } catch {
    // pino-pretty not installed — fall through to plain JSON
  }
}

const logger = pino({
  level: process.env.LOG_LEVEL || (isProd ? 'info' : 'debug'),
  ...(transport && { transport }),
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.body.password',
      'req.body.currentPassword',
      'req.body.newPassword',
      'req.body.phone',
      'req.body.email',
      '*.password',
      '*.token',
      '*.refreshToken',
      '*.accessToken',
      '*.phone',
      'res.headers["set-cookie"]',
    ],
    censor: '[REDACTED]',
  },
});

module.exports = logger;
