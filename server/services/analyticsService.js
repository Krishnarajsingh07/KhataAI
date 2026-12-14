/**
 * Day 8 — Financial analytics aggregation service.
 *
 * Every function receives an already-resolved IST range/month (see
 * utils/analyticsDate.js) and returns plain JSON-safe objects.
 *
 * FINANCIAL MODEL (must stay consistent with the rest of KhataAI):
 *   - Only `credit` transactions increase what a customer owes.
 *   - Only `payment` transactions decrease it.
 *   - `purchase` and `adjustment` are history-only and NEVER affect balances.
 *   - Outstanding Balance = Σ credit − Σ payment   (same formula used by
 *     transactionController.computeBalanceSummary and reminderService).
 *
 * STOCK vs FLOW:
 *   - "Total Credit" / "Total Payments" are FLOWS measured inside the selected
 *     range.
 *   - "Outstanding Balance" is a STOCK: the true balance as of the selected
 *     END date, i.e. cumulative credit−payments up to `end` (NOT just the
 *     movements inside the range). This is what the Day 8 spec requires.
 *
 * All pipeline grouping uses timezone 'Asia/Kolkata' so month/day buckets line
 * up with how users think about "today".
 */
const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Reminder = require('../models/Reminder');
const Transaction = require('../models/Transaction');
const {
  DAY_MS,
  IST_TIMEZONE,
  istStartOfDay,
  istDateKey,
  monthLabel,
  dayLabel,
  enumerateMonths,
  enumerateDays,
} = require('../utils/analyticsDate');

const ACTIVE_STATUSES = ['pending', 'scheduled', 'sent'];

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const safeDiv = (num, den) => (Number(den) > 0 ? (Number(num) || 0) / Number(den) : 0);
const toObjId = (id) => new mongoose.Types.ObjectId(id);

/**
 * Safe percentage change. When the base is 0 a percentage is undefined, so we
 * return available:false and expose the absolute delta instead of Infinity/NaN.
 */
const pctChange = (current, previous) => {
  const cur = round2(current);
  const prev = round2(previous);
  const delta = round2(cur - prev);
  if (prev === 0) {
    return {
      previous: prev,
      current: cur,
      delta,
      changePct: null,
      available: false,
      direction: cur === 0 ? 'flat' : 'up',
    };
  }
  const changePct = round2(((cur - prev) / Math.abs(prev)) * 100);
  return {
    previous: prev,
    current: cur,
    delta,
    changePct,
    available: true,
    direction: changePct > 0 ? 'up' : changePct < 0 ? 'down' : 'flat',
  };
};

const EMPTY_TOTALS = {
  credit: 0,
  payments: 0,
  purchases: 0,
  adjustments: 0,
  transactions: 0,
  creditCount: 0,
  paymentCount: 0,
};

// Reusable $group body: sums the balance-affecting types separately from
// history-only types so nothing is ever double-counted.
const BALANCE_GROUP = {
  credit: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] } },
  payments: { $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$amount', 0] } },
  purchases: { $sum: { $cond: [{ $eq: ['$type', 'purchase'] }, '$amount', 0] } },
  adjustments: { $sum: { $cond: [{ $eq: ['$type', 'adjustment'] }, '$amount', 0] } },
  transactions: { $sum: 1 },
  creditCount: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, 1, 0] } },
  paymentCount: { $sum: { $cond: [{ $eq: ['$type', 'payment'] }, 1, 0] } },
};

/**
 * Single-pass scan that returns both the in-range ("period") totals and the
 * cumulative totals strictly BEFORE the range ("opening"). Used to derive any
 * stock value (outstanding) without a second collection scan.
 */
const sumBalances = async (ownerId, start, end, scope = {}) => {
  const owner = toObjId(ownerId);
  const [facet] = await Transaction.aggregate([
    { $match: { owner, ...scope, transactionDate: { $lte: end } } },
    {
      $facet: {
        period: [
          { $match: { transactionDate: { $gte: start } } },
          { $group: { _id: null, ...BALANCE_GROUP } },
        ],
        opening: [
          { $match: { transactionDate: { $lt: start } } },
          { $group: { _id: null, ...BALANCE_GROUP } },
        ],
      },
    },
  ]);

  return {
    period: { ...EMPTY_TOTALS, ...(facet?.period?.[0] || {}) },
    opening: { ...EMPTY_TOTALS, ...(facet?.opening?.[0] || {}) },
    hasData: Boolean(facet?.period?.length || facet?.opening?.length),
  };
};

