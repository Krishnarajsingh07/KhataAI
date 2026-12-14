/**
 * Day 9 — Secure Financial Query Tools.
 *
 * This is the ONLY layer the assistant uses to reach data, and it is
 * deliberately read-only and owner + business scoped:
 *   • every query is scoped to the authenticated user's ObjectId
 *   • every query also merges the request's business scope (`{ business }`),
 *     so a chat answer never blends figures from two businesses
 *   • it never executes a financial mutation (no credit/payment/reminder writes)
 *   • it never accepts a customer-supplied Mongo query — inputs are typed
 *   • financial figures are reused from the existing Day 6/Day 8 services
 *     (analyticsService, reminderService) so no calculation is duplicated.
 *
 * The AI/LLM layer (nlu.js / formatter.js) never touches MongoDB — it only
 * consumes the verified plain-object results returned here.
 */
const mongoose = require('mongoose');
const Customer = require('../../models/Customer');
const Transaction = require('../../models/Transaction');
const analyticsService = require('../analyticsService');
const reminderService = require('../reminderService');
const {
  DAY_MS,
  istDateKey,
  istMonthKey,
  addMonthsToIST,
  resolveRange,
  resolveMonth,
} = require('../../utils/analyticsDate');

const toObjId = (id) => new mongoose.Types.ObjectId(id);
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// ─── Ranges (always resolved to IST boundaries by the shared helper) ─────────

const rangeFromKeys = (startKey, endKey, preset = 'custom') => {
  const resolved = resolveRange({ range: 'custom', startDate: startKey, endDate: endKey });
  if (resolved.error) return resolveRange({ range: '30d' });
  return { ...resolved, preset };
};

const todayRange = () => {
  const key = istDateKey(new Date());
  return rangeFromKeys(key, key, 'today');
};

const last7Range = () => resolveRange({ range: '7d' });
const defaultRange = () => resolveRange({ range: '30d' });

const monthRange = (monthInfo) => rangeFromKeys(monthInfo.startKey, monthInfo.endKey, 'month');

const currentMonthInfo = () => resolveMonth({});
const previousMonthInfo = () => {
  const prevStart = addMonthsToIST(currentMonthInfo().start, -1);
  return resolveMonth({ month: istMonthKey(prevStart) });
};

// ─── Customers ──────────────────────────────────────────────────────────────

/** All of the business's customers (name/phone only) — used for name resolution. */
const listCustomers = async (ownerId, scope = {}) =>
  Customer.find({ owner: toObjId(ownerId), ...scope }).select('name phone').lean();

const countCustomers = async (ownerId, scope = {}) =>
  Customer.countDocuments({ owner: toObjId(ownerId), ...scope });

// ─── Lifetime totals (all-time stock + flows, owner-scoped) ──────────────────

/**
 * Sums the per-customer balances produced by reminderService.getCustomerBalanceMap
 * (which uses the canonical Outstanding = Σcredit − Σpayment formula).
 */
const getLifetimeTotals = async (ownerId, scope = {}) => {
  const [balanceMap, totalCustomers] = await Promise.all([
    reminderService.getCustomerBalanceMap(ownerId, null, scope),
    countCustomers(ownerId, scope),
  ]);

  let totalCredit = 0;
  let totalPayments = 0;
  let totalOutstanding = 0;
  let customersWithOutstanding = 0;

  for (const info of balanceMap.values()) {
    totalCredit += info.totalCredit;
    totalPayments += info.totalPayments;
    totalOutstanding += info.outstandingBalance;
    if (info.outstandingBalance > 0) customersWithOutstanding += 1;
  }

  return {
    totalCredit: round2(totalCredit),
    totalPayments: round2(totalPayments),
    totalOutstanding: round2(totalOutstanding),
    totalCustomers,
    customersWithOutstanding,
    hasData: balanceMap.size > 0,
  };
};

// ─── Collections (flow inside a range) ──────────────────────────────────────

const getCollectionsForRange = async (ownerId, range, scope = {}) => {
  const data = await analyticsService.getCollections(ownerId, range, scope);
  return { ...data, range };
};

const getTodayCollection = (ownerId, scope = {}) => getCollectionsForRange(ownerId, todayRange(), scope);
const getLast7DaysCollection = (ownerId, scope = {}) => getCollectionsForRange(ownerId, last7Range(), scope);
const getMonthlyCollections = (ownerId, scope = {}) =>
  getCollectionsForRange(ownerId, monthRange(currentMonthInfo()), scope);

// ─── Customers with outstanding / overdue / zero balance ────────────────────

