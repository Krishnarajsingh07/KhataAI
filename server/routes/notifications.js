const express = require('express');
const router = express.Router();
const protect = require('../middleware/protect');
const { createRateLimiter } = require('../middleware/rateLimiter');
const {
  getNotifications,
  markAllAsRead,
  markAsRead,
} = require('../controllers/notificationController');

const notifWriteLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 90 });

router.use(protect);

router.get('/', getNotifications);
router.patch('/read-all', notifWriteLimiter, markAllAsRead);
router.patch('/:id/read', notifWriteLimiter, markAsRead);

module.exports = router;