const outstandingFrom = (credit, payments) => round2(round2(credit) - round2(payments));

// ─── OVERVIEW ───────────────────────────────────────────────────────────────

const getOverview = async (ownerId, range, scope = {}) => {
  const owner = toObjId(ownerId);
  const [{ period, opening, hasData }, totalCustomers] = await Promise.all([
    sumBalances(ownerId, range.start, range.end, scope),
    Customer.countDocuments({ owner, ...scope }),
  ]);

  const periodCredit = round2(period.credit);
  const periodPayments = round2(period.payments);
  const cumulativeCredit = round2(opening.credit + period.credit);
  const cumulativePayments = round2(opening.payments + period.payments);
  const outstandingAtStart = outstandingFrom(opening.credit, opening.payments);
  const outstandingBalance = outstandingFrom(cumulativeCredit, cumulativePayments);

  return {
    totalCredit: periodCredit,
    totalPayments: periodPayments,
    outstandingBalance,
    totalCustomers,
    averageCreditPerCustomer: totalCustomers > 0 ? round2(periodCredit / totalCustomers) : 0,
    collectionRate: periodCredit > 0 ? round2((periodPayments / periodCredit) * 100) : 0,
    // Transparent supporting figures — never hidden so the UI can explain
    // the difference between the flow cards and the stock card.
    supporting: {
      periodCredit,
      periodPayments,
      cumulativeCredit,
      cumulativePayments,
      outstandingAtStart,
      outstandingAsOfEnd: outstandingBalance,
      netChangeInOutstanding: round2(periodCredit - periodPayments),
      balanceStatus:
        outstandingBalance > 0 ? 'owes' : outstandingBalance < 0 ? 'advance' : 'settled',
      totalTransactions: period.transactions,
      creditTransactions: period.creditCount,
      paymentTransactions: period.paymentCount,
      purchaseAmount: round2(period.purchases),
      adjustmentAmount: round2(period.adjustments),
    },
    hasData,
  };
};

// ─── MONTHLY SERIES ─────────────────────────────────────────────────────────

const getMonthly = async (ownerId, range, scope = {}) => {
  const owner = toObjId(ownerId);

  const [rows, openingAgg] = await Promise.all([
    Transaction.aggregate([
      { $match: { owner, ...scope, transactionDate: { $gte: range.start, $lte: range.end } } },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m',
              date: '$transactionDate',
              timezone: IST_TIMEZONE,
            },
          },
          credit: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] } },
          payments: { $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$amount', 0] } },
          transactions: { $sum: 1 },
          creditCount: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, 1, 0] } },
          paymentCount: { $sum: { $cond: [{ $eq: ['$type', 'payment'] }, 1, 0] } },
        },
      },
    ]),
    Transaction.aggregate([
      { $match: { owner, ...scope, transactionDate: { $lt: range.start } } },
      {
        $group: {
          _id: null,
          credit: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] } },
          payments: { $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$amount', 0] } },
        },
      },
    ]),
  ]);

  const byKey = new Map(rows.map((r) => [r._id, r]));
  const openingBalance = outstandingFrom(openingAgg[0]?.credit || 0, openingAgg[0]?.payments || 0);

  let runningOutstanding = openingBalance;
  let totalCredit = 0;
  let totalPayments = 0;
  let totalTransactions = 0;

  const months = enumerateMonths(range.start, range.end).map((key) => {
    const row = byKey.get(key);
    const credit = round2(row?.credit || 0);
    const payments = round2(row?.payments || 0);
    runningOutstanding = round2(runningOutstanding + credit - payments);
    totalCredit = round2(totalCredit + credit);
    totalPayments = round2(totalPayments + payments);
    totalTransactions += row?.transactions || 0;
    return {
      month: key,
      label: monthLabel(key),
      credit,
      payments,
      net: round2(credit - payments),
      outstanding: runningOutstanding,
      transactions: row?.transactions || 0,
      creditTransactions: row?.creditCount || 0,
      paymentTransactions: row?.paymentCount || 0,
      collectionRate: credit > 0 ? round2((payments / credit) * 100) : 0,
    };
  });

  return {
    months,
    openingOutstanding: openingBalance,
    totals: {
      credit: totalCredit,
      payments: totalPayments,
      net: round2(totalCredit - totalPayments),
      transactions: totalTransactions,
      outstandingAsOfEnd: months.length ? months[months.length - 1].outstanding : openingBalance,
    },
    hasData: months.some((m) => m.transactions > 0) || openingBalance !== 0,
  };
};

