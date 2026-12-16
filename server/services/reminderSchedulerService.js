const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Bill = require('../models/Bill');
const Reminder = require('../models/Reminder');
const ReminderSchedule = require('../models/ReminderSchedule');
const PaymentPromise = require('../models/PaymentPromise');
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const {
  ACTIVE_STATUSES,
  getCustomerBalanceMap,
  getISTDateKey,
  getISTNowParts,
  getISTStartOfDay,
} = require('./reminderService');
const { generateReminderMessage } = require('./reminderMessagingService');

/**
 * Phase 5 — Automatic reminder scheduler.
 *
 * Reuses the existing `Reminder` collection (no duplicate reminder store).
 * `ReminderSchedule` holds per-owner *rules*; this service translates those
 * rules into deduped `Reminder` documents that the existing sync/dashboard
 * logic already understands.
 */

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Returns a Date representing `dueDate` (IST calendar day) shifted by
 * `offsetDays` and set to `timeOfDay` (HH:mm) in IST.
 */
const computeScheduledAtIST = (dueDate, offsetDays = 0, timeOfDay = '09:00') => {
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return null;

  const shifted = new Date(due.getTime() + IST_OFFSET_MS);
  const [hh, mm] = String(timeOfDay || '09:00').split(':').map((v) => Number.parseInt(v, 10));
  const hours = Number.isFinite(hh) ? hh : 9;
  const minutes = Number.isFinite(mm) ? mm : 0;
  const offset = Number.parseInt(offsetDays, 10) || 0;

  return new Date(
    Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate() + offset,
      hours,
      minutes,
      0,
      0
    ) - IST_OFFSET_MS
  );
};

/** Same calculation but anchored to "today" in IST rather than the due date. */
const computeTodayAtIST = (ist, timeOfDay = '09:00', offsetDays = 0) => {
  const [hh, mm] = String(timeOfDay || '09:00').split(':').map((v) => Number.parseInt(v, 10));
  return new Date(
    Date.UTC(
      ist.year,
      ist.month - 1,
      ist.day + (Number.parseInt(offsetDays, 10) || 0),
      Number.isFinite(hh) ? hh : 9,
      Number.isFinite(mm) ? mm : 0,
      0,
      0
    ) - IST_OFFSET_MS
  );
};

const minutesOfDay = (timeOfDay) => {
  const [hh, mm] = String(timeOfDay || '').split(':').map((v) => Number.parseInt(v, 10));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return hh * 60 + mm;
};

/** Pure helper — true when the IST clock time falls inside the quiet window. */
const isInQuietHours = (totalMinutes, quietHours) => {
  if (!quietHours || !quietHours.enabled || totalMinutes === null) return false;
  const start = minutesOfDay(quietHours.start);
  const end = minutesOfDay(quietHours.end);
  if (start === null || end === null) return false;
  if (start === end) return false;
  return start < end
    ? totalMinutes >= start && totalMinutes < end
    : totalMinutes >= start || totalMinutes < end; // overnight window
};

/**
 * Builds the list of automatic triggers for one customer for the current IST day.
 * Pure — no I/O — so it is directly unit-testable.
 *
 * @returns {Array<{ key, reminderType, channel, scheduledAt, offsetDays, label }>}
 */
const buildAutoTriggers = ({ schedule, dueDate, ist, horizonEnd }) => {
  const triggers = [];
  const push = (key, reminderType, channel, scheduledAt, offsetDays, label) => {
    if (!scheduledAt) return;
    if (scheduledAt < ist.startOfTodayIST) return; // never backfill the past
    if (scheduledAt > horizonEnd) return; // beyond planning horizon
    triggers.push({ key, reminderType, channel, scheduledAt, offsetDays, label });
  };

  if (schedule.beforeDue?.enabled) {
    push(
      'before_due',
      'payment_reminder',
      schedule.beforeDue.channel,
      computeScheduledAtIST(dueDate, schedule.beforeDue.offsetDays, schedule.beforeDue.timeOfDay),
      schedule.beforeDue.offsetDays,
      'Before due date'
    );
  }
  if (schedule.onDue?.enabled) {
    push(
      'on_due',
      'payment_reminder',
      schedule.onDue.channel,
      computeScheduledAtIST(dueDate, 0, schedule.onDue.timeOfDay),
      0,
      'On due date'
    );
  }
  if (schedule.afterDue?.enabled) {
    push(
      'after_due',
      'overdue_reminder',
      schedule.afterDue.channel,
      computeScheduledAtIST(dueDate, schedule.afterDue.offsetDays, schedule.afterDue.timeOfDay),
      schedule.afterDue.offsetDays,
      'After due date'
    );
  }
  if (schedule.dailyOverdue?.enabled) {
    push(
      'daily_overdue',
      'overdue_reminder',
      schedule.dailyOverdue.channel,
      computeTodayAtIST(ist, schedule.dailyOverdue.timeOfDay),
      0,
      'Daily overdue'
    );
  }
  if (schedule.weeklyFollowUp?.enabled) {
    push(
      'weekly_follow_up',
      'follow_up',
      schedule.weeklyFollowUp.channel,
      computeTodayAtIST(ist, schedule.weeklyFollowUp.timeOfDay),
      schedule.weeklyFollowUp.intervalDays,
      'Weekly follow-up'
    );
  }
  for (const [index, custom] of (schedule.customSchedules || []).entries()) {
    if (!custom?.enabled) continue;
    push(
      `custom_${index}`,
      'payment_reminder',
      custom.channel,
      computeScheduledAtIST(dueDate, custom.offsetDays, custom.timeOfDay),
      custom.offsetDays,
      custom.label || `Custom reminder ${index + 1}`
    );
  }

  return triggers;
};

