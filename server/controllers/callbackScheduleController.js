const mongoose = require('mongoose');
const CallbackSchedule = require('../models/CallbackSchedule');
const CallLog = require('../models/CallLog');
const Customer = require('../models/Customer');
const PaymentPromise = require('../models/PaymentPromise');

/**
 * GET /api/callbacks
 * Get callback schedules for a user with filtering
 */
const index = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { page = 1, limit = 20, status, customerId, reason, dateFrom, dateTo } = req.query;

    const filter = { userId };

    if (status) {
      filter.status = status;
    }

    if (customerId) {
      filter.customerId = customerId;
    }

    if (reason) {
      filter.reason = reason;
    }

    if (dateFrom || dateTo) {
      filter.scheduledDate = {};
      if (dateFrom) filter.scheduledDate.$gte = new Date(dateFrom);
      if (dateTo) filter.scheduledDate.$lte = new Date(dateTo);
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

    const [items, total] = await Promise.all([
      CallbackSchedule.find(filter)
        .populate('customerId', 'name phone')
        .populate('paymentPromiseId', 'promisedAmount promisedDate')
        .sort({ scheduledDate: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      CallbackSchedule.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      callbacks: items.map((callback) => ({
        _id: callback._id,
        customerName: callback.customerId.name,
        customerPhone: callback.customerId.phone,
        callId: callback.callId,
        paymentPromiseId: callback.paymentPromiseId,
        scheduledDate: callback.scheduledDate,
        scheduledTime: callback.scheduledTime,
        reason: callback.reason,
        status: callback.status,
        notes: callback.notes,
        createdAt: callback.createdAt,
      })),
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum),
      total,
    });
  } catch (err) {
    console.error('Get callbacks error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * POST /api/callbacks
 * Create a new callback schedule
 */
const create = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { customerId, scheduledDate, scheduledTime, reason, paymentPromiseId, notes } = req.body;

    if (!customerId || !scheduledDate || !scheduledTime) {
      return res.status(400).json({ success: false, message: 'Customer ID, scheduled date, and scheduled time are required.' });
    }

    // Verify customer ownership
    const customer = await Customer.findById(customerId);
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found.' });
    }
    if (customer.owner.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied. This customer does not belong to you.' });
    }

    // Check for existing callback
    const existing = await CallbackSchedule.findOne({
      userId,
      customerId,
      status: 'scheduled',
    });

    if (existing) {
      return res.status(409).json({ success: false, message: 'A callback is already scheduled for this customer.' });
    }

    // Create callback schedule
    const callback = new CallbackSchedule({
      userId,
      customerId,
      scheduledDate: new Date(scheduledDate),
      scheduledTime,
      reason: reason || 'manual',
      status: 'scheduled',
      notes,
    });

    if (paymentPromiseId) {
      callback.paymentPromiseId = paymentPromiseId;
    }

    await callback.save();

    // Populate customer info
    await callback.populate('customerId', 'name phone');
    if (paymentPromiseId) {
      await callback.populate('paymentPromiseId', 'promisedAmount promisedDate');
    }

    return res.status(201).json({
      success: true,
      message: 'Callback scheduled successfully.',
      callback: {
        _id: callback._id,
        customerName: callback.customerId.name,
        customerPhone: callback.customerId.phone,
        scheduledDate: callback.scheduledDate,
        scheduledTime: callback.scheduledTime,
        reason: callback.reason,
        status: callback.status,
        notes: callback.notes,
      },
    });
  } catch (err) {
    console.error('Create callback error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * PATCH /api/callbacks/:id
 * Update callback status
 */
const update = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { id } = req.params;
    const { status, notes } = req.body;

    if (!status) {
      return res.status(400).json({ success: false, message: 'Status is required.' });
    }

    const callback = await CallbackSchedule.findOne({
      _id: id,
      userId,
    });

    if (!callback) {
      return res.status(404).json({ success: false, message: 'Callback schedule not found.' });
    }

    callback.status = status;
    if (notes !== undefined) {
      callback.notes = notes;
    }

    await callback.save();

    // Populate customer info
    await callback.populate('customerId', 'name phone');

    return res.status(200).json({
      success: true,
      message: 'Callback status updated successfully.',
      callback: {
        _id: callback._id,
        customerName: callback.customerId.name,
        customerPhone: callback.customerId.phone,
        scheduledDate: callback.scheduledDate,
        scheduledTime: callback.scheduledTime,
        status: callback.status,
        notes: callback.notes,
      },
    });
  } catch (err) {
    console.error('Update callback error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * POST /api/callbacks/:id/reschedule
 * Reschedule a callback
 */
const reschedule = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { id } = req.params;
    const { scheduledDate, scheduledTime } = req.body;

    if (!scheduledDate || !scheduledTime) {
      return res.status(400).json({ success: false, message: 'Scheduled date and time are required.' });
    }

    const callback = await CallbackSchedule.findOne({
      _id: id,
      userId,
    });

    if (!callback) {
      return res.status(404).json({ success: false, message: 'Callback schedule not found.' });
    }

    callback.scheduledDate = new Date(scheduledDate);
    callback.scheduledTime = scheduledTime;

    // If status was 'due' or 'missed', reset to 'scheduled'
    if (callback.status === 'due' || callback.status === 'missed') {
      callback.status = 'scheduled';
    }

    await callback.save();

    // Populate customer info
    await callback.populate('customerId', 'name phone');

    return res.status(200).json({
      success: true,
      message: 'Callback rescheduled successfully.',
      callback: {
        _id: callback._id,
        customerName: callback.customerId.name,
        customerPhone: callback.customerId.phone,
        scheduledDate: callback.scheduledDate,
        scheduledTime: callback.scheduledTime,
        status: callback.status,
      },
    });
  } catch (err) {
    console.error('Reschedule callback error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * DELETE /api/callbacks/:id
 * Cancel a callback schedule
 */
const cancel = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { id } = req.params;

    const callback = await CallbackSchedule.findOneAndDelete({
      _id: id,
      userId,
    });

    if (!callback) {
      return res.status(404).json({ success: false, message: 'Callback schedule not found.' });
    }

    return res.status(200).json({
      success: true,
      message: 'Callback cancelled successfully.',
      callback: {
        _id: callback._id,
        customerName: callback.customerId.name,
        customerPhone: callback.customerId.phone,
        scheduledDate: callback.scheduledDate,
        scheduledTime: callback.scheduledTime,
        status: callback.status,
      },
    });
  } catch (err) {
    console.error('Cancel callback error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * GET /api/callbacks/:id
 * Get callback details
 */
const getDetails = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { id } = req.params;

    const callback = await CallbackSchedule.findOne({
      _id: id,
      userId,
    })
      .populate('customerId', 'name phone')
      .populate('paymentPromiseId', 'promisedAmount promisedDate')
      .lean();

    if (!callback) {
      return res.status(404).json({ success: false, message: 'Callback schedule not found.' });
    }

    return res.status(200).json({
      success: true,
      callback: {
        _id: callback._id,
        customerName: callback.customerId.name,
        customerPhone: callback.customerId.phone,
        callId: callback.callId,
        paymentPromiseId: callback.paymentPromiseId,
        scheduledDate: callback.scheduledDate,
        scheduledTime: callback.scheduledTime,
        reason: callback.reason,
        status: callback.status,
        notes: callback.notes,
        createdAt: callback.createdAt,
      },
    });
  } catch (err) {
    console.error('Get callback details error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

module.exports = { index, create, update, reschedule, cancel, getDetails };
