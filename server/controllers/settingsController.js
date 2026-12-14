/**
 * Settings & preferences controller.
 *
 * All handlers run behind JWT `protect` middleware and scope queries to
 * `req.user._id` — users can only read/update their own settings.
 */
const mongoose = require('mongoose');
const User = require('../models/User');
const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: 'Database not connected. Please try again later.',
    });
  }
  return true;
};

const handleError = (res, context, err) => {
  console.error(`${context} error:`, err.message);
  return res.status(500).json({ success: false, message: 'Internal server error.' });
};

const buildSettingsPayload = (user) => ({
  profile: {
    name: user.name,
    email: user.email,
    phone: user.phone,
    profilePhoto: user.profilePhoto || '',
  },
  preferences: {
    language: user.language || 'en',
    theme: user.theme || 'system',
  },
  notifications: {
    paymentReminders: user.notifications?.paymentReminders ?? true,
    overdueAlerts: user.notifications?.overdueAlerts ?? true,
    dailySummaries: user.notifications?.dailySummaries ?? true,
    transactionNotifications: user.notifications?.transactionNotifications ?? true,
    lowStockAlerts: user.notifications?.lowStockAlerts ?? true,
    morningGreetings: user.notifications?.morningGreetings ?? true,
    noonGreetings: user.notifications?.noonGreetings ?? true,
    eveningGreetings: user.notifications?.eveningGreetings ?? true,
  },
  business: {
    businessName: user.business?.businessName || '',
    ownerName: user.business?.ownerName || '',
    businessPhone: user.business?.businessPhone || '',
    businessEmail: user.business?.businessEmail || '',
    businessAddress: user.business?.businessAddress || '',
    gstNumber: user.business?.gstNumber || '',
    currency: user.business?.currency || 'INR',
    timezone: user.business?.timezone || 'Asia/Kolkata',
  },
  whatsapp: {
    connected: user.whatsapp?.connected ?? false,
    phoneNumberId: user.whatsapp?.phoneNumberId || '',
    businessAccountId: user.whatsapp?.businessAccountId || '',
    autoPaymentReminders: user.whatsapp?.autoPaymentReminders ?? false,
    sendReceipts: user.whatsapp?.sendReceipts ?? false,
  },
});

// ─── GET /api/settings/me ──────────────────────────────────────────────────
const getSettings = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const user = await User.findById(req.user._id).select('-password').lean();
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    return res.status(200).json({ success: true, settings: buildSettingsPayload(user) });
  } catch (err) {
    return handleError(res, 'getSettings', err);
  }
};

// ─── PUT /api/settings/profile ─────────────────────────────────────────────
const updateProfile = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const { name, email, phone, profilePhoto } = req.body;

    const updateData = {};
    if (name !== undefined) {
      if (!name || !name.trim()) {
        return res.status(400).json({ success: false, message: 'Name is required.' });
      }
      updateData.name = name.trim();
    }
    if (email !== undefined) {
      if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
        return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
      }
      const existing = await User.findOne({ email: email.toLowerCase().trim(), _id: { $ne: req.user._id } });
      if (existing) {
        return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
      }
      updateData.email = email.toLowerCase().trim();
    }
    if (phone !== undefined) {
      if (!phone || !/^[6-9]\d{9}$/.test(phone)) {
        return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit Indian mobile number.' });
      }
      const existing = await User.findOne({ phone, _id: { $ne: req.user._id } });
      if (existing) {
        return res.status(409).json({ success: false, message: 'An account with this phone number already exists.' });
      }
      updateData.phone = phone;
    }
    if (profilePhoto !== undefined) {
      updateData.profilePhoto = profilePhoto;
    }

    const user = await User.findByIdAndUpdate(req.user._id, { $set: updateData }, { new: true }).select('-password').lean();
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      settings: buildSettingsPayload(user),
    });
  } catch (err) {
    return handleError(res, 'updateProfile', err);
  }
};

