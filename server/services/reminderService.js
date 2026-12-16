const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Reminder = require('../models/Reminder');
const Transaction = require('../models/Transaction');
const {
  buildWhatsAppLink,
  createNotificationDeduped,
  formatCurrencyNumber,
  getContactAvailability,
} = require('./notificationService');

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVE_STATUSES = ['pending', 'scheduled', 'sent'];

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Returns Indian Standard Time (Asia/Kolkata) calendar boundaries and clock values.
 */
const getISTNowParts = (now = new Date()) => {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();

  const startOfTodayIST = new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS);
  const endOfTodayIST = new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS);
  const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    now,
    year,
    month: month + 1,
    day,
    hour,
    minute,
    dateKey,
    startOfTodayIST,
    endOfTodayIST,
  };
};

const getISTStartOfDay = (dateVal) => {
  const d = new Date(dateVal);
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  return new Date(
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), 0, 0, 0, 0) -
      IST_OFFSET_MS
  );
};

const getISTDateKey = (dateVal) => {
  const d = new Date(dateVal);
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(
    shifted.getUTCDate()
  ).padStart(2, '0')}`;
};

const getISTGreetingMeta = (hour) => {
  if (hour >= 5 && hour < 12) {
    return {
      period: 'morning',
      title: 'Good Morning',
      headline: "Good Morning! Here's your payment follow-up summary for today.",
      emoji: '☀️',
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      period: 'noon',
      title: 'Good Noon',
      headline: "Good Noon! Here's your midday business update.",
      emoji: '🌤️',
    };
  }
  return {
    period: 'evening',
    title: 'Good Evening',
    headline: "Good Evening! Here's your end-of-day payment follow-up summary.",
    emoji: '🌙',
  };
};

/**
 * Dynamically computes per-customer financial balances from Transactions.
 * Formula: Outstanding Balance = Total Credit - Total Payments
 */
const getCustomerBalanceMap = async (ownerId, customerIds = null, scope = {}) => {
  const match = { owner: new mongoose.Types.ObjectId(ownerId), ...scope };
  if (Array.isArray(customerIds)) {
    if (customerIds.length === 0) return new Map();
    match.customer = {
      $in: customerIds.map((id) => new mongoose.Types.ObjectId(id)),
    };
  }

  const rows = await Transaction.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$customer',
        totalCredit: {
          $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] },
        },
        totalPayments: {
          $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$amount', 0] },
        },
        transactionCount: { $sum: 1 },
      },
    },
  ]);

  const map = new Map();
  for (const row of rows) {
    const totalCredit = round2(row.totalCredit);
    const totalPayments = round2(row.totalPayments);
    map.set(row._id.toString(), {
      totalCredit,
      totalPayments,
      outstandingBalance: round2(totalCredit - totalPayments),
      transactionCount: row.transactionCount || 0,
    });
  }
  return map;
};

const getSingleCustomerBalance = async (ownerId, customerId, scope = {}) => {
  const map = await getCustomerBalanceMap(ownerId, [customerId], scope);
  return (
    map.get(customerId.toString()) || {
      totalCredit: 0,
      totalPayments: 0,
      outstandingBalance: 0,
      transactionCount: 0,
    }
  );
};

/**
 * Automatically reconciles active reminders when a customer's balance drops to <= 0.
 * Never alters financial transactions or fakes payments.
 */
const reconcileCustomerRemindersAfterBalanceChange = async (ownerId, customerId) => {
  const balanceInfo = await getSingleCustomerBalance(ownerId, customerId);
  if (balanceInfo.outstandingBalance > 0) return { resolvedCount: 0, balanceInfo };

  const res = await Reminder.updateMany(
    {
      owner: ownerId,
      customer: customerId,
      status: { $in: ACTIVE_STATUSES },
    },
    {
      $set: {
        status: 'completed',
        completedAt: new Date(),
        autoResolvedReason: 'balance_settled',
      },
    }
  );

  return { resolvedCount: res.modifiedCount || 0, balanceInfo };
};

/**
 * Syncs active reminders for an owner:
 * 1. Auto-completes reminders where customer's outstanding balance is <= 0 (preserving history)
 * 2. Generates deduped today, upcoming (48h), and overdue alerts without duplicates
 * 3. Promotes pending -> scheduled once scheduledAt passes
 */
const syncOwnerReminders = async (ownerId, scope = {}) => {
  const ist = getISTNowParts();
  const reminderFilter = {
    owner: ownerId,
    status: { $in: ACTIVE_STATUSES },
  };
  if (scope.business) {
    const scopedCustomerIds = await Customer.find({ owner: ownerId, ...scope }).distinct('_id');
    reminderFilter.customer = { $in: scopedCustomerIds };
  }
  const activeReminders = await Reminder.find(reminderFilter).populate('customer', 'name phone email');

  if (activeReminders.length === 0) {
    return { ist, balanceMap: new Map() };
  }

  const customerIds = [
    ...new Set(
      activeReminders
        .map((r) => (r.customer?._id ? r.customer._id.toString() : null))
        .filter(Boolean)
    ),
  ];
  const balanceMap = await getCustomerBalanceMap(ownerId, customerIds, scope);

  const upcomingCutoff = new Date(ist.endOfTodayIST.getTime() + 2 * DAY_MS);

  for (const reminder of activeReminders) {
    if (!reminder.customer) continue;
    const custId = reminder.customer._id.toString();
    const bal = balanceMap.get(custId) || { outstandingBalance: 0 };

    // Zero or advance balance -> stop active follow-up cleanly, preserve history
    if (bal.outstandingBalance <= 0) {
      reminder.status = 'completed';
      reminder.completedAt = ist.now;
      reminder.autoResolvedReason = 'balance_settled';
      await reminder.save();
      continue;
    }

    const dueStartIST = getISTStartOfDay(reminder.dueDate);
    const isOverdue = dueStartIST < ist.startOfTodayIST;
    const effectiveOutstanding = round2(bal.outstandingBalance);
    const displayAmount = round2(Math.min(reminder.amount, effectiveOutstanding));

    if (isOverdue) {
      const overdueDays = Math.max(
        1,
        Math.floor((ist.startOfTodayIST.getTime() - dueStartIST.getTime()) / DAY_MS)
      );
      await createNotificationDeduped({
        owner: ownerId,
        customer: reminder.customer._id,
        reminder: reminder._id,
        type: 'overdue_alert',
        title: `Overdue Payment (${overdueDays}d)`,
        description: `${reminder.customer.name} has ₹${formatCurrencyNumber(
          effectiveOutstanding
        )} overdue by ${overdueDays} day${overdueDays === 1 ? '' : 's'}.`,
        dedupeKey: `overdue_alert:${reminder._id}:${ist.dateKey}`,
      });
    } else if (
      reminder.scheduledAt >= ist.startOfTodayIST &&
      reminder.scheduledAt <= ist.endOfTodayIST
    ) {
      if (reminder.status === 'pending' && reminder.scheduledAt <= ist.now) {
        reminder.status = 'scheduled';
        await reminder.save();
      }
      await createNotificationDeduped({
        owner: ownerId,
        customer: reminder.customer._id,
        reminder: reminder._id,
        type: 'today_reminder',
        title: "Today's Payment Reminder",
        description: `Follow up with ${reminder.customer.name} for ₹${formatCurrencyNumber(
          displayAmount
        )}.`,
        dedupeKey: `today_reminder:${reminder._id}:${ist.dateKey}`,
      });
    } else if (
      reminder.scheduledAt > ist.endOfTodayIST &&
      reminder.scheduledAt <= upcomingCutoff
    ) {
      await createNotificationDeduped({
        owner: ownerId,
        customer: reminder.customer._id,
        reminder: reminder._id,
        type: 'upcoming_reminder',
        title: 'Upcoming Payment Reminder',
        description: `Reminder scheduled for ${reminder.customer.name} (₹${formatCurrencyNumber(
          displayAmount
        )}) on ${getISTDateKey(reminder.scheduledAt)}.`,
        dedupeKey: `upcoming_reminder:${reminder._id}`,
      });
    }
  }

  return { ist, balanceMap };
};

/**
 * Classifies & enriches a reminder document with live customer balance,
 * overdue duration, contact availability, and safe WhatsApp preview URL.
 */
const enrichReminder = (r, balanceMap, ist) => {
  const custObj =
    r.customer && typeof r.customer === 'object' && r.customer._id ? r.customer : null;
  const custId = custObj ? custObj._id.toString() : String(r.customer || '');
  const bal = balanceMap.get(custId) || {
    totalCredit: 0,
    totalPayments: 0,
    outstandingBalance: 0,
  };

  const isActive = ACTIVE_STATUSES.includes(r.status);
  const dueStartIST = getISTStartOfDay(r.dueDate);
  const isOverdue = isActive && bal.outstandingBalance > 0 && dueStartIST < ist.startOfTodayIST;
  const overdueDays = isOverdue
    ? Math.max(1, Math.floor((ist.startOfTodayIST.getTime() - dueStartIST.getTime()) / DAY_MS))
    : 0;
  const isToday =
    isActive &&
    r.scheduledAt >= ist.startOfTodayIST &&
    r.scheduledAt <= ist.endOfTodayIST;
  const isUpcoming = isActive && r.scheduledAt > ist.endOfTodayIST;
  const remainingAmount = round2(Math.max(0, bal.outstandingBalance));
  const contactAvailability = custObj
    ? getContactAvailability(custObj)
    : { hasPhone: false, hasEmail: false, phone: '', email: '' };

  const previewText = r.message?.trim()
    ? r.message.trim()
    : `Hello ${custObj?.name || 'Customer'}, this is a friendly reminder regarding your pending payment of ₹${formatCurrencyNumber(
        Math.min(r.amount, remainingAmount || r.amount)
      )}. Thank you!`;

  return {
    _id: r._id,
    owner: r.owner,
    customer: custObj
      ? {
          _id: custObj._id,
          name: custObj.name,
          phone: custObj.phone || '',
          email: custObj.email || '',
          outstandingBalance: bal.outstandingBalance,
        }
      : r.customer,
    transaction: r.transaction,
    amount: r.amount,
    remainingBalance: remainingAmount,
    effectiveReminderAmount:
      remainingAmount > 0 ? round2(Math.min(r.amount, remainingAmount)) : r.amount,
    dueDate: r.dueDate,
    scheduledAt: r.scheduledAt,
    message: r.message,
    reminderType: r.reminderType,
    status: r.status,
    channel: r.channel,
    deliveryStatus: r.deliveryStatus,
    sentAt: r.sentAt,
    completedAt: r.completedAt,
    cancelledAt: r.cancelledAt,
    failureReason: r.failureReason,
    autoResolvedReason: r.autoResolvedReason,
    isOverdue,
    overdueDays,
    isToday,
    isUpcoming,
    contactAvailability,
    whatsappUrl: contactAvailability.hasPhone
      ? buildWhatsAppLink(contactAvailability.phone, previewText)
      : null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
};

/**
 * Computes full reminder & IST greeting summary for Dashboard and Reminders page.
 */
const getReminderDashboardSummary = async (ownerId, { createGreetingNotification = false, scope = {} } = {}) => {
  const { ist } = await syncOwnerReminders(ownerId, scope);

  const customerQuery = { owner: ownerId, ...scope };
  const scopedCustomers = await Customer.find(customerQuery).select('name phone email');
  const scopedCustomerIds = scopedCustomers.map((c) => c._id);
  const reminderQuery = { owner: ownerId };
  if (scope.business) reminderQuery.customer = { $in: scopedCustomerIds };

  const [allReminders, allCustomers, allBalances, paymentsTodayAgg] = await Promise.all([
    Reminder.find(reminderQuery)
      .populate('customer', 'name phone email')
      .sort({ scheduledAt: 1, createdAt: -1 }),
    Promise.resolve(scopedCustomers),
    getCustomerBalanceMap(ownerId, scope.business ? scopedCustomerIds : null, scope),
    Transaction.aggregate([
      {
        $match: {
          owner: new mongoose.Types.ObjectId(ownerId),
          ...(scope.business ? { business: scope.business } : {}),
          type: 'payment',
          transactionDate: { $gte: ist.startOfTodayIST, $lte: ist.endOfTodayIST },
        },
      },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const enriched = allReminders.map((r) => enrichReminder(r, allBalances, ist));

  const todayReminders = enriched.filter((r) => r.isToday);
  const upcomingReminders = enriched.filter((r) => r.isUpcoming);
  const overdueReminders = enriched.filter((r) => r.isOverdue);
  const completedReminders = enriched.filter((r) => r.status === 'completed');
  const cancelledReminders = enriched.filter((r) => r.status === 'cancelled');

  const pendingCustomers = allCustomers
    .map((c) => {
      const bal = allBalances.get(c._id.toString()) || {
        totalCredit: 0,
        totalPayments: 0,
        outstandingBalance: 0,
      };
      return {
        _id: c._id,
        name: c.name,
        phone: c.phone || '',
        email: c.email || '',
        outstandingBalance: bal.outstandingBalance,
      };
    })
    .filter((c) => c.outstandingBalance > 0)
    .sort((a, b) => b.outstandingBalance - a.outstandingBalance);

  const totalOutstandingAmount = round2(
    pendingCustomers.reduce((sum, c) => sum + c.outstandingBalance, 0)
  );
  const paymentsReceivedToday = round2(paymentsTodayAgg[0]?.totalAmount || 0);
  const paymentsReceivedTodayCount = paymentsTodayAgg[0]?.count || 0;

  const greetingMeta = getISTGreetingMeta(ist.hour);

  // Create at most ONE contextual morning/noon notification per IST day when relevant items exist
  if (
    createGreetingNotification &&
    (greetingMeta.period === 'morning' || greetingMeta.period === 'noon') &&
    (todayReminders.length > 0 || overdueReminders.length > 0 || pendingCustomers.length > 0)
  ) {
    const type = greetingMeta.period === 'morning' ? 'morning_summary' : 'noon_summary';
    await createNotificationDeduped({
      owner: ownerId,
      type,
      title: `${greetingMeta.title} Follow-up Summary`,
      description:
        greetingMeta.period === 'morning'
          ? `${todayReminders.length} reminder(s) today, ${overdueReminders.length} overdue, ₹${formatCurrencyNumber(
              totalOutstandingAmount
            )} total pending.`
          : `${todayReminders.length} remaining reminder(s) today, ₹${formatCurrencyNumber(
              paymentsReceivedToday
            )} received today, ${overdueReminders.length} overdue.`,
      dedupeKey: scope.business
        ? `greeting:${greetingMeta.period}:${scope.business}:${ist.dateKey}`
        : `greeting:${greetingMeta.period}:${ist.dateKey}`,
    });
  }

  return {
    istTime: ist.now.toISOString(),
    istDateKey: ist.dateKey,
    greeting: {
      ...greetingMeta,
      todaysRemindersCount: todayReminders.length,
      remainingRemindersTodayCount: todayReminders.length,
      pendingCustomerPaymentsCount: pendingCustomers.length,
      overdueAccountsCount: overdueReminders.length,
      totalOutstandingAmount,
      paymentsReceivedToday,
      paymentsReceivedTodayCount,
      importantOverdueAccounts: overdueReminders.slice(0, 3),
      pendingFollowUps: pendingCustomers.slice(0, 5),
    },
    counts: {
      total: enriched.length,
      today: todayReminders.length,
      upcoming: upcomingReminders.length,
      overdue: overdueReminders.length,
      completed: completedReminders.length,
      cancelled: cancelledReminders.length,
    },
    recentActivity: [...enriched]
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, 5),
  };
};

module.exports = {
  ACTIVE_STATUSES,
  getISTNowParts,
  getISTStartOfDay,
  getISTDateKey,
  getISTGreetingMeta,
  getCustomerBalanceMap,
  getSingleCustomerBalance,
  reconcileCustomerRemindersAfterBalanceChange,
  syncOwnerReminders,
  enrichReminder,
  getReminderDashboardSummary,
};
