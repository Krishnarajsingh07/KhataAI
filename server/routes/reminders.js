const express = require('express');
const router = express.Router();
const protect = require('../middleware/protect');
const { createRateLimiter } = require('../middleware/rateLimiter');
const {
  getTemplates,
  getDashboardSummary,
  createReminder,
  getReminders,
  getCustomerReminders,
  getReminderById,
  updateReminder,
  completeReminder,
  cancelReminder,
  prepareSendReminder,
  deleteReminder,
} = require('../controllers/reminderController');

const reminderWriteLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 60 });

router.use(protect);

router.get('/templates', getTemplates);
router.get('/dashboard-summary', getDashboardSummary);
router.get('/customer/:customerId', getCustomerReminders);

router.route('/')
  .get(getReminders)
  .post(reminderWriteLimiter, createReminder);

router.patch('/:id/complete', reminderWriteLimiter, completeReminder);
router.patch('/:id/cancel', reminderWriteLimiter, cancelReminder);
router.post('/:id/prepare-send', reminderWriteLimiter, prepareSendReminder);

router.route('/:id')
  .get(getReminderById)
  .put(reminderWriteLimiter, updateReminder)
  .delete(reminderWriteLimiter, deleteReminder);

module.exports = router;