/** Earliest unpaid bill date for a customer, else today (IST). */
const resolveCustomerDueDate = async (ownerId, customerId, ist) => {
  const bill = await Bill.findOne({
    owner: ownerId,
    customer: customerId,
    status: 'active',
    pendingAmount: { $gt: 0 },
  })
    .sort({ billDate: 1 })
    .select('billDate')
    .lean();
  return bill?.billDate || ist.startOfTodayIST;
};

const hasConflictingReminder = async ({ ownerId, customerId, reminderType, channel, scheduledAt }) => {
  const dayStart = getISTStartOfDay(scheduledAt);
  const dayEnd = new Date(dayStart.getTime() + DAY_MS - 1);
  const existing = await Reminder.findOne({
    owner: ownerId,
    customer: customerId,
    reminderType,
    channel,
    status: { $in: ACTIVE_STATUSES },
    scheduledAt: { $gte: dayStart, $lte: dayEnd },
  }).select('_id');
  return Boolean(existing);
};

const hasRecentFollowUp = async ({ ownerId, customerId, channel, since }) => {
  const existing = await Reminder.findOne({
    owner: ownerId,
    customer: customerId,
    reminderType: 'follow_up',
    channel,
    status: { $in: ACTIVE_STATUSES },
    scheduledAt: { $gte: since },
  }).select('_id');
  return Boolean(existing);
};

/**
 * Runs the automatic reminder generation for one owner.
 * Idempotent: re-running on the same day creates no duplicates.
 */
