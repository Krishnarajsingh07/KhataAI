const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Reminder = require('../models/Reminder');
const Transaction = require('../models/Transaction');
const {
  REMINDER_CHANNELS,
  REMINDER_STATUSES,
  REMINDER_TYPES,
} = require('../models/Reminder');
const {
  REMINDER_TEMPLATES,
  createReminderCompletedNotification,
  getContactAvailability,
  prepareChannelDelivery,
  renderReminderMessage,
} = require('../services/notificationService');
const {
  ACTIVE_STATUSES,
  enrichReminder,
  getCustomerBalanceMap,
  getISTDateKey,
  getISTNowParts,
  getISTStartOfDay,
  getReminderDashboardSummary,
  getSingleCustomerBalance,
  syncOwnerReminders,
} = require('../services/reminderService');

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected. Please try again later.' });
    return false;
  }
  return true;
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const assertCustomerOwner = async (customerId, userId, res) => {
  if (!mongoose.Types.ObjectId.isValid(customerId)) {
    res.status(400).json({ success: false, message: 'Invalid customer ID.' });
    return null;
  }
  const customer = await Customer.findById(customerId);
  if (!customer) {
    res.status(404).json({ success: false, message: 'Customer not found.' });
    return null;
  }
  if (customer.owner.toString() !== userId.toString()) {
    res.status(403).json({ success: false, message: 'Access denied.' });
    return null;
  }
  return customer;
};

const assertReminderOwner = async (reminderId, userId, res) => {
  if (!mongoose.Types.ObjectId.isValid(reminderId)) {
    res.status(400).json({ success: false, message: 'Invalid reminder ID.' });
    return null;
  }
  const reminder = await Reminder.findById(reminderId);
  if (!reminder) {
    res.status(404).json({ success: false, message: 'Reminder not found.' });
    return null;
  }
  if (reminder.owner.toString() !== userId.toString()) {
    res.status(403).json({ success: false, message: 'Access denied.' });
    return null;
  }
  return reminder;
};

const parseReminderDateTime = (body) => {
  if (body.scheduledAt) {
    const dt = new Date(body.scheduledAt);
    if (Number.isNaN(dt.getTime())) return { error: 'Invalid reminder scheduled date/time.' };
    return { scheduledAt: dt };
  }
  if (body.reminderDate) {
    const timePart = body.reminderTime && /^\d{2}:\d{2}$/.test(body.reminderTime)
      ? body.reminderTime
      : '09:00';
    // Interpret UI date + time in IST (+05:30)
    const dt = new Date(`${body.reminderDate}T${timePart}:00+05:30`);
    if (Number.isNaN(dt.getTime())) return { error: 'Invalid reminder date or time.' };
    return { scheduledAt: dt };
  }
  return { error: 'Reminder date and time are required.' };
};

