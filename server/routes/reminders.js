const express = require('express');
const router = express.Router();
const protect = require('../middleware/protect');
const { attachBusinessScope } = require('../middleware/businessScope');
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
  getSchedule,
  updateSchedule,
  runAutomation,
  getDeliveryStatistics,
  generateReminderDraft,
  sendReminder,
} = require('../controllers/reminderController');

const reminderWriteLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 60 });
const reminderSendLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 30 });

router.use(protect);
router.use(attachBusinessScope);

router.get('/templates', getTemplates);
router.get('/dashboard-summary', getDashboardSummary);
router.get('/delivery-stats', getDeliveryStatistics);
router.get('/schedule', getSchedule);
router.put('/schedule', reminderWriteLimiter, updateSchedule);
router.post('/run-automation', reminderWriteLimiter, runAutomation);
router.post('/generate-message', reminderWriteLimiter, generateReminderDraft);
router.get('/customer/:customerId', getCustomerReminders);

router.route('/')
  .get(getReminders)
  .post(reminderWriteLimiter, createReminder);

router.patch('/:id/complete', reminderWriteLimiter, completeReminder);
router.patch('/:id/cancel', reminderWriteLimiter, cancelReminder);
router.post('/:id/prepare-send', reminderWriteLimiter, prepareSendReminder);
router.post('/:id/send', reminderSendLimiter, sendReminder);

router.route('/:id')
  .get(getReminderById)
  .put(reminderWriteLimiter, updateReminder)
  .delete(reminderWriteLimiter, deleteReminder);

module.exports = router;