// ─── DAILY SERIES ───────────────────────────────────────────────────────────

const getDaily = async (ownerId, range, scope = {}) => {
  const owner = toObjId(ownerId);

  const rows = await Transaction.aggregate([
    { $match: { owner, ...scope, transactionDate: { $gte: range.start, $lte: range.end } } },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$transactionDate',
            timezone: IST_TIMEZONE,
          },
        },
        credit: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] } },
        payments: { $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$amount', 0] } },
        transactions: { $sum: 1 },
        creditCount: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, 1, 0] } },
        paymentCount: { $sum: { $cond: [{ $eq: ['$type', 'payment'] }, 1, 0] } },
      },
    },
  ]);

  const byKey = new Map(rows.map((r) => [r._id, r]));
  const { days: dayKeys, truncated } = enumerateDays(range.start, range.end);

  let totalCredit = 0;
  let totalPayments = 0;
  let totalTransactions = 0;
  let peakDay = null;

  const days = dayKeys.map((key) => {
    const row = byKey.get(key);
    const credit = round2(row?.credit || 0);
    const payments = round2(row?.payments || 0);
    totalCredit = round2(totalCredit + credit);
    totalPayments = round2(totalPayments + payments);
    totalTransactions += row?.transactions || 0;
    if (!peakDay || payments > peakDay.payments) {
      peakDay = { date: key, label: dayLabel(key), payments, credit };
    }
    return {
      date: key,
      label: dayLabel(key),
      credit,
      payments,
      net: round2(credit - payments),
      transactions: row?.transactions || 0,
      creditTransactions: row?.creditCount || 0,
      paymentTransactions: row?.paymentCount || 0,
    };
  });

  return {
    days,
    truncated,
    totals: {
      credit: totalCredit,
      payments: totalPayments,
      net: round2(totalCredit - totalPayments),
      transactions: totalTransactions,
      averageDailyCollection: days.length ? round2(totalPayments / days.length) : 0,
      highestCollectionDay: totalPayments > 0 ? peakDay : null,
    },
    hasData: totalTransactions > 0,
  };
};

// ─── CUSTOMER ANALYTICS ─────────────────────────────────────────────────────