const getCustomerAnalytics = (ownerId, scope = {}) =>
  analyticsService.getCustomers(ownerId, defaultRange(), scope);

const getHighestOutstandingCustomer = async (ownerId, scope = {}) => {
  const data = await getCustomerAnalytics(ownerId, scope);
  return { highest: data.topByOutstanding[0] || null, counts: data.counts };
};

const getZeroBalanceCustomers = async (ownerId, scope = {}) => {
  const data = await getCustomerAnalytics(ownerId, scope);
  return { count: data.counts.zeroOutstanding, customers: data.zeroOutstanding, counts: data.counts };
};

/** Customers who currently owe money, highest first. */
const getPendingPayments = async (ownerId, scope = {}) => {
  const [balanceMap, customers, collections] = await Promise.all([
    reminderService.getCustomerBalanceMap(ownerId, null, scope),
    listCustomers(ownerId, scope),
    getMonthlyCollections(ownerId, scope),
  ]);

  const nameById = new Map(customers.map((c) => [c._id.toString(), c]));
  const pending = [];
  for (const [id, info] of balanceMap.entries()) {
    if (info.outstandingBalance > 0) {
      const c = nameById.get(id);
      pending.push({
        _id: c?._id || id,
        name: c?.name || 'Customer',
        phone: c?.phone || '',
        outstandingBalance: info.outstandingBalance,
      });
    }
  }
  pending.sort((a, b) => b.outstandingBalance - a.outstandingBalance);

  return {
    count: pending.length,
    totalPending: round2(pending.reduce((s, p) => s + p.outstandingBalance, 0)),
    customers: pending,
    pendingAmount: collections.pendingAmount,
  };
};

// ─── Single customer ────────────────────────────────────────────────────────

const getCustomerBalance = (ownerId, customerId, scope = {}) =>
  reminderService.getSingleCustomerBalance(ownerId, customerId, scope);

const getCustomerLastPayment = (ownerId, customerId, scope = {}) =>
  Transaction.findOne({ owner: toObjId(ownerId), ...scope, customer: toObjId(customerId), type: 'payment' })
    .sort({ transactionDate: -1, createdAt: -1 })
    .lean();

const getCustomerTransactions = (ownerId, customerId, limit = 10, scope = {}) =>
  Transaction.find({ owner: toObjId(ownerId), ...scope, customer: toObjId(customerId) })
    .sort({ transactionDate: -1, createdAt: -1 })
    .limit(Math.min(Math.max(Number(limit) || 10, 1), 25))
    .lean();

/** { customerId -> { lastPaymentDate, count, total } } for the whole business. */
const getLastPaymentMap = async (ownerId, scope = {}) => {
  const rows = await Transaction.aggregate([
    { $match: { owner: toObjId(ownerId), ...scope, type: 'payment' } },
    {
      $group: {
        _id: '$customer',
        lastPaymentDate: { $max: '$transactionDate' },
        count: { $sum: 1 },
        total: { $sum: '$amount' },
      },
    },
  ]);
  return new Map(rows.map((r) => [r._id.toString(), r]));
};

// ─── Business insights (built only from verified figures) ───────────────────

/**
 * Composes insights from already-computed data. Returns `{ hasData: false }`
 * when there is not enough activity to say anything meaningful — the caller
 * must then decline to invent insights.
 */
