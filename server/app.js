const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const pinoHttp = require('pino-http');
const errorHandler = require('./middleware/errorHandler');
const { createRateLimiter } = require('./middleware/rateLimiter');
const logger = require('./utils/logger');

const app = express();

// Behind a reverse proxy (Render, etc.) — trust the first hop so req.ip and
// rate limiting see the real client address instead of the proxy's.
app.set('trust proxy', 1);

// Comma-separated origin lists, so one deployment can allow several frontends
// (e.g. a production domain plus a custom domain) without code changes.
const parseOrigins = (value) =>
  String(value || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const allowedOrigins = new Set([
  ...parseOrigins(process.env.CLIENT_URL),
  ...parseOrigins(process.env.CORS_ORIGINS),
]);

// Always allow the local Vite/Vite-preview dev servers outside production so a
// developer's .env can never accidentally lock them out.
if (process.env.NODE_ENV !== 'production') {
  ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'].forEach(
    (origin) => allowedOrigins.add(origin)
  );
}

if (process.env.NODE_ENV === 'production' && allowedOrigins.size === 0) {
  console.warn(
    'Warning: no CLIENT_URL / CORS_ORIGINS configured. Browser requests from the ' +
    'deployed frontend will be rejected by CORS.'
  );
}

// Optional: also accept ephemeral Vercel preview deployments.
const allowVercelPreviews = process.env.CORS_ALLOW_VERCEL_PREVIEWS === 'true';
const VERCEL_PREVIEW_RE = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i;

// CORS
app.use(cors({
  origin: (origin, callback) => {
    // No Origin header: same-origin server calls, curl, mobile WebViews, health
    // probes. These are not browser cross-origin requests, so allow them.
    if (!origin) return callback(null, true);
    if (allowedOrigins.has(origin)) return callback(null, true);
    if (allowVercelPreviews && VERCEL_PREVIEW_RE.test(origin)) return callback(null, true);

    const err = new Error('Not allowed by CORS');
    err.statusCode = 403;
    return callback(err);
  },
  credentials: true,
}));

// Body parsers
// Note: document uploads (Phase 3) travel as base64 JSON through the existing
// axios instance, so the JSON limit is raised above the 10 MB per-file cap.
app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended: false, limit: '12mb' }));

// ── Mongo Sanitize: strip $ and . from user-supplied keys ────────────────────
// Prevents NoSQL injection attacks where query operators ($where, $gt) are
// injected through request bodies. Applied after body parsing, before routes.
// NOTE: express-mongo-sanitize@2 tries to mutate req.query which is a
// read-only getter in Express 5. We sanitize only req.body (the mutable
// object we control) using the underlying sanitize function directly.
const sanitizeLib = require('express-mongo-sanitize');
app.use((req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    sanitizeLib.sanitize(req.body, { replaceWith: '_' });
  }
  next();
});

// ── Helmet: CSP, HSTS, and all default security headers ─────────────────────
// Content-Security-Policy is configured for an SPA served from the same origin.
// HSTS is only sent in production so dev workflows aren't broken.
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc:     ["'self'"],
      scriptSrc:      ["'self'"],
      styleSrc:       ["'self'", "'unsafe-inline'"],   // Tailwind inlines styles
      imgSrc:         ["'self'", 'data:', 'blob:'],    // blob: for PDF previews
      connectSrc:     ["'self'"],
      fontSrc:        ["'self'", 'https://fonts.gstatic.com'],
      objectSrc:      ["'none'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
    },
  },
  hsts: process.env.NODE_ENV === 'production'
    ? { maxAge: 63072000, includeSubDomains: true, preload: true }
    : false,
  // X-Frame-Options / X-Content-Type-Options / Referrer-Policy all come from
  // helmet's defaults, so the manual setHeader block below is removed.
  crossOriginResourcePolicy: { policy: 'same-site' },
}));

// ── Pino HTTP request logger ─────────────────────────────────────────────────
// Logs structured JSON in production; pretty-prints in development.
// Never logs req.body, req.headers.authorization, or phone numbers.
app.use(pinoHttp({
  logger,
  // Suppress health-check noise in logs.
  autoLogging: { ignore: (req) => req.url === '/api/health' },
  serializers: {
    req(req) {
      return {
        id:     req.id,
        method: req.method,
        url:    req.url,
        // Deliberately omit body, authorization header, phone numbers.
      };
    },
    // Without this, pino-http falls back to its default res serializer, which
    // dumps every response header (CSP, etag, x-* ...) into each log line.
    res(res) {
      return { statusCode: res.statusCode };
    },
  },
}));

// ── Global rate limit: 300 requests per 15 minutes per IP/user ───────────────
// Protects every endpoint. Auth routes get a tighter limit in routes/auth.js.
const globalLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: 'Too many requests. Please slow down.',
});
app.use(globalLimiter);

// Routes
app.use('/api/health', require('./routes/health'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/customers', require('./routes/customers'));
app.use('/api/transactions', require('./routes/transactions'));
app.use('/api/reminders', require('./routes/reminders'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/assistant', require('./routes/assistant'));
app.use('/api/voice', require('./routes/voice'));
app.use('/api/whatsapp', require('./routes/whatsapp'));

// Expense routes
app.use('/api/expenses', require('./routes/expense'));

// Call routes (AI calling) + callback schedules + payment promises
app.use('/api/calls', require('./routes/call'));
app.use('/api/callbacks', require('./routes/callbacks'));
app.use('/api/payment-promises', require('./routes/paymentPromises'));

// Settings routes
app.use('/api/settings', require('./routes/settings'));
// Business routes (Multi-Business Management)
app.use('/api/businesses', require('./routes/business'));
// Billing routes (Smart Billing System)
app.use('/api/billing', require('./routes/billing'));

// Product Sales Analytics
app.use('/api/product-sales', require('./routes/productSales'));

// Equipment Usage Analytics
app.use('/api/equipment-analytics', require('./routes/equipmentAnalytics'));

// Equipment Management (tractor / machinery businesses — business-scoped)
app.use('/api/equipment', require('./routes/equipment'));

// Inventory Intelligence
app.use('/api/inventory', require('./routes/inventory'));

// Smart Document Management (bill photos, PDFs, payment screenshots)
app.use('/api/documents', require('./routes/documents'));

// OCR / text recognition review (Phase 4 — bill & payment extraction, review,
// matching and bill confirmation)
app.use('/api/ocr', require('./routes/ocr'));

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Error handler (must be last)
app.use(errorHandler);

module.exports = app;
