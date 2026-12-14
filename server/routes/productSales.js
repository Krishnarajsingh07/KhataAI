const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const protect = require('../middleware/protect');
const { attachBusinessScope } = require('../middleware/businessScope');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { getProductSalesAnalytics } = require('../controllers/productSalesController');

// All product-sales routes require a valid JWT.
router.use(protect);

// Resolve + ownership-check the business scope so sales figures are never
// combined across businesses (Phase 5).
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

const readLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 120 });

router.get('/analytics', readLimiter, getProductSalesAnalytics);

module.exports = router;
