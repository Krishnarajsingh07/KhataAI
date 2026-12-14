const mongoose = require('mongoose');
const CallLog = require('../models/CallLog');
const PaymentPromise = require('../models/PaymentPromise');
const CallbackSchedule = require('../models/CallbackSchedule');
const Customer = require('../models/Customer');

/**
 * POST /api/calls/initiate
 * Initiate a call to a customer
 */
const initiate = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { customerId, phoneNumber, callPurpose, language } = req.body;

    if (!customerId || !phoneNumber) {
      return res.status(400).json({ success: false, message: 'Customer ID and phone number are required.' });
    }

    // Verify customer ownership
    const customer = await Customer.findById(customerId);
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found.' });
    }
    if (customer.owner.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied. This customer does not belong to you.' });
    }

    // Create call log
    const callLog = new CallLog({
      userId,
      customerId,
      phoneNumber,
      callPurpose: callPurpose || 'outstanding_payment_reminder',
      language: language || customer.preferredMessageLanguage || 'en',
    });

    await callLog.save();

    // Populate customer info
    await callLog.populate('customerId', 'name phone');

    return res.status(201).json({
      success: true,
      message: 'Call initiated successfully.',
      callLog: {
        _id: callLog._id,
        customerName: callLog.customerId.name,
        customerPhone: callLog.customerId.phone,
        phoneNumber: callLog.phoneNumber,
        callPurpose: callLog.callPurpose,
        language: callLog.language,
        status: callLog.status,
        startTime: callLog.startTime,
      },
    });
  } catch (err) {
    console.error('Initiate call error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * GET /api/calls/history
 * Get call history for a user
 */
const history = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { page = 1, limit = 20, status, customerId, startDate, endDate } = req.query;

    const filter = { userId };

    if (customerId) {
      filter.customerId = customerId;
    }

    if (status) {
      filter.status = status;
    }

    if (startDate || endDate) {
      filter.startTime = {};
      if (startDate) filter.startTime.$gte = new Date(startDate);
      if (endDate) filter.startTime.$lte = new Date(endDate);
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

    const [items, total] = await Promise.all([
      CallLog.find(filter)
        .populate('customerId', 'name phone')
        .sort({ startTime: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      CallLog.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      calls: items.map((call) => ({
        _id: call._id,
        customerName: call.customerId.name,
        customerPhone: call.customerId.phone,
        phoneNumber: call.phoneNumber,
        callPurpose: call.callPurpose,
        language: call.language,
        status: call.status,
        startTime: call.startTime,
        endTime: call.endTime,
        duration: call.duration,
        transcript: call.transcript,
        summary: call.summary,
        customerResponse: call.customerResponse,
        promisedAmount: call.promisedAmount,
        promisedDate: call.promisedDate,
        callbackRequested: call.callbackRequested,
        callbackScheduledFor: call.callbackScheduledFor,
      })),
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum),
      total,
    });
  } catch (err) {
    console.error('Call history error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * GET /api/calls/:id
 * Get call details
 */
const getCallDetails = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { id } = req.params;

    const call = await CallLog.findOne({ _id: id, userId })
      .populate('customerId', 'name phone address email')
      .lean();

    if (!call) {
      return res.status(404).json({ success: false, message: 'Call record not found.' });
    }

    return res.status(200).json({
      success: true,
      call: {
        _id: call._id,
        customerName: call.customerId.name,
        customerPhone: call.customerId.phone,
        customerAddress: call.customerId.address,
        phoneNumber: call.phoneNumber,
        callPurpose: call.callPurpose,
        language: call.language,
        status: call.status,
        startTime: call.startTime,
        endTime: call.endTime,
        duration: call.duration,
        transcript: call.transcript,
        summary: call.summary,
        failureReason: call.failureReason,
        customerResponse: call.customerResponse,
        promisedAmount: call.promisedAmount,
        promisedDate: call.promisedDate,
        callbackRequested: call.callbackRequested,
        callbackScheduledFor: call.callbackScheduledFor,
        createdAt: call.createdAt,
      },
    });
  } catch (err) {
    console.error('Get call details error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * POST /api/calls/:id/cancel
 * Cancel a call
 */
const cancel = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const { id } = req.params;

    const call = await CallLog.findOneAndUpdate(
      { _id: id, userId },
      { status: 'cancelled' },
      { new: true, runValidators: true }
    );

    if (!call) {
      return res.status(404).json({ success: false, message: 'Call record not found.' });
    }

    return res.status(200).json({
      success: true,
      message: 'Call cancelled successfully.',
      call: {
        _id: call._id,
        status: call.status,
      },
    });
  } catch (err) {
    console.error('Cancel call error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

module.exports = { initiate, history, getCallDetails, cancel };