const mongoose = require('mongoose');
const PaymentPromise = require('../models/PaymentPromise');
const CallLog = require('../models/CallLog');
const Customer = require('../models/Customer');
const { getPromiseOverview } = require('../services/reminderSchedulerService');

/**
 * Serializes a payment promise (optionally populated) consistently across
 * endpoints, including the Phase 5 shopkeeper follow-up notes.
 */
const serializePromise = (promise) => ({
  _id: promise._id,
  customerId: promise.customerId?._id || promise.customerId,
  customerName: promise.customerId?.name || '',
  customerPhone: promise.customerId?.phone || '',
  outstandingAtCallTime: promise.outstandingAtCallTime,
  promisedAmount: promise.promisedAmount,
  promisedDate: promise.promisedDate,
  followUpDate: promise.followUpDate,
  status: promise.status,
  customerResponse: promise.customerResponse,
  followUpNotes: promise.followUpNotes || [],
  promiseCreationDate: promise.promiseCreationDate,
});

/**
 * GET /api/payment-promises
 * Get payment promises for a user
 */
const index = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { page = 1, limit = 20, status, customerId } = req.query;

    const filter = { userId };

    if (status) {
      filter.status = status;
    }

    if (customerId) {
      filter.customerId = customerId;
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

    const [items, total] = await Promise.all([
      PaymentPromise.find(filter)
        .populate('customerId', 'name phone')
        .sort({ promiseCreationDate: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      PaymentPromise.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      promises: items.map(serializePromise),
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum),
      total,
    });
  } catch (err) {
    console.error('Get payment promises error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * POST /api/payment-promises
 * Create a new payment promise
 */
const create = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { customerId, outstandingAmount, promisedAmount, promisedDate, customerResponse } = req.body;

    if (!customerId || !promisedAmount || !promisedDate) {
      return res.status(400).json({ success: false, message: 'Customer ID, promised amount, and promised date are required.' });
    }

    // Verify customer ownership
    const customer = await Customer.findById(customerId);
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found.' });
    }
    if (customer.owner.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied. This customer does not belong to you.' });
    }

    // Create payment promise
    const paymentPromise = new PaymentPromise({
      userId,
      customerId,
      outstandingAtCallTime: outstandingAmount || 0,
      promisedAmount,
      promisedDate: new Date(promisedDate),
      customerResponse,
      status: 'pending',
    });

    await paymentPromise.save();

    // Populate customer info
    await paymentPromise.populate('customerId', 'name phone');

    return res.status(201).json({
      success: true,
      message: 'Payment promise created successfully.',
      promise: serializePromise(paymentPromise),
    });
  } catch (err) {
    console.error('Create payment promise error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * GET /api/payment-promises/:id
 * Get payment promise details
 */
const show = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { id } = req.params;

    const promise = await PaymentPromise.findOne({
      _id: id,
      userId,
    })
      .populate('customerId', 'name phone')
      .lean();

    if (!promise) {
      return res.status(404).json({ success: false, message: 'Payment promise not found.' });
    }

    return res.status(200).json({
      success: true,
      promise: serializePromise(promise),
    });
  } catch (err) {
    console.error('Get payment promise details error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * PATCH /api/payment-promises/:id
 * Update payment promise status
 */
const update = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { id } = req.params;
    const { status, promisedAmount, followUpDate } = req.body;

    const promise = await PaymentPromise.findOne({
      _id: id,
      userId,
    });

    if (!promise) {
      return res.status(404).json({ success: false, message: 'Payment promise not found.' });
    }

    // Update allowed fields
    if (status) {
      promise.status = status;
    }
    if (promisedAmount !== undefined) {
      promise.promisedAmount = promisedAmount;
    }
    if (followUpDate) {
      promise.followUpDate = new Date(followUpDate);
    }

    await promise.save();

    // Populate customer info
    await promise.populate('customerId', 'name phone');

    return res.status(200).json({
      success: true,
      message: 'Payment promise updated successfully.',
      promise: serializePromise(promise),
    });
  } catch (err) {
    console.error('Update payment promise error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * GET /api/payment-promises/summary
 * Pending / fulfilled / missed / upcoming promise overview for the dashboard.
 */
const summary = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const overview = await getPromiseOverview(userId);

    return res.status(200).json({
      success: true,
      counts: overview.counts,
      pending: overview.pending,
      fulfilled: overview.fulfilled,
      missed: overview.missed,
      upcoming: overview.upcoming,
    });
  } catch (err) {
    console.error('Get payment promise summary error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * POST /api/payment-promises/:id/notes
 * Append a shopkeeper follow-up note to a promise.
 */
const addNote = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { note } = req.body || {};
    if (typeof note !== 'string' || !note.trim()) {
      return res.status(400).json({ success: false, message: 'A follow-up note is required.' });
    }
    if (note.trim().length > 1000) {
      return res.status(400).json({ success: false, message: 'Note cannot exceed 1000 characters.' });
    }

    const promise = await PaymentPromise.findOne({ _id: req.params.id, userId });
    if (!promise) {
      return res.status(404).json({ success: false, message: 'Payment promise not found.' });
    }

    promise.followUpNotes.push({ note: note.trim() });
    await promise.save();
    await promise.populate('customerId', 'name phone');

    return res.status(201).json({
      success: true,
      message: 'Follow-up note added.',
      promise: serializePromise(promise),
    });
  } catch (err) {
    console.error('Add payment promise note error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * DELETE /api/payment-promises/:id
 * Remove a payment promise (owner-scoped).
 */
const destroy = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const promise = await PaymentPromise.findOne({ _id: req.params.id, userId });
    if (!promise) {
      return res.status(404).json({ success: false, message: 'Payment promise not found.' });
    }

    await promise.deleteOne();

    return res.status(200).json({ success: true, message: 'Payment promise deleted successfully.' });
  } catch (err) {
    console.error('Delete payment promise error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

module.exports = { index, create, show, update, summary, addNote, destroy };