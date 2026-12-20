const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { TRANSACTION_TYPES, PAYMENT_METHODS } = require('../models/Transaction');
const { businessFilter } = require('../middleware/businessScope');
const { createPaymentReceivedNotification } = require('../services/notificationService');
const { reconcileCustomerRemindersAfterBalanceChange } = require('../services/reminderService');
const { DAY_MS, istStartOfDay, istEndOfDay } = require('../utils/analyticsDate');

// ─── Helpers ───────────────────────────────────────────────────────────────

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected. Please try again later.' });
    return false;
  }
  return true;
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const transactionPayload = (t) => ({
  _id: t._id,
  customer: t.customer && typeof t.customer === 'object' && t.customer._id
    ? { _id: t.customer._id, name: t.customer.name, phone: t.customer.phone }
    : t.customer,
  owner: t.owner,
  type: t.type,
  amount: t.amount,
  description: t.description,
  transactionDate: t.transactionDate,
  paymentMethod: t.paymentMethod,
  notes: t.notes,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

const assertCustomerOwner = async (customerId, userId, res, scope = {}) => {
  if (!mongoose.Types.ObjectId.isValid(customerId)) {
    res.status(400).json({ success: false, message: 'Invalid customer ID.' });
    return null;
  }
  const customer = await Customer.findOne({ _id: customerId, owner: userId, ...scope });
  if (!customer) {
    res.status(404).json({ success: false, message: 'Customer not found.' });
    return null;
  }
  return customer;
};

const assertTransactionOwner = async (transactionId, userId, res, scope = {}) => {
  if (!mongoose.Types.ObjectId.isValid(transactionId)) {
    res.status(400).json({ success: false, message: 'Invalid transaction ID.' });
    return null;
  }
  const transaction = await Transaction.findOne({ _id: transactionId, owner: userId, ...scope });
  if (!transaction) {
    res.status(404).json({ success: false, message: 'Transaction not found.' });
    return null;
  }
  return transaction;
};

const computeBalanceSummary = async (matchQuery) => {
  const [agg] = await Transaction.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: null,
        totalCredit: {
          $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] },
        },
        totalPayments: {
          $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$amount', 0] },
        },
        totalPurchases: {
          $sum: { $cond: [{ $eq: ['$type', 'purchase'] }, '$amount', 0] },
        },
        totalAdjustments: {
          $sum: { $cond: [{ $eq: ['$type', 'adjustment'] }, '$amount', 0] },
        },
        totalTransactions: { $sum: 1 },
      },
    },
  ]);

  const totalCredit = round2(agg?.totalCredit || 0);
  const totalPayments = round2(agg?.totalPayments || 0);
  const totalPurchases = round2(agg?.totalPurchases || 0);
  const totalAdjustments = round2(agg?.totalAdjustments || 0);
  const outstandingBalance = round2(totalCredit - totalPayments);

  return {
    totalCredit,
    totalPayments,
    totalPurchases,
    totalAdjustments,
    outstandingBalance,
    balanceStatus:
      outstandingBalance > 0 ? 'owes' : outstandingBalance < 0 ? 'advance' : 'settled',
    totalTransactions: agg?.totalTransactions || 0,
  };
};

const parseTransactionInput = (body, { isUpdate = false } = {}) => {
  const safeBody = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const data = {};

  const rawCustomerId = safeBody.customerId !== undefined ? safeBody.customerId : safeBody.customer;
  if (!isUpdate || rawCustomerId !== undefined) {
    if (typeof rawCustomerId !== 'string' || !rawCustomerId.trim()) {
      return { error: 'Customer is required.' };
    }
    data.customer = rawCustomerId.trim();
  }

  if (!isUpdate || safeBody.type !== undefined) {
    if (typeof safeBody.type !== 'string' || !TRANSACTION_TYPES.includes(safeBody.type)) {
      return {
        error: `Transaction type must be one of: ${TRANSACTION_TYPES.join(', ')}.`,
      };
    }
    data.type = safeBody.type;
  }

  if (!isUpdate || safeBody.amount !== undefined) {
    const rawAmount = safeBody.amount;
    if (
      rawAmount === undefined ||
      rawAmount === null ||
      rawAmount === '' ||
      typeof rawAmount === 'boolean' ||
      typeof rawAmount === 'object'
    ) {
      return { error: 'Amount must be a positive number.' };
    }
    const parsed = Number(rawAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return { error: 'Amount must be greater than 0.' };
    }
    data.amount = round2(parsed);
  }

  if (safeBody.transactionDate !== undefined && safeBody.transactionDate !== '') {
    const parsedDate = new Date(safeBody.transactionDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return { error: 'Please enter a valid transaction date.' };
    }
    data.transactionDate = parsedDate;
  } else if (!isUpdate) {
    data.transactionDate = new Date();
  }

  if (safeBody.paymentMethod !== undefined && safeBody.paymentMethod !== '') {
    if (
      typeof safeBody.paymentMethod !== 'string' ||
      !PAYMENT_METHODS.includes(safeBody.paymentMethod)
    ) {
      return { error: `Payment method must be one of: ${PAYMENT_METHODS.join(', ')}.` };
    }
    data.paymentMethod = safeBody.paymentMethod;
  } else if (!isUpdate) {
    data.paymentMethod = 'cash';
  }

  for (const textField of ['description', 'notes']) {
    if (safeBody[textField] !== undefined) {
      if (typeof safeBody[textField] !== 'string') {
        return { error: `Invalid value for ${textField}.` };
      }
      data[textField] = safeBody[textField].trim();
    } else if (!isUpdate) {
      data[textField] = '';
    }
  }

  return { data };
};

