'use strict';
const express = require('express');
const mongoose = require('mongoose');
const protect = require('../middleware/protect');
const { attachBusinessScope } = require('../middleware/businessScope');
const { createRateLimiter } = require('../middleware/rateLimiter');
const {
  getOverview,
  getProducts,
  getCatalogue,
  getMovements,
  getProductHistory,
  addStock,
  adjustStock,
  returnStock,
} = require('../controllers/inventoryController');

const router = express.Router();

// All inventory routes require a valid JWT.
router.use(protect);
// Resolve + verify the selected business (scopes every query to that business)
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
const writeLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 60 });

// Reads
router.get('/overview', readLimiter, getOverview);
router.get('/products', readLimiter, getProducts);
router.get('/catalogue', readLimiter, getCatalogue);
router.get('/movements', readLimiter, getMovements);
router.get('/products/:id/history', readLimiter, getProductHistory);

// Writes
router.post('/stock', writeLimiter, addStock);     // add new stock / purchase
router.post('/adjust', writeLimiter, adjustStock); // stock adjustment
router.post('/return', writeLimiter, returnStock); // stock returns

module.exports = router;
