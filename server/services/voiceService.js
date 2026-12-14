const mongoose = require('mongoose');
const PendingAction = require('../models/PendingAction');
const Transaction = require('../models/Transaction');
const Customer = require('../models/Customer');
const { createPaymentReceivedNotification } = require('./notificationService');
const { reconcileCustomerRemindersAfterBalanceChange } = require('./reminderService');
const nlu = require('./assistant/nlu');
const assistantTools = require('./assistant/assistantTools');

const PENDING_ACTION_TTL_MS = 10 * 60 * 1000; // 10 minutes

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const checkDB = () => mongoose.connection.readyState === 1;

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

const assertCustomerOwner = async (customerId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(customerId)) {
    const err = new Error('Invalid customer ID.');
    err.statusCode = 400;
    throw err;
  }
  const customer = await Customer.findById(customerId);
  if (!customer) {
    const err = new Error('Customer not found.');
    err.statusCode = 404;
    throw err;
  }
  if (customer.owner.toString() !== userId.toString()) {
    const err = new Error('Access denied.');
    err.statusCode = 403;
    throw err;
  }
  return customer;
};

/**
 * Parses voice transcription for transaction commands.
 * Returns { isTransaction: true, type, amount, customerName, ... }
 * or { isTransaction: false, intent } for questions.
 */
const parseVoiceTransaction = (transcription, customers) => {
  const normalized = nlu.normalize(transcription);
  const language = nlu.detectLanguage(transcription, normalized);
  const intent = nlu.detectIntent({ normalized, hasCustomer: false, range: { key: '' } });

  const isCredit = /credit|udhar|udhaar|दिया|उधार|जोड़|add/i.test(normalized);
  const isPayment = /payment|पेमेंट|मिला|मिले|received|पासून|થી/i.test(normalized);

  const isTransaction = isCredit || isPayment;

  if (!isTransaction) {
    return { isTransaction: false, intent, language, normalized };
  }

  const type = isCredit ? 'credit' : 'payment';

  const amountMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:rupaye|rupees?|₹|रुपये|રૂપિયા|रुपया)?/);
  const amount = amountMatch ? round2(parseFloat(amountMatch[1])) : null;

  let customerName = normalized
    .replace(/(\d+(?:\.\d+)?)\s*(?:rupaye|rupees?|₹|रुपये|રૂપિયા|रुपया)?/g, ' ')
    .replace(/\b(credit|payment|do|doo|दो|दे|मिला|मिले|रु|रुपये|rupee|rupees|rupaye|add|record|करो|करना|कर दे|से|को|ke|kaa|ka|ki|ke)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let resolvedCustomer = null;
  if (customers && customers.length > 0 && customerName) {
    const match = nlu.extractCustomer(customerName, customers);
    if (match.status === 'ok') {
      resolvedCustomer = match.customer;
      customerName = resolvedCustomer.name;
    }
  }

  return {
    isTransaction: true,
    type,
    amount,
    customerName,
    resolvedCustomer,
    language,
    normalized,
    description: `${type.charAt(0).toUpperCase() + type.slice(1)} via voice`,
  };
};

// ─── POST /api/voice/process ─────────────────────────────────────────────────

const processVoiceCommand = async (userId, body = {}) => {
  if (!checkDB()) {
    const err = new Error('Database not connected.');
    err.statusCode = 503;
    throw err;
  }

  const { transcription, requestId } = body;
  if (!transcription || typeof transcription !== 'string' || !transcription.trim()) {
    const err = new Error('Transcription is required.');
    err.statusCode = 400;
    throw err;
  }

  const customers = await assistantTools.listCustomers(userId);
  const parsed = parseVoiceTransaction(transcription.trim(), customers);

  // ─── Read-only question: delegate to Day 9 assistant ───────────────────────
  if (!parsed.isTransaction) {
    const assistantService = require('./assistant/assistantService');
    const chatResult = await assistantService.chat(userId, {
      message: transcription.trim(),
    });
    return {
      kind: 'question',
      language: parsed.language,
      transcription,
      answer: chatResult.assistantMessage.content,
      intent: chatResult.assistantMessage.intent,
      conversation: chatResult.conversation,
    };
  }

  // ─── Transaction command: validate and create PendingAction ────────────────
  if (!parsed.resolvedCustomer) {
    const err = new Error('Could not identify the customer. Please specify the customer name clearly.');
    err.statusCode = 400;
    throw err;
  }

  if (!parsed.amount || parsed.amount <= 0) {
    const err = new Error('Could not detect a valid amount. Please specify an amount (e.g., "500 rupaye").');
    err.statusCode = 400;
    throw err;
  }

  const customer = await assertCustomerOwner(parsed.resolvedCustomer._id, userId);

  const crypto = require('crypto');
  const uniqueSeed =
    typeof requestId === 'string' && requestId.trim()
      ? requestId.trim()
      : crypto.randomUUID();
  const idempotencyKey = crypto
    .createHash('sha256')
    .update(`${userId}:${customer._id}:${parsed.type}:${parsed.amount}:${uniqueSeed}`)
    .digest('hex');

  const existing = await PendingAction.findOne({ idempotencyKey, owner: userId });
  if (existing) {
    return {
      kind: 'duplicate',
      status: existing.status,
      pendingAction: existing,
      message: existing.status === 'pending'
        ? 'This transaction is already pending confirmation.'
        : existing.status === 'confirmed'
          ? 'This transaction was already confirmed.'
          : 'This transaction was already processed.',
    };
  }

  const expiresAt = new Date(Date.now() + PENDING_ACTION_TTL_MS);

  const pendingAction = await PendingAction.create({
    owner: userId,
    customer: customer._id,
    type: parsed.type,
    amount: parsed.amount,
    description: parsed.description,
    status: 'pending',
    expiresAt,
    idempotencyKey,
  });

  return {
    kind: 'transaction',
    pendingAction: {
      _id: pendingAction._id,
      customer: { _id: customer._id, name: customer.name, phone: customer.phone },
      type: pendingAction.type,
      amount: pendingAction.amount,
      status: pendingAction.status,
      expiresAt: pendingAction.expiresAt,
    },
    message: parsed.type === 'credit'
      ? `Add ₹${parsed.amount} credit to ${customer.name}. Confirm?`
      : `Record ₹${parsed.amount} payment received from ${customer.name}. Confirm?`,
  };
};