const SORT_MAP = {
  newest: { transactionDate: -1, createdAt: -1 },
  oldest: { transactionDate: 1, createdAt: 1 },
  amount_high: { amount: -1, transactionDate: -1 },
  amount_low: { amount: 1, transactionDate: -1 },
};

const parseDateBoundary = (value, endOfDay = false) => {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const dt = new Date(`${raw}T00:00:00+05:30`);
    return Number.isNaN(dt.getTime()) ? null : endOfDay ? istEndOfDay(dt) : istStartOfDay(dt);
  }
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return null;
  return endOfDay ? istEndOfDay(dt) : istStartOfDay(dt);
};

const buildDateCondition = ({ startDate, endDate, dateRange }) => {
  const range = {};
  if (startDate) {
    const s = parseDateBoundary(startDate, false);
    if (s) range.$gte = s;
  }
  if (endDate) {
    const e = parseDateBoundary(endDate, true);
    if (e) range.$lte = e;
  }
  if (!startDate && !endDate && dateRange && dateRange !== 'all') {
    const now = new Date();
    if (dateRange === 'today') {
      range.$gte = istStartOfDay(now);
      range.$lte = istEndOfDay(now);
    } else if (dateRange === '7d') {
      range.$gte = istStartOfDay(new Date(now.getTime() - 6 * DAY_MS));
    } else if (dateRange === '30d') {
      range.$gte = istStartOfDay(new Date(now.getTime() - 29 * DAY_MS));
    }
  }
  return Object.keys(range).length > 0 ? range : null;
};