// ─── PUT /api/settings/password ────────────────────────────────────────────
const changePassword = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current password and new password are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }

    user.password = newPassword;
    await user.save();

    return res.status(200).json({ success: true, message: 'Password changed successfully.' });
  } catch (err) {
    return handleError(res, 'changePassword', err);
  }
};

// ─── PUT /api/settings/business ────────────────────────────────────────────
const updateBusiness = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const {
      businessName,
      ownerName,
      businessPhone,
      businessEmail,
      businessAddress,
      gstNumber,
      currency,
      timezone,
    } = req.body;

    const updateData = {};
    if (businessName !== undefined) updateData['business.businessName'] = businessName || '';
    if (ownerName !== undefined) updateData['business.ownerName'] = ownerName || '';
    if (businessPhone !== undefined) updateData['business.businessPhone'] = businessPhone || '';
    if (businessEmail !== undefined) updateData['business.businessEmail'] = businessEmail || '';
    if (businessAddress !== undefined) updateData['business.businessAddress'] = businessAddress || '';
    if (gstNumber !== undefined) updateData['business.gstNumber'] = gstNumber || '';
    if (currency !== undefined) updateData['business.currency'] = currency || 'INR';
    if (timezone !== undefined) updateData['business.timezone'] = timezone || 'Asia/Kolkata';

    const user = await User.findByIdAndUpdate(req.user._id, { $set: updateData }, { new: true }).select('-password').lean();
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    return res.status(200).json({
      success: true,
      message: 'Business information updated successfully.',
      settings: buildSettingsPayload(user),
    });
  } catch (err) {
    return handleError(res, 'updateBusiness', err);
  }
};

// ─── PUT /api/settings/preferences ─────────────────────────────────────────
const updatePreferences = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const { language, theme, notifications } = req.body;

    const updateData = {};
    if (language !== undefined) {
      if (!['en', 'hi', 'hinglish', 'mr', 'gu'].includes(language)) {
        return res.status(400).json({ success: false, message: 'Invalid language code.' });
      }
      updateData.language = language;
    }
    if (theme !== undefined) {
      if (!['light', 'dark', 'system'].includes(theme)) {
        return res.status(400).json({ success: false, message: 'Invalid theme value.' });
      }
      updateData.theme = theme;
    }
    if (notifications !== undefined) {
      const n = notifications;
      if (n.paymentReminders !== undefined) updateData['notifications.paymentReminders'] = !!n.paymentReminders;
      if (n.overdueAlerts !== undefined) updateData['notifications.overdueAlerts'] = !!n.overdueAlerts;
      if (n.dailySummaries !== undefined) updateData['notifications.dailySummaries'] = !!n.dailySummaries;
      if (n.transactionNotifications !== undefined) updateData['notifications.transactionNotifications'] = !!n.transactionNotifications;
      if (n.lowStockAlerts !== undefined) updateData['notifications.lowStockAlerts'] = !!n.lowStockAlerts;
      if (n.morningGreetings !== undefined) updateData['notifications.morningGreetings'] = !!n.morningGreetings;
      if (n.noonGreetings !== undefined) updateData['notifications.noonGreetings'] = !!n.noonGreetings;
      if (n.eveningGreetings !== undefined) updateData['notifications.eveningGreetings'] = !!n.eveningGreetings;
    }

    const user = await User.findByIdAndUpdate(req.user._id, { $set: updateData }, { new: true }).select('-password').lean();
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    return res.status(200).json({
      success: true,
      message: 'Preferences updated successfully.',
      settings: buildSettingsPayload(user),
    });
  } catch (err) {
    return handleError(res, 'updatePreferences', err);
  }
};