const runOwnerReminderAutomation = async (
  ownerId,
  { asOf = new Date(), horizonDays = 2, dryRun = false } = {}
) => {
  const schedule = await ReminderSchedule.findOne({ owner: ownerId });
  if (!schedule || !schedule.enabled) {
    return { enabled: false, created: 0, skipped: 0, evaluated: 0, reminders: [] };
  }

  const ist = getISTNowParts(asOf);
  const horizonEnd = new Date(ist.endOfTodayIST.getTime() + horizonDays * DAY_MS);

  const [owner, customers, balanceMap] = await Promise.all([
    User.findById(ownerId).select('name language business notifications whatsapp'),
    Customer.find({ owner: ownerId }).select(
      'name phone email preferredMessageLanguage whatsappConsent whatsappOptOut'
    ),
    getCustomerBalanceMap(ownerId),
  ]);

  const businessName = owner?.business?.businessName || owner?.name || '';
  const createdReminders = [];
  let created = 0;
  let skipped = 0;
  let evaluated = 0;

  for (const customer of customers) {
    const bal = balanceMap.get(customer._id.toString());
    if (!bal || bal.outstandingBalance <= 0) continue;
    evaluated += 1;

    const dueDate = await resolveCustomerDueDate(ownerId, customer._id, ist);
    const triggers = buildAutoTriggers({ schedule, dueDate, ist, horizonEnd });
    if (triggers.length === 0) continue;

    const language = customer.preferredMessageLanguage || schedule.defaultLanguage || 'en';
    const amount = round2(bal.outstandingBalance);
    const dueStartIST = getISTStartOfDay(dueDate);
    const daysOverdue = Math.max(
      0,
      Math.floor((ist.startOfTodayIST.getTime() - dueStartIST.getTime()) / DAY_MS)
    );

    for (const trigger of triggers) {
      const scheduledIST = new Date(trigger.scheduledAt.getTime() + IST_OFFSET_MS);
      const scheduledMinutes = scheduledIST.getUTCHours() * 60 + scheduledIST.getUTCMinutes();
      if (isInQuietHours(scheduledMinutes, schedule.quietHours)) {
        skipped += 1;
        continue;
      }

      if (trigger.key === 'daily_overdue') {
        // One overdue reminder per customer/channel per IST day.
        const conflict = await hasConflictingReminder({
          ownerId,
          customerId: customer._id,
          reminderType: 'overdue_reminder',
          channel: trigger.channel,
          scheduledAt: trigger.scheduledAt,
        });
        if (conflict) {
          skipped += 1;
          continue;
        }
      } else if (trigger.key === 'weekly_follow_up') {
        const intervalDays = schedule.weeklyFollowUp?.intervalDays || 7;
        const since = new Date(ist.startOfTodayIST.getTime() - (intervalDays - 1) * DAY_MS);
        const recent = await hasRecentFollowUp({
          ownerId,
          customerId: customer._id,
          channel: trigger.channel,
          since,
        });
        if (recent) {
          skipped += 1;
          continue;
        }
      } else {
        const conflict = await hasConflictingReminder({
          ownerId,
          customerId: customer._id,
          reminderType: trigger.reminderType,
          channel: trigger.channel,
          scheduledAt: trigger.scheduledAt,
        });
        if (conflict) {
          skipped += 1;
          continue;
        }
      }

      const generated = generateReminderMessage({
        customerName: customer.name,
        amount,
        billNumber: '',
        dueDate: getISTDateKey(dueDate),
        businessName,
        daysOverdue,
        language,
        fallbackLanguage: schedule.defaultLanguage || 'en',
      });

      if (dryRun) {
        createdReminders.push({
          customerId: customer._id,
          customerName: customer.name,
          triggerKey: trigger.key,
          reminderType: trigger.reminderType,
          channel: trigger.channel,
          scheduledAt: trigger.scheduledAt,
          amount,
          message: generated.message,
        });
        created += 1;
        continue;
      }

      const doc = await Reminder.create({
        owner: ownerId,
        customer: customer._id,
        amount,
        dueDate,
        scheduledAt: trigger.scheduledAt,
        message: generated.message,
        reminderType: trigger.reminderType,
        status: trigger.scheduledAt > asOf ? 'scheduled' : 'pending',
        channel: trigger.channel,
        deliveryStatus: 'not_sent',
      });
      createdReminders.push(doc);
      created += 1;
    }
  }

  if (!dryRun) {
    schedule.lastRunAt = asOf;
    schedule.lastRunDateKey = ist.dateKey;
    schedule.lastRunCreated = created;
    await schedule.save();
  }

  return { enabled: true, created, skipped, evaluated, reminders: createdReminders };
};

/**
 * Reminder delivery statistics for the owner dashboard.
 * Honest: counts only what the Reminder documents actually record.
 */
const getOwnerDeliveryStats = async (ownerId, scope = {}) => {
  const match = { owner: new mongoose.Types.ObjectId(ownerId) };
  let scopedCustomerIds = null;
  if (scope.business) {
    scopedCustomerIds = await Customer.find({ owner: ownerId, ...scope }).distinct('_id');
    match.customer = { $in: scopedCustomerIds };
  }
  const rows = await Reminder.aggregate([
    { $match: match },
    {
      $group: {
        _id: { channel: '$channel', deliveryStatus: '$deliveryStatus', status: '$status' },
        count: { $sum: 1 },
      },
    },
  ]);

  const channels = ['in_app', 'whatsapp', 'sms', 'email'];
  const byChannel = {};
  for (const ch of channels) {
    byChannel[ch] = { total: 0, sent: 0, failed: 0, prepared: 0, notSent: 0 };
  }

  const totals = {
    total: 0,
    sent: 0,
    failed: 0,
    prepared: 0,
    notSent: 0,
    pending: 0,
    scheduled: 0,
    completed: 0,
    cancelled: 0,
  };

  for (const row of rows) {
    const { channel, deliveryStatus, status } = row._id;
    const count = row.count || 0;
    if (!byChannel[channel]) {
      byChannel[channel] = { total: 0, sent: 0, failed: 0, prepared: 0, notSent: 0 };
    }
    byChannel[channel].total += count;
    if (deliveryStatus === 'sent') byChannel[channel].sent += count;
    else if (deliveryStatus === 'failed') byChannel[channel].failed += count;
    else if (deliveryStatus === 'prepared') byChannel[channel].prepared += count;
    else byChannel[channel].notSent += count;

    totals.total += count;
    if (deliveryStatus === 'sent') totals.sent += count;
    else if (deliveryStatus === 'failed') totals.failed += count;
    else if (deliveryStatus === 'prepared') totals.prepared += count;
    else totals.notSent += count;

    if (totals[status] !== undefined) totals[status] += count;
  }

  const ist = getISTNowParts();
  const todayBase = {
    owner: ownerId,
    ...(scopedCustomerIds ? { customer: { $in: scopedCustomerIds } } : {}),
  };
  const sentToday = await Reminder.countDocuments({
    ...todayBase,
    deliveryStatus: 'sent',
    sentAt: { $gte: ist.startOfTodayIST, $lte: ist.endOfTodayIST },
  });
  const failedToday = await Reminder.countDocuments({
    ...todayBase,
    deliveryStatus: 'failed',
    updatedAt: { $gte: ist.startOfTodayIST, $lte: ist.endOfTodayIST },
  });

  return { ...totals, byChannel, sentToday, failedToday };
};

