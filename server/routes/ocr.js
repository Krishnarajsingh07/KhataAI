const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const protect = require('../middleware/protect');
const { attachBusinessScope } = require('../middleware/businessScope');
const { createRateLimiter } = require('../middleware/rateLimiter');
const {
  getMeta,
  extractBill,
  extractPayment,
  extractDocument,
  getDocumentReview,
  matchCustomer,
  matchProducts,
  confirmBill,
} = require('../controllers/ocrController');

// Recognition may call an external vision model, so it gets a tighter budget
// than the read-only review/match endpoints.
const extractLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Too many document scans. Please wait a moment and try again.',
});

// Confirming a bill writes money — keep it on the same budget as bill creation.
const confirmLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 30 });

// All OCR routes require a valid JWT.
router.use(protect);
router.use(attachBusinessScope);

// Belt-and-braces DB guard so a disconnected DB never throws a 500.
router.use((req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res
      .status(503)
      .json({ success: false, message: 'Database not connected. Please try again later.' });
  }
  return next();
});

router.get('/meta', getMeta);

// Extraction (read-only — never creates a bill or a payment).
router.post('/bills/extract', extractLimiter, extractBill);
router.post('/payments/extract', extractLimiter, extractPayment);
router.post('/documents/:id/extract', extractLimiter, extractDocument);
router.get('/documents/:id/review', getDocumentReview);

// Matching against the owner's real customers / catalogue.
router.post('/match/customer', matchCustomer);
router.post('/match/products', matchProducts);

// The ONLY write that creates money. Rejects payment screenshots.
router.post('/bills/confirm', confirmLimiter, confirmBill);

module.exports = router;