// ─── PUT /api/settings/whatsapp ────────────────────────────────────────────
const updateWhatsApp = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const { phoneNumberId, businessAccountId, autoPaymentReminders, sendReceipts } = req.body;

    const updateData = {};
    if (phoneNumberId !== undefined) updateData['whatsapp.phoneNumberId'] = phoneNumberId || '';
    if (businessAccountId !== undefined) updateData['whatsapp.businessAccountId'] = businessAccountId || '';
    if (autoPaymentReminders !== undefined) updateData['whatsapp.autoPaymentReminders'] = !!autoPaymentReminders;
    if (sendReceipts !== undefined) updateData['whatsapp.sendReceipts'] = !!sendReceipts;

    const user = await User.findByIdAndUpdate(req.user._id, { $set: updateData }, { new: true }).select('-password').lean();
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    return res.status(200).json({
      success: true,
      message: 'WhatsApp settings updated successfully.',
      settings: buildSettingsPayload(user),
    });
  } catch (err) {
    return handleError(res, 'updateWhatsApp', err);
  }
};

// ─── DELETE /api/settings/account ──────────────────────────────────────────
const deleteAccount = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ success: false, message: 'Password is required to delete your account.' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Password is incorrect.' });
    }

    await User.findByIdAndDelete(req.user._id);
    await Customer.deleteMany({ owner: req.user._id });
    await Transaction.deleteMany({ owner: req.user._id });

    return res.status(200).json({ success: true, message: 'Account deleted successfully.' });
  } catch (err) {
    return handleError(res, 'deleteAccount', err);
  }
};

// ─── GET /api/settings/export ──────────────────────────────────────────────
const exportData = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const { type } = req.query;

    if (type === 'customers') {
      const customers = await Customer.find({ owner: req.user._id }).lean();
      const header = 'Customer Name,Phone,Email,Address,Outstanding Balance\n';
      const rows = customers
        .map((c) => {
          const outstanding = (c.totalCredit || 0) - (c.totalPayments || 0);
          return `"${c.name}","${c.phone || ''}","${c.email || ''}","${c.address || ''}","${outstanding}"`;
        })
        .join('\n');
      const csv = header + rows;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="khataai-customers.csv"');
      return res.status(200).send(csv);
    }

    if (type === 'transactions') {
      const start = req.query.startDate || new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
      const end = req.query.endDate || new Date().toISOString();
      const transactions = await Transaction.find({
        owner: req.user._id,
        transactionDate: { $gte: start, $lte: end },
      }).populate('customer', 'name phone').lean();
      const header = 'Date,Customer,Type,Amount,Payment Method,Description\n';
      const rows = transactions
        .map((t) => {
          const cust = typeof t.customer === 'object' ? t.customer : {};
          return `"${new Date(t.transactionDate).toLocaleDateString()}","${cust.name || ''}","${t.type}","${t.amount}","${t.paymentMethod}","${t.description || ''}"`;
        })
        .join('\n');
      const csv = header + rows;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="khataai-transactions.csv"');
      return res.status(200).send(csv);
    }

    if (type === 'financial') {
      const start = req.query.startDate || new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
      const end = req.query.endDate || new Date().toISOString();
      const transactions = await Transaction.find({
        owner: req.user._id,
        transactionDate: { $gte: start, $lte: end },
      }).lean();
      const totalCredit = transactions.filter((t) => t.type === 'credit').reduce((sum, t) => sum + t.amount, 0);
      const totalPayments = transactions.filter((t) => t.type === 'payment').reduce((sum, t) => sum + t.amount, 0);
      const csv = `Period,Total Credit,Total Payments,Net Cash Flow\n"${start} to ${end}","${totalCredit}","${totalPayments}","${totalCredit - totalPayments}"`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="khataai-financial-report.csv"');
      return res.status(200).send(csv);
    }

    return res.status(400).json({ success: false, message: 'Invalid export type. Use: customers, transactions, or financial.' });
  } catch (err) {
    return handleError(res, 'exportData', err);
  }
};

module.exports = {
  getSettings,
  updateProfile,
  changePassword,
  updateBusiness,
  updatePreferences,
  updateWhatsApp,
  deleteAccount,
  exportData,
};