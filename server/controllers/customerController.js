const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Notification = require('../models/Notification');
const Reminder = require('../models/Reminder');
const Transaction = require('../models/Transaction');
const { businessFilter } = require('../middleware/businessScope');
const { DAY_MS, istStartOfDay } = require('../utils/analyticsDate');

const ACTIVE_REMINDER_STATUSES = ['pending', 'scheduled', 'sent'];
const BALANCE_FILTERS = new Set(['pending_payments', 'overdue', 'settled', 'advance']);
const BALANCE_SORTS = new Set(['balance_desc', 'balance_asc']);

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

const customerPayload = (c, balanceInfo) => ({
  _id: c._id,
  owner: c.owner,
  ownerId: c.owner,
  business: c.business || null,
  businessId: c.business || null,
  name: c.name,
  phone: c.phone,
  email: c.email,
  address: c.address,
  notes: c.notes,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
  ...(balanceInfo
    ? {
        totalCredit: balanceInfo.totalCredit,
        totalPayments: balanceInfo.totalPayments,
        outstandingBalance: balanceInfo.outstandingBalance,
        transactionCount: balanceInfo.transactionCount,
      }
    : {
        totalCredit: 0,
        totalPayments: 0,
        outstandingBalance: 0,
        transactionCount: 0,
      }),
});

