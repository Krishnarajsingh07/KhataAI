const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const { syncOwnerReminders } = require('../services/reminderService');

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected. Please try again later.' });
    return false;
  }
  return true;
};

const notificationPayload = (n) => ({
  _id: n._id,
  owner: n.owner,
  customer: n.customer && typeof n.customer === 'object' && n.customer._id
    ? { _id: n.customer._id, name: n.customer.name, phone: n.customer.phone || '' }
    : n.customer,
  reminder: n.reminder,
  transaction: n.transaction,
  type: n.type,
  title: n.title,
  description: n.description,
  isRead: n.isRead,
  readAt: n.readAt,
  createdAt: n.createdAt,
});

// ─── GET /api/notifications ────────────────────────────────────────────────
const getNotifications = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    // Sync active reminders so overdue / today / upcoming alerts stay current without duplicates
    await syncOwnerReminders(req.user._id);

    const { unreadOnly, type = 'all' } = req.query;
    const filter = { owner: req.user._id };

    if (unreadOnly === 'true') {
      filter.isRead = false;
    }
    if (type && type !== 'all') {
      filter.type = type;
    }

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

    const listQuery = Notification.find(filter)
      .populate('customer', 'name phone')
      .sort({ createdAt: -1 });

    if (hasPagination) {
      listQuery.skip((page - 1) * limit).limit(limit);
    } else {
      listQuery.limit(30);
    }

    const [items, total, unreadCount] = await Promise.all([
      listQuery,
      Notification.countDocuments(filter),
      Notification.countDocuments({ owner: req.user._id, isRead: false }),
    ]);

    return res.status(200).json({
      success: true,
      count: items.length,
      total,
      unreadCount,
      page: hasPagination ? page : 1,
      limit: hasPagination ? limit : 30,
      totalPages: hasPagination ? Math.max(1, Math.ceil(total / limit)) : 1,
      notifications: items.map(notificationPayload),
    });
  } catch (err) {
    console.error('getNotifications error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── PATCH /api/notifications/read-all ─────────────────────────────────────
const markAllAsRead = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const result = await Notification.updateMany(
      { owner: req.user._id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );

    return res.status(200).json({
      success: true,
      message: 'All notifications marked as read.',
      modifiedCount: result.modifiedCount || 0,
    });
  } catch (err) {
    console.error('markAllAsRead error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── PATCH /api/notifications/:id/read ─────────────────────────────────────
const markAsRead = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid notification ID.' });
    }

    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }
    if (notification.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (!notification.isRead) {
      notification.isRead = true;
      notification.readAt = new Date();
      await notification.save();
    }

    await notification.populate('customer', 'name phone');

    return res.status(200).json({
      success: true,
      notification: notificationPayload(notification),
    });
  } catch (err) {
    console.error('markAsRead error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

module.exports = {
  getNotifications,
  markAllAsRead,
  markAsRead,
};
