const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const protect = require('../middleware/protect');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { attachBusinessScope } = require('../middleware/businessScope');
const {
  chat,
  listConversations,
  getConversation,
  deleteConversation,
  clearConversation,
  getInsights,
  getMeta,
} = require('../controllers/assistantController');

// Chat is the costly path (NLU + financial aggregation) so it gets a tighter
// budget than the read-only history endpoints.
const chatLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Too many assistant messages. Please wait a moment and try again.',
});

// All assistant routes require a valid JWT.
router.use(protect);

// Resolve + ownership-check the business scope so chat answers never blend
// figures across businesses (Phase 5 gap). Unscoped requests stay legacy.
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
router.get('/insights', getInsights);

router.post('/chat', chatLimiter, chat);

router.get('/conversations', listConversations);
router.get('/conversations/:id', getConversation);
router.delete('/conversations/:id', deleteConversation);
router.post('/conversations/:id/clear', clearConversation);

module.exports = router;