const getBalancesByCustomerIds = async (ownerId, customerIds, scope = {}) => {
  if (!customerIds.length) return new Map();
  const rows = await Transaction.aggregate([
    { $match: { owner: ownerId, ...scope, customer: { $in: customerIds } } },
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

// Validate and sanitize incoming customer payload. Returns { data } or { error }.
const parseCustomerInput = (body, { isUpdate = false } = {}) => {
  const safeBody = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const fields = ['name', 'phone', 'email', 'address', 'notes'];
  for (const field of fields) {
    const val = safeBody[field];
    if (val !== undefined && val !== null && typeof val !== 'string') {
      return { error: `Invalid value for ${field}.` };
    }
  }

  const data = {};

  if (!isUpdate || safeBody.name !== undefined) {
    const name = typeof safeBody.name === 'string' ? safeBody.name.trim() : '';
    if (!name) return { error: 'Customer name is required.' };
    data.name = name;
  }

  if (safeBody.phone !== undefined) {
    const phone = typeof safeBody.phone === 'string' ? safeBody.phone.trim() : '';
    if (phone && !/^[6-9]\d{9}$/.test(phone)) {
      return {
        error: 'Phone number must be a valid 10-digit Indian mobile number (digits only, starting with 6-9).',
      };
    }
    data.phone = phone;
  } else if (!isUpdate) {
    data.phone = '';
  }

  if (safeBody.email !== undefined) {
    const email = typeof safeBody.email === 'string' ? safeBody.email.trim().toLowerCase() : '';
    if (email && !/^\S+@\S+\.\S+$/.test(email)) {
      return { error: 'Please enter a valid email address.' };
    }
    data.email = email;
  } else if (!isUpdate) {
    data.email = '';
  }

  if (safeBody.address !== undefined) {
    data.address = typeof safeBody.address === 'string' ? safeBody.address.trim() : '';
  } else if (!isUpdate) {
    data.address = '';
  }

  if (safeBody.notes !== undefined) {
    data.notes = typeof safeBody.notes === 'string' ? safeBody.notes.trim() : '';
  } else if (!isUpdate) {
    data.notes = '';
  }

  return { data };
};

// Guard: ensure the customer belongs to the authenticated user AND the selected
// business. Scoping by owner + business means a customer that belongs to another
// business is reported as "not found" (never leaked), which is what rejects
// unauthorized cross-business access.
const assertOwner = async (customerId, userId, res, scope = {}) => {
  const customer = await Customer.findOne({ _id: customerId, owner: userId, ...scope });
  if (!customer) {
    if (scope.business) {
      const owned = await Customer.findOne({ _id: customerId, owner: userId }).select('business');
      if (owned && String(owned.business || '') !== String(scope.business)) {
        res.status(403).json({
          success: false,
          message: 'Access denied. This customer belongs to another business.',
        });
        return null;
      }
    }
    res.status(404).json({ success: false, message: 'Customer not found.' });
    return null;
  }
  return customer;
};

const SORT_MAP = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  name_asc: { name: 1, createdAt: -1 },
  name_desc: { name: -1, createdAt: -1 },
};

const buildCustomerFilter = (ownerId, { search, filter, dateRange }, scope = {}) => {
  const conditions = [{ owner: ownerId, ...scope }];

  if (search?.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    conditions.push({ $or: [{ name: regex }, { phone: regex }, { email: regex }] });
  }

  if (filter === 'with_email') {
    conditions.push({ email: { $ne: '' } });
  } else if (filter === 'missing_email') {
    conditions.push({ $or: [{ email: '' }, { email: { $exists: false } }] });
  } else if (filter === 'with_phone') {
    conditions.push({ phone: { $ne: '' } });
  } else if (filter === 'missing_phone') {
    conditions.push({ $or: [{ phone: '' }, { phone: { $exists: false } }] });
  } else if (filter === 'with_address') {
    conditions.push({ address: { $ne: '' } });
  } else if (filter === 'with_notes') {
    conditions.push({ notes: { $ne: '' } });
  }

  if (dateRange === 'today') {
    conditions.push({ createdAt: { $gte: istStartOfDay(new Date()) } });
  } else if (dateRange === '7d') {
    conditions.push({ createdAt: { $gte: istStartOfDay(new Date(Date.now() - 6 * DAY_MS)) } });
  } else if (dateRange === '30d') {
    conditions.push({ createdAt: { $gte: istStartOfDay(new Date(Date.now() - 29 * DAY_MS)) } });
  }

  return conditions.length === 1 ? conditions[0] : { $and: conditions };
};

const applyCustomerBalanceFilterAndSort = ({
  customers,
  balancesMap,
  overdueCustomerIds = new Set(),
  filter = 'all',
  sort = 'newest',
}) => {
  const zeroBal = {
    totalCredit: 0,
    totalPayments: 0,
    outstandingBalance: 0,
    transactionCount: 0,
  };

  let paired = customers.map((doc) => ({
    doc,
    balanceInfo: balancesMap.get(String(doc._id)) || zeroBal,
  }));

  if (filter === 'pending_payments') {
    paired = paired.filter((item) => item.balanceInfo.outstandingBalance > 0);
  } else if (filter === 'overdue') {
    paired = paired.filter(
      (item) =>
        item.balanceInfo.outstandingBalance > 0 && overdueCustomerIds.has(String(item.doc._id))
    );
  } else if (filter === 'settled') {
    paired = paired.filter((item) => item.balanceInfo.outstandingBalance === 0);
  } else if (filter === 'advance') {
    paired = paired.filter((item) => item.balanceInfo.outstandingBalance < 0);
  }

  if (sort === 'balance_desc') {
    paired.sort(
      (a, b) =>
        b.balanceInfo.outstandingBalance - a.balanceInfo.outstandingBalance ||
        new Date(b.doc.createdAt) - new Date(a.doc.createdAt)
    );
  } else if (sort === 'balance_asc') {
    paired.sort(
      (a, b) =>
        a.balanceInfo.outstandingBalance - b.balanceInfo.outstandingBalance ||
        new Date(b.doc.createdAt) - new Date(a.doc.createdAt)
    );
  }

  return paired;
};

// ─── POST /api/customers ───────────────────────────────────────────────────
const createCustomer = async (req, res) => {
  try {
    const { data, error } = parseCustomerInput(req.body, { isUpdate: false });
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    if (!checkDB(res)) return;

    if (!req.businessId) {
      return res.status(400).json({ success: false, message: 'Select a business to add a customer.' });
    }

    const customer = await Customer.create({
      owner: req.user._id, // Always from JWT, never from body
      business: req.businessId,
      ...data,
    });

    return res.status(201).json({
      success: true,
      message: 'Customer added successfully.',
      customer: customerPayload(customer),
    });
  } catch (err) {
    // Duplicate phone for this owner
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A customer with this phone number already exists in this business.',
      });
    }
    // Mongoose validation errors
    if (err.name === 'ValidationError') {
      const message = Object.values(err.errors).map((e) => e.message).join('. ');
      return res.status(400).json({ success: false, message });
    }
    console.error('createCustomer error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/customers ────────────────────────────────────────────────────
const getCustomers = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const { search, filter = 'all', dateRange = 'all', sort = 'newest' } = req.query;
    const scope = businessFilter(req);
    const query = buildCustomerFilter(req.user._id, { search, filter, dateRange }, scope);
    const sortSpec = SORT_MAP[sort] || SORT_MAP.newest;

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const needsBalanceStage = BALANCE_FILTERS.has(filter) || BALANCE_SORTS.has(sort);
    const todayStartIST = istStartOfDay(new Date());

    const [statsAgg, pendingAgg, overdueReminderCustIds] = await Promise.all([
      Customer.aggregate([
        { $match: { owner: req.user._id, ...scope } },
        {
          $group: {
            _id: null,
            totalAll: { $sum: 1 },
            withEmail: { $sum: { $cond: [{ $ne: [{ $ifNull: ['$email', ''] }, ''] }, 1, 0] } },
            withAddress: { $sum: { $cond: [{ $ne: [{ $ifNull: ['$address', ''] }, ''] }, 1, 0] } },
            withNotes: { $sum: { $cond: [{ $ne: [{ $ifNull: ['$notes', ''] }, ''] }, 1, 0] } },
            recent30d: { $sum: { $cond: [{ $gte: ['$createdAt', thirtyDaysAgo] }, 1, 0] } },
          },
        },
      ]),
      Transaction.aggregate([
        { $match: { owner: req.user._id, ...scope } },
        {
          $group: {
            _id: '$customer',
            totalCredit: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] } },
            totalPayments: { $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$amount', 0] } },
          },
        },
        {
          $project: {
            outstandingBalance: { $round: [{ $subtract: ['$totalCredit', '$totalPayments'] }, 2] },
          },
        },
        { $match: { outstandingBalance: { $gt: 0 } } },
      ]),
      Reminder.find({
        owner: req.user._id,
        status: { $in: ACTIVE_REMINDER_STATUSES },
        dueDate: { $lt: todayStartIST },
      }).distinct('customer'),
    ]);

    const pendingIdSet = new Set(pendingAgg.map((row) => String(row._id)));
    const overdueCustomerIds = new Set(
      overdueReminderCustIds.map((id) => String(id)).filter((id) => pendingIdSet.has(id))
    );
    const pendingPaymentsCount = pendingAgg.length;
    const totalOutstandingAmount = round2(
      pendingAgg.reduce((sum, row) => sum + (row.outstandingBalance || 0), 0)
    );
    const overdueAccountsCount = overdueCustomerIds.size;

    let total = 0;
    let payloadCustomers = [];

    if (needsBalanceStage) {
      const matchedCustomers = await Customer.find(query).sort(sortSpec);
      const balancesMap = await getBalancesByCustomerIds(
        req.user._id,
        matchedCustomers.map((c) => c._id),
        scope
      );
      const paired = applyCustomerBalanceFilterAndSort({
        customers: matchedCustomers,
        balancesMap,
        overdueCustomerIds,
        filter,
        sort,
      });
      total = paired.length;
      const sliced = hasPagination
        ? paired.slice((page - 1) * limit, page * limit)
        : paired;
      payloadCustomers = sliced.map(({ doc, balanceInfo }) => customerPayload(doc, balanceInfo));
    } else {
      const listQuery = Customer.find(query).sort(sortSpec);
      if (hasPagination) {
        listQuery.skip((page - 1) * limit).limit(limit);
      }
      const [customers, matchedCount] = await Promise.all([
        listQuery,
        Customer.countDocuments(query),
      ]);
      total = matchedCount;
      const balancesMap = await getBalancesByCustomerIds(
        req.user._id,
        customers.map((c) => c._id),
        scope
      );
      payloadCustomers = customers.map((c) => customerPayload(c, balancesMap.get(c._id.toString())));
    }

    const stats = statsAgg[0]
      ? {
          totalAll: statsAgg[0].totalAll,
          withEmail: statsAgg[0].withEmail,
          withAddress: statsAgg[0].withAddress,
          withNotes: statsAgg[0].withNotes,
          recent30d: statsAgg[0].recent30d,
          pendingPaymentsCount,
          totalOutstandingAmount,
          overdueAccountsCount,
        }
      : {
          totalAll: 0,
          withEmail: 0,
          withAddress: 0,
          withNotes: 0,
          recent30d: 0,
          pendingPaymentsCount,
          totalOutstandingAmount,
          overdueAccountsCount,
        };

    const effectiveLimit = hasPagination ? limit : payloadCustomers.length || 10;
    const totalPages = hasPagination ? Math.max(1, Math.ceil(total / limit)) : 1;

    return res.status(200).json({
      success: true,
      count: payloadCustomers.length,
      total,
      page: hasPagination ? page : 1,
      limit: effectiveLimit,
      totalPages,
      stats,
      customers: payloadCustomers,
    });
  } catch (err) {
    console.error('getCustomers error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── GET /api/customers/:id ────────────────────────────────────────────────
const getCustomerById = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const customer = await assertOwner(req.params.id, req.user._id, res, businessFilter(req));
    if (!customer) return;

    const balancesMap = await getBalancesByCustomerIds(req.user._id, [customer._id], businessFilter(req));

    return res.status(200).json({
      success: true,
      customer: customerPayload(customer, balancesMap.get(customer._id.toString())),
    });
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ success: false, message: 'Invalid customer ID.' });
    }
    console.error('getCustomerById error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── PUT /api/customers/:id ────────────────────────────────────────────────
const updateCustomer = async (req, res) => {
  try {
    const { data, error } = parseCustomerInput(req.body, { isUpdate: true });
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    if (!checkDB(res)) return;

    const customer = await assertOwner(req.params.id, req.user._id, res, businessFilter(req));
    if (!customer) return;

    Object.assign(customer, data);
    await customer.save();

    return res.status(200).json({
      success: true,
      message: 'Customer updated successfully.',
      customer: customerPayload(customer),
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A customer with this phone number already exists in this business.',
      });
    }
    if (err.name === 'ValidationError') {
      const message = Object.values(err.errors).map((e) => e.message).join('. ');
      return res.status(400).json({ success: false, message });
    }
    if (err.name === 'CastError') {
      return res.status(400).json({ success: false, message: 'Invalid customer ID.' });
    }
    console.error('updateCustomer error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

// ─── DELETE /api/customers/:id ─────────────────────────────────────────────
const deleteCustomer = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const customer = await assertOwner(req.params.id, req.user._id, res, businessFilter(req));
    if (!customer) return;

    await Promise.all([
      Transaction.deleteMany({ owner: req.user._id, customer: customer._id, ...businessFilter(req) }),
      Reminder.deleteMany({ owner: req.user._id, customer: customer._id }),
      Notification.deleteMany({ owner: req.user._id, customer: customer._id }),
      customer.deleteOne(),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Customer deleted successfully.',
    });
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ success: false, message: 'Invalid customer ID.' });
    }
    console.error('deleteCustomer error:', err.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

module.exports = {
  createCustomer,
  getCustomers,
  getCustomerById,
  updateCustomer,
  deleteCustomer,
  applyCustomerBalanceFilterAndSort,
};