const promisePayload = (p) => ({
  _id: p._id,
  customerId: p.customerId?._id || p.customerId,
  customerName: p.customerId?.name || '',
  customerPhone: p.customerId?.phone || '',
  outstandingAtCallTime: p.outstandingAtCallTime,
  promisedAmount: p.promisedAmount,
  promisedDate: p.promisedDate,
  followUpDate: p.followUpDate,
  status: p.status,
  customerResponse: p.customerResponse,
  followUpNotes: p.followUpNotes || [],
  promiseCreationDate: p.promiseCreationDate,
});

/**
 * Pending / fulfilled / missed / upcoming payment promises for the dashboard.
 * "Missed" is derived (open promise whose promised date has passed) so no
 * data migration is required.
 */
const getPromiseOverview = async (ownerId, scope = {}) => {
  const ist = getISTNowParts();
  const query = { userId: ownerId };
  if (scope.business) {
    const scopedCustomerIds = await Customer.find({ owner: ownerId, ...scope }).distinct('_id');
    query.customerId = { $in: scopedCustomerIds };
  }
  const promises = await PaymentPromise.find(query)
    .populate('customerId', 'name phone')
    .sort({ promisedDate: 1 })
    .lean();

  const fulfilled = [];
  const pending = [];
  const missed = [];
  const upcoming = [];

  for (const p of promises) {
    const payload = promisePayload(p);
    const promised = p.promisedDate ? new Date(p.promisedDate) : null;
    const isPaid = p.status === 'paid';
    const isCancelled = p.status === 'cancelled';
    const isOpen = !isPaid && !isCancelled;
    const isPast = promised ? getISTStartOfDay(promised) < ist.startOfTodayIST : false;

    if (isPaid) fulfilled.push(payload);
    if (isOpen && (p.status === 'overdue' || isPast)) missed.push(payload);
    if (isOpen && !isPast) {
      pending.push(payload);
      upcoming.push(payload);
    } else if (isOpen && isPast) {
      pending.push(payload);
    }
  }

  return {
    pending,
    fulfilled,
    missed,
    upcoming: upcoming.sort((a, b) => new Date(a.promisedDate) - new Date(b.promisedDate)),
    counts: {
      total: promises.length,
      pending: pending.length,
      fulfilled: fulfilled.length,
      missed: missed.length,
      upcoming: upcoming.length,
    },
  };
};

/** Successful collections (actual payment transactions) — today and month-to-date. */
const getCollectionOverview = async (ownerId, scope = {}) => {
  const ist = getISTNowParts();
  const monthStart = new Date(
    Date.UTC(ist.year, ist.month - 1, 1, 0, 0, 0, 0) - IST_OFFSET_MS
  );
  const bizScope = scope.business ? { business: scope.business } : {};

  const [todayAgg, monthAgg] = await Promise.all([
    Transaction.aggregate([
      {
        $match: {
          owner: new mongoose.Types.ObjectId(ownerId),
          ...bizScope,
          type: 'payment',
          transactionDate: { $gte: ist.startOfTodayIST, $lte: ist.endOfTodayIST },
        },
      },
      { $group: { _id: null, amount: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Transaction.aggregate([
      {
        $match: {
          owner: new mongoose.Types.ObjectId(ownerId),
          ...bizScope,
          type: 'payment',
          transactionDate: { $gte: monthStart, $lte: ist.endOfTodayIST },
        },
      },
      { $group: { _id: null, amount: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
  ]);

  return {
    today: { amount: round2(todayAgg[0]?.amount || 0), count: todayAgg[0]?.count || 0 },
    month: { amount: round2(monthAgg[0]?.amount || 0), count: monthAgg[0]?.count || 0 },
  };
};

module.exports = {
  IST_OFFSET_MS,
  DAY_MS,
  computeScheduledAtIST,
  computeTodayAtIST,
  isInQuietHours,
  buildAutoTriggers,
  resolveCustomerDueDate,
  runOwnerReminderAutomation,
  getOwnerDeliveryStats,
  getPromiseOverview,
  getCollectionOverview,
};