const buildCustomerRows = async (ownerId, range, scope = {}) => {
  const owner = toObjId(ownerId);
  const startOfTodayIST = istStartOfDay(new Date());

  const [customers, txAgg, reminderAgg] = await Promise.all([
    Customer.find({ owner, ...scope }).select('name phone email createdAt').lean(),
    Transaction.aggregate([
      { $match: { owner, ...scope, transactionDate: { $lte: range.end } } },
      {
        $group: {
          _id: '$customer',
          periodCredit: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$type', 'credit'] }, { $gte: ['$transactionDate', range.start] }] },
                '$amount',
                0,
              ],
            },
          },
          periodPayments: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$type', 'payment'] }, { $gte: ['$transactionDate', range.start] }] },
                '$amount',
                0,
              ],
            },
          },
          totalCredit: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] } },
          totalPayments: { $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$amount', 0] } },
          transactions: { $sum: 1 },
          lastTransactionDate: { $max: '$transactionDate' },
        },
      },
    ]),
    Reminder.aggregate([
      { $match: { owner, status: { $in: ACTIVE_STATUSES } } },
      {
        $group: {
          _id: '$customer',
          activeReminders: { $sum: 1 },
          nextDueDate: {
            $min: { $cond: [{ $gte: ['$dueDate', startOfTodayIST] }, '$dueDate', null] },
          },
          earliestOverdueDue: {
            $min: { $cond: [{ $lt: ['$dueDate', startOfTodayIST] }, '$dueDate', null] },
          },
          overdueReminderCount: {
            $sum: { $cond: [{ $lt: ['$dueDate', startOfTodayIST] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  const txByCustomer = new Map(txAgg.map((r) => [r._id.toString(), r]));
  const remByCustomer = new Map(reminderAgg.map((r) => [r._id.toString(), r]));

  const rows = customers.map((c) => {
    const id = c._id.toString();
    const tx = txByCustomer.get(id);
    const rem = remByCustomer.get(id);

    const periodCredit = round2(tx?.periodCredit || 0);
    const periodPayments = round2(tx?.periodPayments || 0);
    const lifetimeCredit = round2(tx?.totalCredit || 0);
    const lifetimePayments = round2(tx?.totalPayments || 0);
    const outstandingBalance = outstandingFrom(lifetimeCredit, lifetimePayments);

    const hasDueData = Boolean(rem);
    const isOverdue = Boolean(rem && rem.earliestOverdueDue && outstandingBalance > 0);
    const overdueDays = isOverdue
      ? Math.max(
          1,
          Math.floor(
            (startOfTodayIST.getTime() - istStartOfDay(rem.earliestOverdueDue).getTime()) / DAY_MS
          )
        )
      : 0;

    return {
      _id: c._id,
      name: c.name,
      phone: c.phone || '',
      email: c.email || '',
      periodCredit,
      periodPayments,
      lifetimeCredit,
      lifetimePayments,
      totalCredit: periodCredit,
      totalPayments: periodPayments,
      outstandingBalance,
      transactions: tx?.transactions || 0,
      lastTransactionDate: tx?.lastTransactionDate || null,
      dueStatus: {
        hasDueData,
        isOverdue,
        overdueDays,
        overdueReminderCount: rem?.overdueReminderCount || 0,
        activeReminders: rem?.activeReminders || 0,
        nextDueDate: rem?.nextDueDate || null,
        earliestOverdueDue: rem?.earliestOverdueDue || null,
      },
    };
  });

  return rows;
};

const takeSorted = (rows, selector, limit = 10, filter = () => true) =>
  rows
    .filter(filter)
    .sort((a, b) => selector(b) - selector(a))
    .slice(0, limit);

const getCashFlowForecast = async (ownerId, range, forecastMonths = 3) => {
  const owner = toObjId(ownerId);
  const historicalMonths = enumerateMonths(range.start, range.end);
  if (historicalMonths.length < 2) {
    return { forecast: [], assumptions: "Insufficient historical data for forecasting. Minimum 2 months required.", confidence: "low", forecastPeriod: forecastMonths };
  }
  const historicalCredits = [];
  const historicalPayments = [];
  const historicalNet = [];
  for (const monthKey of historicalMonths) {
    const monthlyData = await getMonthlyHelper(owner, { start: new Date(monthKey + "-01"), end: new Date(monthKey + "-31") });
    historicalCredits.push(monthlyData.totals.credit || 0);
    historicalPayments.push(monthlyData.totals.payments || 0);
    historicalNet.push(monthlyData.totals.net || 0);
  }
  const avgCredit = historicalCredits.reduce((a, b) => a + b, 0) / historicalCredits.length;
  const avgPayments = historicalPayments.reduce((a, b) => a + b, 0) / historicalPayments.length;
  const avgNet = historicalNet.reduce((a, b) => a + b, 0) / historicalNet.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
  for (let i = 0; i < historicalNet.length; i++) {
    sumX += i;
    sumY += historicalNet[i];
    sumXY += i * historicalNet[i];
    sumX2 += i * i;
  }
  const n = historicalNet.length;
  const slope = n * sumXY - sumX * sumY !== 0 ? (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX) : 0;
  const intercept = (sumY - slope * sumX) / n;
  const forecast = [];
  const forecastStart = new Date(range.end);
  for (let i = 1; i <= forecastMonths; i++) {
    const monthIdx = historicalNet.length + i - 1;
    const predictedNet = round2(intercept + slope * monthIdx);
    const predictedCredit = round2(avgCredit);
    const predictedPayments = round2(avgPayments);
    const dataVolumeFactor = Math.min(historicalMonths.length / 12, 1);
    const confidence = slope !== 0 && dataVolumeFactor > 0.5 ? "medium" : "low";
    forecast.push({
      month: istDateKey(new Date(forecastStart.getTime() + i * 30 * 24 * 60 * 60 * 1000)),
      label: monthLabel(new Date(forecastStart.getTime() + i * 30 * 24 * 60 * 60 * 1000)),
      period: new Date(forecastStart.getTime() + i * 30 * 24 * 60 * 60 * 1000),
      predictedCredit,
      predictedPayments,
      predictedNet,
      confidence,
      assumption: "Based on historical average patterns",
    });
  }
  return {
    forecast,
    assumptions: "Forecast based on historical collection and payment patterns. Actual results may vary due to seasonal variations, business changes, or unexpected events.",
    confidence: "historical average pattern",
    forecastPeriod: forecastMonths,
    historicalAverageCredit: round2(avgCredit),
    historicalAveragePayments: round2(avgPayments),
    historicalAverageNet: round2(avgNet),
    trend: slope > 0 ? "increasing" : slope < 0 ? "decreasing" : "stable",
  };
};

const getCustomers = async (ownerId, range, scope = {}) => {
  const rows = await buildCustomerRows(ownerId, range, scope);

  const withOutstanding = rows.filter((r) => r.outstandingBalance > 0);
  const zeroOutstanding = rows.filter((r) => r.outstandingBalance === 0 && r.transactions > 0);
  const overdue = rows
    .filter((r) => r.dueStatus.isOverdue)
    .sort((a, b) => b.dueStatus.overdueDays - a.dueStatus.overdueDays || b.outstandingBalance - a.outstandingBalance);

  const dueDataAvailable = rows.some((r) => r.dueStatus.hasDueData);

  return {
    topByOutstanding: takeSorted(rows, (r) => r.outstandingBalance, 10, (r) => r.outstandingBalance > 0),
    topByPayments: takeSorted(rows, (r) => r.periodPayments, 10, (r) => r.periodPayments > 0),
    topByCredit: takeSorted(rows, (r) => r.periodCredit, 10, (r) => r.periodCredit > 0),
    zeroOutstanding: takeSorted(rows, (r) => r.lifetimePayments, 10, (r) => r.outstandingBalance === 0 && r.transactions > 0),
    overdue: overdue.slice(0, 10),
    counts: {
      total: rows.length,
      withOutstanding: withOutstanding.length,
      zeroOutstanding: zeroOutstanding.length,
      overdue: overdue.length,
    },
    dueDataAvailable,
  };
};

// ─── COLLECTIONS ────────────────────────────────────────────────────────────

const PAYMENT_METHOD_LABELS = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer',
  card: 'Card',
  cheque: 'Cheque',
  other: 'Other',
};

const getCollections = async (ownerId, range, scope = {}) => {
  const owner = toObjId(ownerId);

  const [{ period, opening }, methodRows, customerPayRows, customerCreditRows] = await Promise.all([
    sumBalances(ownerId, range.start, range.end, scope),
    Transaction.aggregate([
      { $match: { owner, ...scope, type: 'payment', transactionDate: { $gte: range.start, $lte: range.end } } },
      {
        $group: {
          _id: '$paymentMethod',
          amount: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { amount: -1 } },
    ]),
    Transaction.aggregate([
      { $match: { owner, ...scope, type: 'payment', transactionDate: { $gte: range.start, $lte: range.end } } },
      { $group: { _id: '$customer', payments: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Transaction.aggregate([
      { $match: { owner, ...scope, type: 'credit', transactionDate: { $gte: range.start, $lte: range.end } } },
      { $group: { _id: '$customer', credit: { $sum: '$amount' } } },
    ]),
  ]);

  const periodCredit = round2(period.credit);
  const periodPayments = round2(period.payments);
  const outstandingAsOfEnd = outstandingFrom(opening.credit + period.credit, opening.payments + period.payments);

  const totalCollected = round2(methodRows.reduce((sum, m) => sum + m.amount, 0));

  // Only methods that genuinely exist in the data are returned — we never
  // invent "cash" or any other method that has no stored payment records.
  const methods = methodRows.map((m) => ({
    method: m._id || 'other',
    label: PAYMENT_METHOD_LABELS[m._id] || m._id || 'Other',
    amount: round2(m.amount),
    count: m.count,
    share: totalCollected > 0 ? round2((m.amount / totalCollected) * 100) : 0,
  }));

  const customerIds = [
    ...new Set([
      ...customerPayRows.map((r) => r._id.toString()),
      ...customerCreditRows.map((r) => r._id.toString()),
    ]),
  ];
  const customers = customerIds.length
    ? await Customer.find({ owner, ...scope, _id: { $in: customerIds } }).select('name phone').lean()
    : [];
  const nameById = new Map(customers.map((c) => [c._id.toString(), c]));
  const payById = new Map(customerPayRows.map((r) => [r._id.toString(), r]));
  const creditById = new Map(customerCreditRows.map((r) => [r._id.toString(), r]));

  const customerPerformance = customerIds
    .map((id) => {
      const cust = nameById.get(id);
      const credit = round2(creditById.get(id)?.credit || 0);
      const payments = round2(payById.get(id)?.payments || 0);
      return {
        _id: cust?._id || id,
        name: cust?.name || 'Customer',
        phone: cust?.phone || '',
        credit,
        payments,
        net: round2(credit - payments),
        transactions: payById.get(id)?.count || 0,
        creditToPaymentRatio: payments > 0 ? round2(credit / payments) : null,
      };
    })
    .filter((r) => r.credit > 0 || r.payments > 0)
    .sort((a, b) => b.payments - a.payments);

  return {
    methods,
    availableMethods: methods.map((m) => m.method),
    totalCollected,
    pendingAmount: round2(Math.max(0, outstandingAsOfEnd)),
    outstandingAsOfEnd,
    collectionPercentage: periodCredit > 0 ? round2((periodPayments / periodCredit) * 100) : 0,
    creditGiven: periodCredit,
    creditToPaymentRatio: periodPayments > 0 ? round2(periodCredit / periodPayments) : null,
    customerPerformance,
    hasCash: methods.some((m) => m.method === 'cash'),
    hasData: methods.length > 0 || periodCredit > 0,
  };
};

// ─── MONTHLY BUSINESS REPORT ────────────────────────────────────────────────

const computeMonthMetrics = async (ownerId, monthInfo, scope = {}) => {
  const owner = toObjId(ownerId);

  const [periodAgg, cumulativeAgg, newCustomers, dailyRows] = await Promise.all([
    Transaction.aggregate([
      { $match: { owner, ...scope, transactionDate: { $gte: monthInfo.start, $lte: monthInfo.end } } },
      { $group: { _id: null, ...BALANCE_GROUP } },
    ]),
    Transaction.aggregate([
      { $match: { owner, ...scope, transactionDate: { $lte: monthInfo.end } } },
      {
        $group: {
          _id: null,
          credit: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] } },
          payments: { $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$amount', 0] } },
        },
      },
    ]),
    Customer.countDocuments({ owner, ...scope, createdAt: { $gte: monthInfo.start, $lte: monthInfo.end } }),
    Transaction.aggregate([
      { $match: { owner, ...scope, type: 'payment', transactionDate: { $gte: monthInfo.start, $lte: monthInfo.end } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$transactionDate', timezone: IST_TIMEZONE } },
          amount: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { amount: -1 } },
      { $limit: 1 },
    ]),
  ]);

  const period = { ...EMPTY_TOTALS, ...(periodAgg[0] || {}) };
  const totalCredit = round2(period.credit);
  const totalPayments = round2(period.payments);
  const cumulative = cumulativeAgg[0] || { credit: 0, payments: 0 };
  const netOutstanding = outstandingFrom(cumulative.credit, cumulative.payments);

  const highestCollectionDay = dailyRows[0]
    ? { date: dailyRows[0]._id, label: dayLabel(dailyRows[0]._id), amount: round2(dailyRows[0].amount), count: dailyRows[0].count }
    : null;

  return {
    key: monthInfo.key,
    label: monthInfo.label,
    start: monthInfo.start.toISOString(),
    end: monthInfo.end.toISOString(),
    totalCredit,
    totalPayments,
    netOutstanding,
    netMovement: round2(totalCredit - totalPayments),
    newCustomers,
    transactions: period.transactions,
    creditTransactions: period.creditCount,
    paymentTransactions: period.paymentCount,
    highestCollectionDay,
    collectionRate: totalCredit > 0 ? round2((totalPayments / totalCredit) * 100) : 0,
    averageCollectionPerDay: 0, // filled below
  };
};

const getReport = async (ownerId, monthInfo, prevMonthInfo, scope = {}) => {
  const current = await computeMonthMetrics(ownerId, monthInfo, scope);
  current.averageCollectionPerDay = monthInfo.days
    ? round2(current.totalPayments / monthInfo.days)
    : 0;

  const previous = prevMonthInfo ? await computeMonthMetrics(ownerId, prevMonthInfo, scope) : null;
  if (previous) {
    previous.averageCollectionPerDay = prevMonthInfo.days
      ? round2(previous.totalPayments / prevMonthInfo.days)
      : 0;
  }

  const comparison = previous
    ? {
        previousMonth: { key: previous.key, label: previous.label },
        totalCredit: pctChange(current.totalCredit, previous.totalCredit),
        totalPayments: pctChange(current.totalPayments, previous.totalPayments),
        netOutstanding: pctChange(current.netOutstanding, previous.netOutstanding),
        newCustomers: pctChange(current.newCustomers, previous.newCustomers),
        transactions: pctChange(current.transactions, previous.transactions),
        collectionRate: pctChange(current.collectionRate, previous.collectionRate),
      }
    : {
        previousMonth: null,
        totalCredit: pctChange(current.totalCredit, 0),
        totalPayments: pctChange(current.totalPayments, 0),
        netOutstanding: pctChange(current.netOutstanding, 0),
        newCustomers: pctChange(current.newCustomers, 0),
        transactions: pctChange(current.transactions, 0),
        collectionRate: pctChange(current.collectionRate, 0),
      };

  return { report: current, previousReport: previous, comparison };
};

/** Distinct months that contain at least one transaction, newest first. */
const getAvailableMonths = async (ownerId, scope = {}) => {
  const owner = toObjId(ownerId);
  const rows = await Transaction.aggregate([
    { $match: { owner, ...scope } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$transactionDate', timezone: IST_TIMEZONE } },
        transactions: { $sum: 1 },
        credit: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] } },
        payments: { $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$amount', 0] } },
      },
    },
    { $sort: { _id: -1 } },
    { $limit: 60 },
  ]);

  const currentKey = istDateKey(new Date()).slice(0, 7);
  const keys = new Set(rows.map((r) => r._id));
  keys.add(currentKey);

  return [...keys]
    .sort()
    .reverse()
    .map((key) => ({
      key,
      label: monthLabel(key),
      transactions: rows.find((r) => r._id === key)?.transactions || 0,
      hasActivity: rows.some((r) => r._id === key && r.transactions > 0),
    }));
};
/**
 * Raw transaction rows inside the selected range with the customer populated
 * so CSV exports can include name/phone. Newest first, capped so a runaway
 * range can never build an unbounded response.
 */
const getTransactionRows = async (ownerId, range, scope = {}) => {
  const owner = toObjId(ownerId);
  return Transaction.find({
    owner,
    ...scope,
    transactionDate: { $gte: range.start, $lte: range.end },
  })
    .populate('customer', 'name phone')
    .sort({ transactionDate: -1, createdAt: -1 })
    .limit(5000)
    .lean();
};

module.exports = {
  getOverview,
  getMonthly,
  getDaily,
  getCustomers,
  getCollections,
  getReport,
  getAvailableMonths,
  getCashFlowForecast,
  getTransactionRows,
};