// ─── POST /api/voice/confirm ─────────────────────────────────────────────────

const confirmVoiceTransaction = async (userId, body = {}) => {
  if (!checkDB()) {
    const err = new Error('Database not connected.');
    err.statusCode = 503;
    throw err;
  }

  const { pendingActionId } = body;
  if (!pendingActionId || !mongoose.Types.ObjectId.isValid(pendingActionId)) {
    const err = new Error('Invalid pending action ID.');
    err.statusCode = 400;
    throw err;
  }

  const pendingAction = await PendingAction.findOneAndUpdate(
    {
      _id: pendingActionId,
      owner: userId,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    },
    { $set: { status: 'confirmed' } },
    { returnDocument: 'after' }
  );

  if (!pendingAction) {
    const existing = await PendingAction.findOne({ _id: pendingActionId, owner: userId });
    if (!existing) {
      const err = new Error('Pending action not found.');
      err.statusCode = 404;
      throw err;
    }
    if (existing.status !== 'pending') {
      const err = new Error(`Pending action is already ${existing.status}.`);
      err.statusCode = 409;
      throw err;
    }
    const err = new Error('Pending action has expired.');
    err.statusCode = 410;
    throw err;
  }

  const customer = await assertCustomerOwner(pendingAction.customer, userId);

  const created = await Transaction.create({
    customer: customer._id,
    owner: userId,
    type: pendingAction.type,
    amount: pendingAction.amount,
    description: pendingAction.description || `${pendingAction.type} via voice`,
    transactionDate: new Date(),
    paymentMethod: 'cash',
    notes: 'Voice-confirmed transaction',
  });

  pendingAction.transaction = created._id;
  await pendingAction.save();

  if (created.type === 'payment') {
    await createPaymentReceivedNotification({
      owner: userId,
      customer,
      transaction: created,
    });
  }
  await reconcileCustomerRemindersAfterBalanceChange(userId, customer._id);

  await created.populate('customer', 'name phone');

  return {
    kind: 'confirmed',
    transaction: transactionPayload(created),
    customer: { _id: customer._id, name: customer.name, phone: customer.phone },
    message: pendingAction.type === 'credit'
      ? `₹${pendingAction.amount} credit successfully added to ${customer.name}.`
      : `₹${pendingAction.amount} payment from ${customer.name} recorded successfully.`,
  };
};

// ─── POST /api/voice/cancel ──────────────────────────────────────────────────

const cancelVoiceTransaction = async (userId, body = {}) => {
  if (!checkDB()) {
    const err = new Error('Database not connected.');
    err.statusCode = 503;
    throw err;
  }

  const { pendingActionId } = body;
  if (!pendingActionId || !mongoose.Types.ObjectId.isValid(pendingActionId)) {
    const err = new Error('Invalid pending action ID.');
    err.statusCode = 400;
    throw err;
  }

  const pendingAction = await PendingAction.findOneAndUpdate(
    { _id: pendingActionId, owner: userId, status: 'pending' },
    { $set: { status: 'cancelled' } },
    { returnDocument: 'after' }
  );

  if (!pendingAction) {
    const existing = await PendingAction.findOne({ _id: pendingActionId, owner: userId });
    if (!existing) {
      const err = new Error('Pending action not found.');
      err.statusCode = 404;
      throw err;
    }
    const err = new Error(`Pending action is already ${existing.status}.`);
    err.statusCode = 409;
    throw err;
  }

  return {
    kind: 'cancelled',
    pendingActionId: pendingAction._id,
    message: 'Transaction cancelled.',
  };
};

// ─── GET /api/voice/history ──────────────────────────────────────────────────

const getVoiceHistory = async (userId, { page = 1, limit = 20 } = {}) => {
  if (!checkDB()) {
    const err = new Error('Database not connected.');
    err.statusCode = 503;
    throw err;
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

  const [items, total] = await Promise.all([
    PendingAction.find({ owner: userId })
      .populate('customer', 'name phone')
      .populate('transaction', 'type amount transactionDate')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    PendingAction.countDocuments({ owner: userId }),
  ]);

  return {
    items: items.map((pa) => ({
      _id: pa._id,
      customer: pa.customer,
      type: pa.type,
      amount: pa.amount,
      status: pa.status,
      expiresAt: pa.expiresAt,
      transaction: pa.transaction,
      createdAt: pa.createdAt,
    })),
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.max(1, Math.ceil(total / limitNum)),
  };
};

module.exports = {
  PENDING_ACTION_TTL_MS,
  parseVoiceTransaction,
  processVoiceCommand,
  confirmVoiceTransaction,
  cancelVoiceTransaction,
  getVoiceHistory,
};