const parseAmount = (raw) => {
  if (
    raw === undefined ||
    raw === null ||
    raw === '' ||
    typeof raw === 'boolean' ||
    typeof raw === 'object'
  ) {
    return null;
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return round2(num);
};

const validateChannelForCustomer = (channel, customer) => {
  const contact = getContactAvailability(customer);
  if ((channel === 'whatsapp' || channel === 'sms') && !contact.hasPhone) {
    return `Valid 10-digit phone number is required for ${channel.toUpperCase()} reminders.`;
  }
  if (channel === 'email' && !contact.hasEmail) {
    return 'Valid email address is required for Email reminders.';
  }
  return null;
};

// ─── GET /api/reminders/templates ──────────────────────────────────────────
const getTemplates = (req, res) => {
  return res.status(200).json({
    success: true,
    templates: [
      { id: 'english', label: 'English (Polite)', body: REMINDER_TEMPLATES.english },
      { id: 'hindi', label: 'Hindi (नमस्ते)', body: REMINDER_TEMPLATES.hindi },
    ],
  });
};

// ─── GET /api/reminders/dashboard-summary ──────────────────────────────────
const getDashboardSummary = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const createGreeting = req.query.syncGreeting === 'true';
    const data = await getReminderDashboardSummary(req.user._id, {
      createGreetingNotification: createGreeting,
    });
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    console.error('getDashboardSummary error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── POST /api/reminders ───────────────────────────────────────────────────
const createReminder = async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const rawCustomerId = body.customerId !== undefined ? body.customerId : body.customer;
    if (typeof rawCustomerId !== 'string' || !rawCustomerId.trim()) {
      return res.status(400).json({ success: false, message: 'Customer is required.' });
    }

    const amount = parseAmount(body.amount);
    if (amount === null) {
      return res.status(400).json({ success: false, message: 'Reminder amount must be greater than 0.' });
    }

    if (!body.dueDate) {
      return res.status(400).json({ success: false, message: 'Payment due date is required.' });
    }
    const dueDate = new Date(body.dueDate);
    if (Number.isNaN(dueDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid payment due date.' });
    }

    const { scheduledAt, error: schedError } = parseReminderDateTime(body);
    if (schedError) {
      return res.status(400).json({ success: false, message: schedError });
    }

    const reminderType = body.reminderType || 'payment_reminder';
    if (!REMINDER_TYPES.includes(reminderType)) {
      return res.status(400).json({ success: false, message: 'Invalid reminder type.' });
    }

    const channel = body.channel || 'in_app';
    if (!REMINDER_CHANNELS.includes(channel)) {
      return res.status(400).json({ success: false, message: 'Invalid reminder channel.' });
    }

    if (body.message !== undefined && typeof body.message !== 'string') {
      return res.status(400).json({ success: false, message: 'Invalid reminder message.' });
    }
    if (body.message && body.message.trim().length > 1000) {
      return res.status(400).json({ success: false, message: 'Message cannot exceed 1000 characters.' });
    }

    if (!checkDB(res)) return;

    const customer = await assertCustomerOwner(rawCustomerId.trim(), req.user._id, res);
    if (!customer) return;

    const channelErr = validateChannelForCustomer(channel, customer);
    if (channelErr) {
      return res.status(400).json({ success: false, message: channelErr });
    }

    // Verify customer has positive outstanding balance and amount <= outstandingBalance
    const balanceInfo = await getSingleCustomerBalance(req.user._id, customer._id);
    if (balanceInfo.outstandingBalance <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot create a payment reminder because this customer has no outstanding balance.',
      });
    }
    if (amount > balanceInfo.outstandingBalance) {
      return res.status(400).json({
        success: false,
        message: `Reminder amount (₹${amount}) cannot exceed the customer's current outstanding balance (₹${balanceInfo.outstandingBalance}).`,
      });
    }

    let transactionId = null;
    if (body.transactionId) {
      if (!mongoose.Types.ObjectId.isValid(body.transactionId)) {
        return res.status(400).json({ success: false, message: 'Invalid transaction ID.' });
      }
      const tx = await Transaction.findById(body.transactionId);
      if (!tx) {
        return res.status(404).json({ success: false, message: 'Transaction not found.' });
      }
      if (tx.owner.toString() !== req.user._id.toString()) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
      if (tx.customer.toString() !== customer._id.toString()) {
        return res.status(400).json({
          success: false,
          message: 'Transaction does not belong to the selected customer.',
        });
      }
      transactionId = tx._id;
    }

    // Prevent duplicate active reminder for same owner, customer, type, channel, and IST day
    const dayStartIST = getISTStartOfDay(scheduledAt);
    const dayEndIST = new Date(dayStartIST.getTime() + 24 * 60 * 60 * 1000 - 1);
    const duplicate = await Reminder.findOne({
      owner: req.user._id,
      customer: customer._id,
      reminderType,
      channel,
      status: { $in: ACTIVE_STATUSES },
      scheduledAt: { $gte: dayStartIST, $lte: dayEndIST },
    });
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `An active ${reminderType.replace('_', ' ')} via ${channel} is already scheduled for ${customer.name} on ${getISTDateKey(
          scheduledAt
        )}.`,
      });
    }

    const messageText =
      body.message && body.message.trim()
        ? body.message.trim()
        : renderReminderMessage(REMINDER_TEMPLATES.english, {
            customerName: customer.name,
            amount,
          });

    const created = await Reminder.create({
      owner: req.user._id,
      customer: customer._id,
      transaction: transactionId,
      amount,
      dueDate,
      scheduledAt,
      message: messageText,
      reminderType,
      status: scheduledAt > new Date() ? 'scheduled' : 'pending',
      channel,
      deliveryStatus: 'not_sent',
    });

    await created.populate('customer', 'name phone email');
    const ist = getISTNowParts();
    const balMap = new Map([[customer._id.toString(), balanceInfo]]);

    return res.status(201).json({
      success: true,
      message: 'Reminder scheduled successfully.',
      reminder: enrichReminder(created, balMap, ist),
    });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const message = Object.values(err.errors).map((e) => e.message).join('. ');
      return res.status(400).json({ success: false, message });
    }
    console.error('createReminder error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/reminders ────────────────────────────────────────────────────
const getReminders = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const { ist } = await syncOwnerReminders(req.user._id);

    const {
      section = 'all',
      search = '',
      customerId = '',
      status = 'all',
      reminderType = 'all',
      channel = 'all',
      startDate = '',
      endDate = '',
      sort = 'scheduled_asc',
    } = req.query;

    if (customerId) {
      const owned = await assertCustomerOwner(customerId, req.user._id, res);
      if (!owned) return;
    }

    if (status && status !== 'all' && !REMINDER_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status filter.' });
    }
    if (reminderType && reminderType !== 'all' && !REMINDER_TYPES.includes(reminderType)) {
      return res.status(400).json({ success: false, message: 'Invalid reminder type filter.' });
    }
    if (channel && channel !== 'all' && !REMINDER_CHANNELS.includes(channel)) {
      return res.status(400).json({ success: false, message: 'Invalid channel filter.' });
    }

    const [allDocs, balMap] = await Promise.all([
      Reminder.find({ owner: req.user._id }).populate('customer', 'name phone email'),
      getCustomerBalanceMap(req.user._id),
    ]);

    const enrichedAll = allDocs.map((r) => enrichReminder(r, balMap, ist));

    const summary = {
      total: enrichedAll.length,
      today: enrichedAll.filter((r) => r.isToday).length,
      upcoming: enrichedAll.filter((r) => r.isUpcoming).length,
      overdue: enrichedAll.filter((r) => r.isOverdue).length,
      completed: enrichedAll.filter((r) => r.status === 'completed').length,
      cancelled: enrichedAll.filter((r) => r.status === 'cancelled').length,
    };

    let filtered = enrichedAll;

    if (section === 'today') filtered = filtered.filter((r) => r.isToday);
    else if (section === 'upcoming') filtered = filtered.filter((r) => r.isUpcoming);
    else if (section === 'overdue') filtered = filtered.filter((r) => r.isOverdue);
    else if (section === 'completed') filtered = filtered.filter((r) => r.status === 'completed');
    else if (section === 'cancelled') filtered = filtered.filter((r) => r.status === 'cancelled');

    if (customerId) {
      filtered = filtered.filter(
        (r) => String(r.customer?._id || r.customer) === String(customerId)
      );
    }
    if (status && status !== 'all') {
      filtered = filtered.filter((r) => r.status === status);
    }
    if (reminderType && reminderType !== 'all') {
      filtered = filtered.filter((r) => r.reminderType === reminderType);
    }
    if (channel && channel !== 'all') {
      filtered = filtered.filter((r) => r.channel === channel);
    }

    if (startDate) {
      const s = new Date(`${startDate}T00:00:00+05:30`);
      if (!Number.isNaN(s.getTime())) {
        filtered = filtered.filter((r) => new Date(r.scheduledAt) >= s);
      }
    }
    if (endDate) {
      const e = new Date(`${endDate}T23:59:59.999+05:30`);
      if (!Number.isNaN(e.getTime())) {
        filtered = filtered.filter((r) => new Date(r.scheduledAt) <= e);
      }
    }

    if (search?.trim()) {
      const needle = search.trim().toLowerCase();
      filtered = filtered.filter((r) => {
        const name = (r.customer?.name || '').toLowerCase();
        const phone = (r.customer?.phone || '').toLowerCase();
        const msg = (r.message || '').toLowerCase();
        return name.includes(needle) || phone.includes(needle) || msg.includes(needle);
      });
    }

    filtered.sort((a, b) => {
      if (sort === 'scheduled_desc') return new Date(b.scheduledAt) - new Date(a.scheduledAt);
      if (sort === 'due_asc') return new Date(a.dueDate) - new Date(b.dueDate);
      if (sort === 'amount_high') return b.amount - a.amount;
      if (sort === 'amount_low') return a.amount - b.amount;
      if (sort === 'newest') return new Date(b.createdAt) - new Date(a.createdAt);
      return new Date(a.scheduledAt) - new Date(b.scheduledAt);
    });

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const total = filtered.length;
    const totalPages = hasPagination ? Math.max(1, Math.ceil(total / limit)) : 1;
    const items = hasPagination ? filtered.slice((page - 1) * limit, page * limit) : filtered;

    return res.status(200).json({
      success: true,
      count: items.length,
      total,
      page: hasPagination ? page : 1,
      limit: hasPagination ? limit : items.length || 10,
      totalPages,
      summary,
      reminders: items,
    });
  } catch (err) {
    console.error('getReminders error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/reminders/customer/:customerId ───────────────────────────────
const getCustomerReminders = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const customer = await assertCustomerOwner(req.params.customerId, req.user._id, res);
    if (!customer) return;

    const { ist } = await syncOwnerReminders(req.user._id);

    const [docs, balInfo] = await Promise.all([
      Reminder.find({ owner: req.user._id, customer: customer._id })
        .populate('customer', 'name phone email')
        .sort({ scheduledAt: -1, createdAt: -1 }),
      getSingleCustomerBalance(req.user._id, customer._id),
    ]);

    const balMap = new Map([[customer._id.toString(), balInfo]]);
    const enriched = docs.map((r) => enrichReminder(r, balMap, ist));

    return res.status(200).json({
      success: true,
      customer: {
        _id: customer._id,
        name: customer.name,
        phone: customer.phone || '',
        email: customer.email || '',
        outstandingBalance: balInfo.outstandingBalance,
      },
      upcoming: enriched.filter((r) => r.isUpcoming || r.isToday),
      overdue: enriched.filter((r) => r.isOverdue),
      completed: enriched.filter((r) => r.status === 'completed'),
      cancelled: enriched.filter((r) => r.status === 'cancelled'),
      latestReminder: enriched[0] || null,
      reminders: enriched,
    });
  } catch (err) {
    console.error('getCustomerReminders error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/reminders/:id ────────────────────────────────────────────────
const getReminderById = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const reminder = await assertReminderOwner(req.params.id, req.user._id, res);
    if (!reminder) return;

    await reminder.populate('customer', 'name phone email');
    const ist = getISTNowParts();
    const balInfo = await getSingleCustomerBalance(req.user._id, reminder.customer._id);
    const balMap = new Map([[reminder.customer._id.toString(), balInfo]]);

    return res.status(200).json({
      success: true,
      reminder: enrichReminder(reminder, balMap, ist),
    });
  } catch (err) {
    console.error('getReminderById error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── PUT /api/reminders/:id ────────────────────────────────────────────────
const updateReminder = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const reminder = await assertReminderOwner(req.params.id, req.user._id, res);
    if (!reminder) return;

    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const customer = await Customer.findById(reminder.customer);
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found.' });
    }

    const balInfo = await getSingleCustomerBalance(req.user._id, customer._id);

    if (body.amount !== undefined) {
      const amount = parseAmount(body.amount);
      if (amount === null) {
        return res.status(400).json({ success: false, message: 'Reminder amount must be greater than 0.' });
      }
      if (ACTIVE_STATUSES.includes(reminder.status)) {
        if (balInfo.outstandingBalance <= 0) {
          return res.status(400).json({
            success: false,
            message: 'Customer has no outstanding balance.',
          });
        }
        if (amount > balInfo.outstandingBalance) {
          return res.status(400).json({
            success: false,
            message: `Reminder amount cannot exceed outstanding balance (₹${balInfo.outstandingBalance}).`,
          });
        }
      }
      reminder.amount = amount;
    }

    if (body.dueDate !== undefined) {
      const dueDate = new Date(body.dueDate);
      if (Number.isNaN(dueDate.getTime())) {
        return res.status(400).json({ success: false, message: 'Invalid payment due date.' });
      }
      reminder.dueDate = dueDate;
    }

    if (body.scheduledAt !== undefined || body.reminderDate !== undefined) {
      const { scheduledAt, error: schedError } = parseReminderDateTime(body);
      if (schedError) {
        return res.status(400).json({ success: false, message: schedError });
      }
      reminder.scheduledAt = scheduledAt;
      if (ACTIVE_STATUSES.includes(reminder.status)) {
        reminder.status = scheduledAt > new Date() ? 'scheduled' : 'pending';
      }
    }

    if (body.reminderType !== undefined) {
      if (!REMINDER_TYPES.includes(body.reminderType)) {
        return res.status(400).json({ success: false, message: 'Invalid reminder type.' });
      }
      reminder.reminderType = body.reminderType;
    }

    if (body.channel !== undefined) {
      if (!REMINDER_CHANNELS.includes(body.channel)) {
        return res.status(400).json({ success: false, message: 'Invalid reminder channel.' });
      }
      const channelErr = validateChannelForCustomer(body.channel, customer);
      if (channelErr) {
        return res.status(400).json({ success: false, message: channelErr });
      }
      reminder.channel = body.channel;
    }

    if (body.message !== undefined) {
      if (typeof body.message !== 'string') {
        return res.status(400).json({ success: false, message: 'Invalid message.' });
      }
      if (body.message.trim().length > 1000) {
        return res.status(400).json({ success: false, message: 'Message cannot exceed 1000 characters.' });
      }
      reminder.message = body.message.trim();
    }

    if (ACTIVE_STATUSES.includes(reminder.status)) {
      const dayStartIST = getISTStartOfDay(reminder.scheduledAt);
      const dayEndIST = new Date(dayStartIST.getTime() + 24 * 60 * 60 * 1000 - 1);
      const duplicate = await Reminder.findOne({
        _id: { $ne: reminder._id },
        owner: req.user._id,
        customer: customer._id,
        reminderType: reminder.reminderType,
        channel: reminder.channel,
        status: { $in: ACTIVE_STATUSES },
        scheduledAt: { $gte: dayStartIST, $lte: dayEndIST },
      });
      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: 'Another active reminder is already scheduled for this customer on that date.',
        });
      }
    }

    await reminder.save();
    await reminder.populate('customer', 'name phone email');

    const ist = getISTNowParts();
    const balMap = new Map([[customer._id.toString(), balInfo]]);

    return res.status(200).json({
      success: true,
      message: 'Reminder updated successfully.',
      reminder: enrichReminder(reminder, balMap, ist),
    });
  } catch (err) {
    console.error('updateReminder error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── PATCH /api/reminders/:id/complete ─────────────────────────────────────
const completeReminder = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const reminder = await assertReminderOwner(req.params.id, req.user._id, res);
    if (!reminder) return;

    if (reminder.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Cancelled reminders cannot be completed.' });
    }

    reminder.status = 'completed';
    reminder.completedAt = new Date();
    await reminder.save();
    await reminder.populate('customer', 'name phone email');

    await createReminderCompletedNotification({
      owner: req.user._id,
      customer: reminder.customer,
      reminder,
    });

    const ist = getISTNowParts();
    const balInfo = await getSingleCustomerBalance(req.user._id, reminder.customer._id);
    const balMap = new Map([[reminder.customer._id.toString(), balInfo]]);

    return res.status(200).json({
      success: true,
      message: 'Reminder marked as completed. Customer balance was not changed.',
      reminder: enrichReminder(reminder, balMap, ist),
    });
  } catch (err) {
    console.error('completeReminder error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── PATCH /api/reminders/:id/cancel ───────────────────────────────────────
const cancelReminder = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const reminder = await assertReminderOwner(req.params.id, req.user._id, res);
    if (!reminder) return;

    if (reminder.status === 'completed') {
      return res.status(400).json({ success: false, message: 'Completed reminders cannot be cancelled.' });
    }

    reminder.status = 'cancelled';
    reminder.cancelledAt = new Date();
    await reminder.save();
    await reminder.populate('customer', 'name phone email');

    const ist = getISTNowParts();
    const balInfo = await getSingleCustomerBalance(req.user._id, reminder.customer._id);
    const balMap = new Map([[reminder.customer._id.toString(), balInfo]]);

    return res.status(200).json({
      success: true,
      message: 'Reminder cancelled.',
      reminder: enrichReminder(reminder, balMap, ist),
    });
  } catch (err) {
    console.error('cancelReminder error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── POST /api/reminders/:id/prepare-send ──────────────────────────────────
const prepareSendReminder = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const reminder = await assertReminderOwner(req.params.id, req.user._id, res);
    if (!reminder) return;

    await reminder.populate('customer', 'name phone email');
    const customMsg = typeof req.body?.message === 'string' ? req.body.message.trim() : reminder.message;
    const channel = req.body?.channel || reminder.channel;
    if (!REMINDER_CHANNELS.includes(channel)) {
      return res.status(400).json({ success: false, message: 'Invalid channel.' });
    }

    const prep = prepareChannelDelivery({
      channel,
      customer: reminder.customer,
      message: customMsg,
      amount: reminder.amount,
    });

    if (prep.ready && prep.deliveryStatus === 'prepared') {
      reminder.deliveryStatus = 'prepared';
      if (customMsg) reminder.message = customMsg;
      await reminder.save();
    }

    return res.status(200).json({
      success: true,
      delivery: prep,
      reminderStatus: reminder.status,
      deliveryStatus: reminder.deliveryStatus,
    });
  } catch (err) {
    console.error('prepareSendReminder error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── DELETE /api/reminders/:id ─────────────────────────────────────────────
const deleteReminder = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const reminder = await assertReminderOwner(req.params.id, req.user._id, res);
    if (!reminder) return;

    await reminder.deleteOne();

    return res.status(200).json({
      success: true,
      message: 'Reminder deleted successfully.',
    });
  } catch (err) {
    console.error('deleteReminder error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

module.exports = {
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
};
