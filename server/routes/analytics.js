const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const protect = require('../middleware/protect');
const { attachBusinessScope } = require('../middleware/businessScope');
const { createRateLimiter } = require('../middleware/rateLimiter');
const {
  getOverview,
  getMonthly,
  getDaily,
  getCustomers,
  getCollections,
  getReports,
  exportTransactionsCsv,
  exportMonthlyCsv,
  exportReportPdf,
} = require('../controllers/analyticsController');

// Exports are heavier (file generation) so they get a tighter budget.
const exportLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 20 });

// All analytics routes require a valid JWT.
router.use(protect);

// Resolve + ownership-check the business scope so reporting never mixes
// figures from different businesses (Phase 5). Unscoped requests stay legacy.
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

// Export endpoints must precede any generic path.
router.get('/export/transactions', exportLimiter, exportTransactionsCsv);
router.get('/export/monthly', exportLimiter, exportMonthlyCsv);
router.get('/export/report', exportLimiter, exportReportPdf);

router.get('/overview', getOverview);
router.get('/monthly', getMonthly);
router.get('/daily', getDaily);
router.get('/customers', getCustomers);
router.get('/collections', getCollections);
router.get('/reports', getReports);

module.exports = router;
