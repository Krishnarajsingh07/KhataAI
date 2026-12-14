const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const protect = require('../middleware/protect');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { process, confirm, cancel, history } = require('../controllers/voiceController');

// Per-user rate limiter for voice write endpoints (process/confirm/cancel).
const voiceWriteLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Too many voice requests. Please wait a moment and try again.',
});

// All voice routes require a valid JWT.
router.use(protect);

// Belt-and-braces DB guard so a disconnected DB never throws a 500.
router.use((req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ success: false, message: 'Database not connected. Please try again later.' });
  }
  return next();
});

// Process a voice transcription (question or transaction command).
router.post('/process', voiceWriteLimiter, process);

// Confirm a pending voice transaction (atomic, idempotent).
router.post('/confirm', voiceWriteLimiter, confirm);

// Cancel a pending voice transaction.
router.post('/cancel', voiceWriteLimiter, cancel);

// List voice history for the authenticated user.
router.get('/history', history);

module.exports = router;
