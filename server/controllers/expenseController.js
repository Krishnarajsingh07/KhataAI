const mongoose = require('mongoose');
const Expense = require('../models/Expense');
const Customer = require('../models/Customer');
const { businessFilter } = require('../middleware/businessScope');

const EXPENSE_TYPES = ['expense', 'refund'];
const EXPENSE_CATEGORIES = ['utilities', 'rent', 'salary', 'taxes', 'marketing', 'maintenance', 'other'];
const EXPENSE_PAYMENT_METHODS = ['cash', 'upi', 'bank_transfer', 'card', 'cheque'];

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Validate and normalise an expense request body.
 * Returns { errors: string[], payload: object }.
 */
const parseExpenseInput = (body = {}) => {
  const errors = [];
  const payload = {};

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!description) errors.push('Description is required.');
  else payload.description = description;

  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) errors.push('Amount must be a positive number.');
  else payload.amount = amount;

  const type = body.type === undefined || body.type === '' ? 'expense' : body.type;
  if (!EXPENSE_TYPES.includes(type)) errors.push('Invalid expense type.');
  else payload.type = type;

  const category = body.category === undefined || body.category === '' ? 'other' : body.category;
  if (!EXPENSE_CATEGORIES.includes(category)) errors.push('Invalid expense category.');
  else payload.category = category;

  const paymentMethod = body.paymentMethod === undefined || body.paymentMethod === '' ? 'cash' : body.paymentMethod;
  if (!EXPENSE_PAYMENT_METHODS.includes(paymentMethod)) errors.push('Invalid payment method.');
  else payload.paymentMethod = paymentMethod;

  if (body.notes !== undefined) payload.notes = String(body.notes);

  if (body.date !== undefined && body.date !== null && body.date !== '') {
    const parsedDate = new Date(body.date);
    if (Number.isNaN(parsedDate.getTime())) errors.push('Invalid date.');
    else payload.date = parsedDate;
  }

  const customerId = body.customerId;
  if (customerId) {
    if (!mongoose.Types.ObjectId.isValid(customerId)) errors.push('Invalid customer ID.');
    else payload.customerId = customerId;
  } else {
    payload.customerId = null;
  }

  return { errors, payload };
};

/**
 * Verify that a referenced customer exists and belongs to the authenticated user.
 * Returns null when valid, otherwise an { status, message } error descriptor.
 */
const assertCustomerOwner = async (customerId, userId, scope = {}) => {
  const customer = await Customer.findOne({ _id: customerId, owner: userId, ...scope });
  if (!customer) return { status: 404, message: 'Customer not found.' };
  return null;
};

/**
 * GET /api/expenses
 * List expenses for the authenticated user (paginated + filtered).
 */
const list = async (req, res) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 20, type, category, paymentMethod, customerId, startDate, endDate, search } = req.query;

    const filter = { userId, ...businessFilter(req) };

    if (type) filter.type = type;
    if (category) filter.category = category;
    if (paymentMethod) filter.paymentMethod = paymentMethod;
    if (customerId && mongoose.Types.ObjectId.isValid(customerId)) filter.customerId = customerId;

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    if (search && typeof search === 'string' && search.trim()) {
      filter.description = { $regex: escapeRegex(search.trim()), $options: 'i' };
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

    const [items, total] = await Promise.all([
      Expense.find(filter)
        .populate('customerId', 'name phone')
        .sort({ date: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Expense.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      expenses: items,
      currentPage: pageNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
      total,
    });
  } catch (err) {
    console.error('List expenses error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * POST /api/expenses
 * Create a new expense.
 */
const create = async (req, res) => {
  try {
    const userId = req.user._id;
    const { errors, payload } = parseExpenseInput(req.body);
    if (errors.length) {
      return res.status(400).json({ success: false, message: errors[0] });
    }

    if (payload.customerId) {
      const ownershipError = await assertCustomerOwner(payload.customerId, userId, businessFilter(req));
      if (ownershipError) {
        return res.status(ownershipError.status).json({ success: false, message: ownershipError.message });
      }
    }

    const expense = await Expense.create({ ...payload, userId, business: req.businessId || null });
    await expense.populate('customerId', 'name phone');

    return res.status(201).json({ success: true, message: 'Expense created successfully.', expense });
  } catch (err) {
    console.error('Create expense error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * GET /api/expenses/:id
 * Get a single expense owned by the authenticated user.
 */
const show = async (req, res) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense ID.' });
    }

    const expense = await Expense.findOne({ _id: id, userId, ...businessFilter(req) }).populate('customerId', 'name phone').lean();
    if (!expense) {
      return res.status(404).json({ success: false, message: 'Expense not found.' });
    }

    return res.status(200).json({ success: true, expense });
  } catch (err) {
    console.error('Get expense error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * PUT /api/expenses/:id
 * Update an existing expense.
 */
const update = async (req, res) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense ID.' });
    }

    const expense = await Expense.findOne({ _id: id, userId, ...businessFilter(req) });
    if (!expense) {
      return res.status(404).json({ success: false, message: 'Expense not found.' });
    }

    const { errors, payload } = parseExpenseInput(req.body);
    if (errors.length) {
      return res.status(400).json({ success: false, message: errors[0] });
    }

    if (payload.customerId) {
      const ownershipError = await assertCustomerOwner(payload.customerId, userId, businessFilter(req));
      if (ownershipError) {
        return res.status(ownershipError.status).json({ success: false, message: ownershipError.message });
      }
    }

    Object.assign(expense, payload);
    await expense.save();
    await expense.populate('customerId', 'name phone');

    return res.status(200).json({ success: true, message: 'Expense updated successfully.', expense });
  } catch (err) {
    console.error('Update expense error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

/**
 * DELETE /api/expenses/:id
 * Delete an expense owned by the authenticated user.
 */
const remove = async (req, res) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense ID.' });
    }

    const expense = await Expense.findOneAndDelete({ _id: id, userId, ...businessFilter(req) });
    if (!expense) {
      return res.status(404).json({ success: false, message: 'Expense not found.' });
    }

    return res.status(200).json({ success: true, message: 'Expense deleted successfully.' });
  } catch (err) {
    console.error('Delete expense error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Internal server error.' });
  }
};

module.exports = { list, create, show, update, remove };
