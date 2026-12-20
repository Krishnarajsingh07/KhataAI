'use strict';
/**
 * Centralized security middleware.
 *
 * Exports:
 *   - helmetConfig       — pre-configured helmet(...) middleware
 *   - permissionsPolicy  — Express middleware that sets the Permissions-Policy header
 *
 * helmet is the only dependency. Defaults are disabled so the exact header set
 * below is applied (nothing implicit).
 */
const helmet = require('helmet');

// Production-only: force browsers to upgrade insecure (http) requests to https.
const isProd = process.env.NODE_ENV === 'production';

const helmetConfig = helmet({
  // Apply only what is declared here — no implicit helmet defaults.
  useDefaults: false,

  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:', 'https:'],
      'font-src': ["'self'", 'https://fonts.gstatic.com'],
      'connect-src': ["'self'", 'https://khataai-frontend.onrender.com'],
      'object-src': ["'none'"],
      'frame-ancestors': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"],
      ...(isProd ? { 'upgrade-insecure-requests': [] } : {}),
    },
  },

  strictTransportSecurity: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },

  xFrameOptions: { action: 'deny' },
  xContentTypeOptions: true,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  crossOriginOpenerPolicy: { policy: 'same-origin' },
  crossOriginResourcePolicy: { policy: 'same-origin' },
  crossOriginEmbedderPolicy: { policy: 'require-corp' },
  originAgentCluster: true,
  xXssProtection: false, // disable legacy X-XSS-Protection
  xPoweredBy: true,       // hide the X-Powered-By header
});

// Permissions-Policy: opt out of powerful browser features by default.
function permissionsPolicy(_req, res, next) {
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
  );
  next();
}

module.exports = { helmetConfig, permissionsPolicy };
