const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const protect = require('../middleware/protect');
const {
  getSettings,
  updateProfile,
  changePassword,
  updateBusiness,
  updatePreferences,
  updateWhatsApp,
  deleteAccount,
  exportData,
} = require('../controllers/settingsController');

// All settings routes require a valid JWT.
router.use(protect);

// Belt-and-braces DB guard.
router.use((req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: 'Database not connected. Please try again later.',
    });
  }
  return next();
});

// GET /api/settings/me — read all settings
router.get('/me', getSettings);

// PUT /api/settings/profile — update name, email, phone, profile photo
router.put('/profile', updateProfile);

// PUT /api/settings/password — change password
router.put('/password', changePassword);

// PUT /api/settings/business — update business info
router.put('/business', updateBusiness);

// PUT /api/settings/preferences — update language, theme, notifications
router.put('/preferences', updatePreferences);

// PUT /api/settings/whatsapp — update WhatsApp config
router.put('/whatsapp', updateWhatsApp);

// DELETE /api/settings/account — delete account (requires password)
router.delete('/account', deleteAccount);

// GET /api/settings/export — export data as CSV
router.get('/export', exportData);

module.exports = router;