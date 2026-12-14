'use strict';
const express = require('express');
const mongoose = require('mongoose');
const protect = require('../middleware/protect');
const { attachBusinessScope } = require('../middleware/businessScope');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { getEquipmentAnalytics } = require('../controllers/equipmentAnalyticsController');

const router = express.Router();

// All equipment analytics endpoints require authentication.
router.use(protect);

// Resolve + ownership-check the business scope so usage/revenue figures are
// never combined across businesses (Phase 4/5).
router.use(attachBusinessScope);

// Graceful 503 while the database is unavailable (mirrors routes/analytics.js).
router.use((req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res
      .status(503)
      .json({ success: false, message: 'Database not connected. Please try again later.' });
  }
  next();
});

const readLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 120 });

router.get('/analytics', readLimiter, getEquipmentAnalytics);

module.exports = router;
