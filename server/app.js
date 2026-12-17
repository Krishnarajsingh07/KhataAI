const express = require('express');
const cors = require('cors');
const errorHandler = require('./middleware/errorHandler');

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

// Phase 1 security: minimal hardening headers without an external dep.
// These four cover the highest-impact browser attack vectors for an SPA.
app.use((_req, res, next) => {
  // Prevent browsers sniffing a different content-type than what we send.
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Deny framing to block clickjacking — the app is not embedded anywhere.
  res.setHeader('X-Frame-Options', 'DENY');
  // Don't send the full Referer URL to third-party origins (analytics images, etc.)
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Basic XSS filter header for older browsers (belt-and-suspenders).
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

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