// ─── POST /api/transactions ────────────────────────────────────────────────
const createTransaction = async (req, res) => {
  try {
    const { data, error } = parseTransactionInput(req.body, { isUpdate: false });
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    if (!checkDB(res)) return;

    const customer = await assertCustomerOwner(data.customer, req.user._id, res, businessFilter(req));
    if (!customer) return;

    const created = await Transaction.create({
      ...data,
      customer: customer._id,
      owner: req.user._id,
      business: req.businessId || null,
    });

    if (created.type === 'payment') {
      await createPaymentReceivedNotification({
        owner: req.user._id,
        customer,
        transaction: created,
      });
    }
    await reconcileCustomerRemindersAfterBalanceChange(req.user._id, customer._id);

    await created.populate('customer', 'name phone');

    return res.status(201).json({
      success: true,
      message: 'Transaction recorded successfully.',
      transaction: transactionPayload(created),
    });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const message = Object.values(err.errors).map((e) => e.message).join('. ');
      return res.status(400).json({ success: false, message });
    }
    if (err.name === 'CastError') {
      return res.status(400).json({ success: false, message: 'Invalid ID.' });
    }
    console.error('createTransaction error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/transactions ─────────────────────────────────────────────────
const getTransactions = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const {
      search,
      customerId,
      customer,
      type = 'all',
      paymentMethod = 'all',
      startDate,
      endDate,
      dateRange = 'all',
      sort = 'newest',
    } = req.query;

    const targetCustomerId = customerId || customer;
    const scope = businessFilter(req);
    const conditions = [{ owner: req.user._id, ...scope }];

    if (targetCustomerId) {
      const ownedCustomer = await assertCustomerOwner(targetCustomerId, req.user._id, res, scope);
      if (!ownedCustomer) return;
      conditions.push({ customer: ownedCustomer._id });
    }

    if (type && type !== 'all') {
      if (!TRANSACTION_TYPES.includes(type)) {
        return res.status(400).json({ success: false, message: 'Invalid transaction type filter.' });
      }
      conditions.push({ type });
    }

    if (paymentMethod && paymentMethod !== 'all') {
      if (!PAYMENT_METHODS.includes(paymentMethod)) {
        return res.status(400).json({ success: false, message: 'Invalid payment method filter.' });
      }
      conditions.push({ paymentMethod });
    }

    const dateCond = buildDateCondition({ startDate, endDate, dateRange });
    if (dateCond) {
      conditions.push({ transactionDate: dateCond });
    }

    if (search?.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), 'i');
      const matchingCustomers = await Customer.find({
        owner: req.user._id,
        ...scope,
        $or: [{ name: regex }, { phone: regex }],
      }).select('_id');
      const customerIds = matchingCustomers.map((c) => c._id);

      const searchOr = [{ description: regex }, { notes: regex }];
      if (customerIds.length > 0) {
        searchOr.push({ customer: { $in: customerIds } });
      }
      conditions.push({ $or: searchOr });
    }

    const query = conditions.length === 1 ? conditions[0] : { $and: conditions };
    const sortSpec = SORT_MAP[sort] || SORT_MAP.newest;

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));

    const listQuery = Transaction.find(query)
      .populate('customer', 'name phone')
      .sort(sortSpec);

    if (hasPagination) {
      listQuery.skip((page - 1) * limit).limit(limit);
    }

    const [transactions, total, summary] = await Promise.all([
      listQuery,
      Transaction.countDocuments(query),
      computeBalanceSummary(query),
    ]);

    const effectiveLimit = hasPagination ? limit : transactions.length || 10;
    const totalPages = hasPagination ? Math.max(1, Math.ceil(total / limit)) : 1;

    return res.status(200).json({
      success: true,
      count: transactions.length,
      total,
      page: hasPagination ? page : 1,
      limit: effectiveLimit,
      totalPages,
      summary,
      transactions: transactions.map(transactionPayload),
    });
  } catch (err) {
    console.error('getTransactions error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/transactions/summary ─────────────────────────────────────────
const getTransactionSummary = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const ownerMatch = { owner: req.user._id, ...businessFilter(req) };

    const [summary, totalCustomers, recentTransactions, customerBalances] = await Promise.all([
      computeBalanceSummary(ownerMatch),
      Customer.countDocuments(ownerMatch),
      Transaction.find(ownerMatch)
        .populate('customer', 'name phone')
        .sort({ transactionDate: -1, createdAt: -1 })
        .limit(5),
      Transaction.aggregate([
        { $match: ownerMatch },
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
            lastTransactionDate: { $max: '$transactionDate' },
          },
        },
        {
          $lookup: {
            from: 'customers',
            localField: '_id',
            foreignField: '_id',
            as: 'customerDoc',
          },
        },
        { $unwind: '$customerDoc' },
        {
          $project: {
            _id: '$customerDoc._id',
            name: '$customerDoc.name',
            phone: '$customerDoc.phone',
            totalCredit: { $round: ['$totalCredit', 2] },
            totalPayments: { $round: ['$totalPayments', 2] },
            outstandingBalance: {
              $round: [{ $subtract: ['$totalCredit', '$totalPayments'] }, 2],
            },
            transactionCount: 1,
            lastTransactionDate: 1,
          },
        },
        { $sort: { outstandingBalance: -1, lastTransactionDate: -1 } },
      ]),
    ]);

    return res.status(200).json({
      success: true,
      summary: {
        ...summary,
        totalCustomers,
      },
      customerBalances,
      recentTransactions: recentTransactions.map(transactionPayload),
    });
  } catch (err) {
    console.error('getTransactionSummary error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/transactions/customer/:customerId ────────────────────────────
const getCustomerTransactions = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const customer = await assertCustomerOwner(req.params.customerId, req.user._id, res, businessFilter(req));
    if (!customer) return;

    const { type = 'all', search, startDate, endDate, sort = 'newest' } = req.query;
    const baseMatch = { owner: req.user._id, customer: customer._id, ...businessFilter(req) };
    const conditions = [baseMatch];

    if (type && type !== 'all') {
      if (!TRANSACTION_TYPES.includes(type)) {
        return res.status(400).json({ success: false, message: 'Invalid transaction type filter.' });
      }
      conditions.push({ type });
    }

    const dateCond = buildDateCondition({ startDate, endDate });
    if (dateCond) {
      conditions.push({ transactionDate: dateCond });
    }

    if (search?.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), 'i');
      conditions.push({ $or: [{ description: regex }, { notes: regex }] });
    }

    const query = conditions.length === 1 ? conditions[0] : { $and: conditions };
    const sortSpec = SORT_MAP[sort] || SORT_MAP.newest;

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));

    const listQuery = Transaction.find(query).populate('customer', 'name phone').sort(sortSpec);
    if (hasPagination) {
      listQuery.skip((page - 1) * limit).limit(limit);
    }

    const [transactions, total, summary, latestDoc] = await Promise.all([
      listQuery,
      Transaction.countDocuments(query),
      computeBalanceSummary(baseMatch),
      Transaction.findOne(baseMatch)
        .populate('customer', 'name phone')
        .sort({ transactionDate: -1, createdAt: -1 }),
    ]);

    const effectiveLimit = hasPagination ? limit : transactions.length || 10;
    const totalPages = hasPagination ? Math.max(1, Math.ceil(total / limit)) : 1;

    return res.status(200).json({
      success: true,
      customer: {
        _id: customer._id,
        name: customer.name,
        phone: customer.phone,
      },
      summary,
      latestTransaction: latestDoc ? transactionPayload(latestDoc) : null,
      count: transactions.length,
      total,
      page: hasPagination ? page : 1,
      limit: effectiveLimit,
      totalPages,
      transactions: transactions.map(transactionPayload),
    });
  } catch (err) {
    console.error('getCustomerTransactions error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/transactions/:id ─────────────────────────────────────────────
const getTransactionById = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const transaction = await assertTransactionOwner(req.params.id, req.user._id, res, businessFilter(req));
    if (!transaction) return;

    await transaction.populate('customer', 'name phone');

    return res.status(200).json({
      success: true,
      transaction: transactionPayload(transaction),
    });
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ success: false, message: 'Invalid transaction ID.' });
    }
    console.error('getTransactionById error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── PUT /api/transactions/:id ─────────────────────────────────────────────
const updateTransaction = async (req, res) => {
  try {
    const { data, error } = parseTransactionInput(req.body, { isUpdate: true });
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    if (!checkDB(res)) return;

    const transaction = await assertTransactionOwner(req.params.id, req.user._id, res, businessFilter(req));
    if (!transaction) return;

    const previousCustomerId = transaction.customer;

    if (data.customer) {
      const customer = await assertCustomerOwner(data.customer, req.user._id, res, businessFilter(req));
      if (!customer) return;
      data.customer = customer._id;
    }

    Object.assign(transaction, data);
    await transaction.save();
    await reconcileCustomerRemindersAfterBalanceChange(req.user._id, transaction.customer);
    if (previousCustomerId.toString() !== transaction.customer.toString()) {
      await reconcileCustomerRemindersAfterBalanceChange(req.user._id, previousCustomerId);
    }
    await transaction.populate('customer', 'name phone');

    return res.status(200).json({
      success: true,
      message: 'Transaction updated successfully.',
      transaction: transactionPayload(transaction),
    });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const message = Object.values(err.errors).map((e) => e.message).join('. ');
      return res.status(400).json({ success: false, message });
    }
    if (err.name === 'CastError') {
      return res.status(400).json({ success: false, message: 'Invalid transaction ID.' });
    }
    console.error('updateTransaction error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── DELETE /api/transactions/:id ──────────────────────────────────────────
const deleteTransaction = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const transaction = await assertTransactionOwner(req.params.id, req.user._id, res, businessFilter(req));
    if (!transaction) return;

    const targetCustomerId = transaction.customer;
    await transaction.deleteOne();
    await reconcileCustomerRemindersAfterBalanceChange(req.user._id, targetCustomerId);

    return res.status(200).json({
      success: true,
      message: 'Transaction deleted successfully.',
    });
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ success: false, message: 'Invalid transaction ID.' });
    }
    console.error('deleteTransaction error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

const getNumbers = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const ownerMatch = { owner: req.user._id, ...businessFilter(req) };

    const rows = await Transaction.aggregate([
      { $match: ownerMatch },
      {
        $group: {
          _id: '$customer',
          totalCredit: {
            $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] },
          },
          totalPayments: {
            $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$amount', 0] },
          },
        },
      },
      {
        $project: {
          _id: 1,
          outstandingBalance: { $round: [{ $subtract: ['$totalCredit', '$totalPayments'] }, 2] },
        },
      },
    ]);

    let totalToReceive = 0;
    let advanceHeld = 0;

    for (const row of rows) {
      const bal = row.outstandingBalance || 0;
      if (bal > 0) {
        totalToReceive = round2(totalToReceive + bal);
      } else if (bal < 0) {
        advanceHeld = round2(advanceHeld + Math.abs(bal));
      }
    }

    totalToReceive = round2(totalToReceive);
    advanceHeld = round2(advanceHeld);
    const netPosition = round2(totalToReceive - advanceHeld);

    return res.status(200).json({
      success: true,
      numbers: {
        totalToReceive,
        advanceHeld,
        netPosition,
        customerCount: rows.length,
      },
    });
  } catch (err) {
    console.error('getNumbers error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

module.exports = {
  createTransaction,
  getTransactions,
  getTransactionSummary,
  getCustomerTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
  buildDateCondition,
  getNumbers,
};
