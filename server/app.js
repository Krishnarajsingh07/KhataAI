const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const pinoHttp = require('pino-http');
const errorHandler = require('./middleware/errorHandler');
const logger = require('./utils/logger');
const { helmetConfig, permissionsPolicy } = require('./config/security');
const { globalLimiter, authLimiter } = require('./middleware/rateLimit');

const app = express();

// ── 0. Proxy trust + header hardening ────────────────────────────────────────
// Behind a reverse proxy (Render, etc.) — trust the first hop so req.ip and
// rate limiting see the real client address instead of the proxy's.
app.set('trust proxy', 1);
app.disable('x-powered-by');

// ── 1. Request logging ───────────────────────────────────────────────────────
// Structured JSON in production; pretty-printed in development. The `res`
// serializer is REQUIRED — without it pino-http falls back to its default,
// which dumps every response header into each log line.
app.use(pinoHttp({
  logger,
  genReqId: (req) => req.headers['x-request-id'] || crypto.randomUUID(),
  autoLogging: {
    ignore: (req) =>
      req.url === '/health' ||
      req.url === '/api/health' || // existing Render probe — keep suppressing
      req.url === '/favicon.ico',
  },
  serializers: {
    req(req) {
      return { id: req.id, method: req.method, url: req.url };
    },
    res(res) {
      return { statusCode: res.statusCode };
    },
  },
}));

// Echo request-id back to client so callers can correlate logs with responses.
app.use((req, res, next) => { if (req.id) res.setHeader('X-Request-Id', req.id); next(); });

// ── 2. Security headers ──────────────────────────────────────────────────────
// CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy,
// CORP/COOP/COEP, Origin-Agent-Cluster — all defined in config/security.js.
app.use(helmetConfig);
app.use(permissionsPolicy);

// ── 3. CORS ──────────────────────────────────────────────────────────────────
// Explicit allowlist — never '*'. Defaults to the deployed frontend; adds any
// env-configured origins and (outside production) the local dev servers.
const parseOrigins = (value) =>
  String(value || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const allowedOrigins = new Set([
  'https://khataai-frontend.onrender.com',
  ...parseOrigins(process.env.CLIENT_URL),
  ...parseOrigins(process.env.CORS_ORIGINS),
]);

if (process.env.NODE_ENV !== 'production') {
  ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'].forEach(
    (origin) => allowedOrigins.add(origin)
  );
}

if (process.env.NODE_ENV === 'production' && allowedOrigins.size === 1) {
  console.warn(
    'Warning: no CLIENT_URL / CORS_ORIGINS configured. Only the default ' +
    'frontend origin will be allowed by CORS.'
  );
}

// Optional: also accept ephemeral Vercel preview deployments.
const allowVercelPreviews = process.env.CORS_ALLOW_VERCEL_PREVIEWS === 'true';
const VERCEL_PREVIEW_RE = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i;

app.use(cors({
  origin(origin, cb) {
    // No Origin header: same-origin server calls, curl, mobile WebViews, health
    // probes. Not browser cross-origin requests, so allow them.
    if (!origin || allowedOrigins.has(origin)) return cb(null, true);
    if (allowVercelPreviews && VERCEL_PREVIEW_RE.test(origin)) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Business-Id'],
  maxAge: 86400,
}));

// ── 4. Rate limiting ─────────────────────────────────────────────────────────
// Runs BEFORE body parsing so oversized/junk payloads are rejected without
// being parsed. globalLimiter covers all /api routes and the /health probe;
// authLimiter adds a tighter cap on the auth mount.
app.use('/api', globalLimiter);
app.use('/api/auth', authLimiter);
app.use('/health', globalLimiter);

// ── 5. Body parsers ──────────────────────────────────────────────────────────
// NOTE: limit stays at 12mb (NOT 100kb). Document uploads (Phase 3) and OCR /
// payment screenshots travel as base64 JSON and can reach the 10 MB per-file
// cap (see documentStorage MAX_UPLOAD_BYTES), so a 100kb cap would reject them.
app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended: true, limit: '12mb' }));

// ── 6. Mongo sanitize (body only) ────────────────────────────────────────────
// Strips $ and . from user-supplied keys to block NoSQL injection.
// express-mongo-sanitize@2 tries to mutate req.query, which is a read-only
// getter in Express 5 (throws). So we sanitize only req.body — the object we
// control — using the underlying sanitize function directly.
const sanitizeLib = require('express-mongo-sanitize');
app.use((req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    sanitizeLib.sanitize(req.body, { replaceWith: '_' });
  }
  next();
});

// ── 7. Compression ───────────────────────────────────────────────────────────
// After security headers, before routes.
app.use(compression());

// ── 8. Health check ──────────────────────────────────────────────────────────
// Unauthenticated, no DB hit, no auth middleware.
app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), env: process.env.NODE_ENV });
});

// ── 9. Routes ────────────────────────────────────────────────────────────────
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

// ── 10. 404 + error handler ──────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Error handler (must be last)
app.use(errorHandler);

module.exports = app;