const getInsights = async (ownerId, scope = {}) => {
  const [totals, customers, monthly, comparison, lastPaymentMap, balanceMap] =
    await Promise.all([
      getLifetimeTotals(ownerId, scope),
      getCustomerAnalytics(ownerId, scope),
      getMonthlyCollections(ownerId, scope),
      getMonthComparison(ownerId, scope),
      getLastPaymentMap(ownerId, scope),
      reminderService.getCustomerBalanceMap(ownerId, null, scope),
    ]);

  const hasData = totals.hasData || monthly.totalCollected > 0 || customers.counts.total > 0;
  if (!hasData) {
    return { hasData: false, insights: [] };
  }

  const insights = [];

  if (customers.counts.withOutstanding > 0) {
    insights.push({
      type: 'outstanding',
      tone: 'warn',
      title: 'Customers with outstanding balance',
      detail: `${customers.counts.withOutstanding} customer(s) owe you money, totalling ${totals.totalOutstanding}.`,
    });
  }

  const highest = customers.topByOutstanding[0];
  if (highest && highest.outstandingBalance > 0) {
    insights.push({
      type: 'highest',
      tone: 'warn',
      title: 'Highest outstanding',
      detail: `${highest.name} has the largest outstanding balance.`,
      customerId: highest._id,
      customerName: highest.name,
      amount: highest.outstandingBalance,
    });
  }

  if (comparison.current.payments > 0 || comparison.previous.payments > 0) {
    const change = comparison.paymentsChange;
    let detail;
    if (!change.available) {
      detail = `You collected ${change.current} this month; there was no collection recorded last month to compare against.`;
    } else if (change.direction === 'flat') {
      detail = `Collection is flat at ${change.current} versus ${comparison.previous.label}.`;
    } else {
      detail = `Collection ${change.direction === 'up' ? 'increased' : 'decreased'} by ${Math.abs(
        change.changePct
      )}% versus ${comparison.previous.label} (${change.previous} → ${change.current}).`;
    }
    insights.push({
      type: 'collection_trend',
      tone: change.direction === 'down' ? 'warn' : 'good',
      title: 'Collection trend',
      detail,
    });
  }

  if (customers.dueDataAvailable && customers.counts.overdue > 0) {
    const od = customers.overdue[0];
    insights.push({
      type: 'overdue',
      tone: 'danger',
      title: 'Overdue payments (reminders)',
      detail: `${customers.counts.overdue} customer(s) are genuinely overdue on their reminders. Oldest: ${od.name} (${od.dueStatus.overdueDays} day(s)).`,
      customerId: od._id,
      customerName: od.name,
    });
  } else if (customers.dueDataAvailable) {
    insights.push({
      type: 'overdue',
      tone: 'good',
      title: 'Overdue payments (reminders)',
      detail: 'No customers are overdue on their reminders right now.',
    });
  }

  // Customers with an outstanding balance but no payment in the last 30 days.
  const now = Date.now();
  const notPaidRecently = [];
  for (const [id, bal] of balanceMap.entries()) {
    if (bal.outstandingBalance <= 0) continue;
    const last = lastPaymentMap.get(id);
    if (!last || now - new Date(last.lastPaymentDate).getTime() > 30 * DAY_MS) {
      notPaidRecently.push({ id, days: last ? Math.floor((now - new Date(last.lastPaymentDate).getTime()) / DAY_MS) : null });
    }
  }
  if (notPaidRecently.length > 0) {
    insights.push({
      type: 'stale',
      tone: 'warn',
      title: 'Not paid recently',
      detail: `${notPaidRecently.length} customer(s) with an outstanding balance have not made a payment in the last 30 days.`,
    });
  }

  if (monthly.hasData) {
    insights.push({
      type: 'monthly_performance',
      tone: 'neutral',
      title: 'This month so far',
      detail: `Credit given ${monthly.creditGiven}, collected ${monthly.totalCollected} (${monthly.collectionPercentage}% collection rate).`,
    });
  }

  return { hasData: true, insights };
};

// ─── Period comparison (this month vs last month) ───────────────────────────

const getMonthComparison = async (ownerId, scope = {}) => {
  const cur = currentMonthInfo();
  const prev = previousMonthInfo();

  const [curC, prevC] = await Promise.all([
    analyticsService.getCollections(ownerId, monthRange(cur), scope),
    analyticsService.getCollections(ownerId, monthRange(prev), scope),
  ]);

  return {
    current: {
      key: cur.key,
      label: cur.label,
      payments: curC.totalCollected,
      credit: curC.creditGiven,
      rate: curC.collectionPercentage,
    },
    previous: {
      key: prev.key,
      label: prev.label,
      payments: prevC.totalCollected,
      credit: prevC.creditGiven,
      rate: prevC.collectionPercentage,
    },
    paymentsChange: analyticsService.pctChange(curC.totalCollected, prevC.totalCollected),
    creditChange: analyticsService.pctChange(curC.creditGiven, prevC.creditGiven),
    hasData: curC.hasData || prevC.hasData,
  };
};

module.exports = {
  // ranges
  todayRange,
  last7Range,
  defaultRange,
  monthRange,
  currentMonthInfo,
  previousMonthInfo,
  // customers
  listCustomers,
  countCustomers,
  // totals
  getLifetimeTotals,
  // collections
  getTodayCollection,
  getLast7DaysCollection,
  getMonthlyCollections,
  // customers analytics
  getCustomerAnalytics,
  getHighestOutstandingCustomer,
  getZeroBalanceCustomers,
  getPendingPayments,
  getCustomerBalance,
  getCustomerLastPayment,
  getCustomerTransactions,
  getLastPaymentMap,
  // comparing + insights
  getMonthComparison,
  getInsights,
};
