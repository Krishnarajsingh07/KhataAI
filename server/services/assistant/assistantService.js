/**
 * Day 9 — AI Assistant orchestration service.
 *
 * Flow (matches the approved architecture):
 *   Question → NLU (intent detection) → Secure Financial Query Tools
 *   → existing Day 6/Day 8 services → verified figures → Formatter → reply
 *
 * The assistant layer never issues a financial mutation and never receives a
 * raw Mongo query or cursor. Conversation context is stored per authenticated
 * user so follow-ups such as "Aur Mohan ka?" resolve correctly.
 */
const mongoose = require('mongoose');
const Conversation = require('../../models/Conversation');
const ChatMessage = require('../../models/ChatMessage');
const tools = require('./assistantTools');
const nlu = require('./nlu');
const formatter = require('./formatter');
const aiProvider = require('./provider');

const { INTENTS } = nlu;

const MAX_MESSAGE_LENGTH = 500;
const HISTORY_LIMIT = 60;

const SUGGESTIONS = [
  'Rahul ka balance kitna hai?',
  'What is the total outstanding?',
  'Aaj kitna payment mila?',
  'Pichle 7 din ki collection kitni hai?',
  'Sabse jyada udhar kis customer par hai?',
  'Kitne customers ka balance zero hai?',
  'Compare this month with last month.',
  'Show me my business insights.',
];

const methodCount = (collections) =>
  (collections.methods || []).reduce((sum, m) => sum + (m.count || 0), 0);

// ─── Conversation helpers ───────────────────────────────────────────────────

const getOrCreateConversation = async (userId, conversationId) => {
  if (conversationId) {
    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return { error: 'Invalid conversation id.', status: 400 };
    }
    const conversation = await Conversation.findOne({ _id: conversationId, owner: userId });
    if (!conversation) return { error: 'Conversation not found.', status: 404 };
    return { conversation };
  }
  const conversation = await Conversation.create({ owner: userId });
  return { conversation };
};

const conversationSummary = (c) => ({
  _id: c._id,
  title: c.title,
  lastMessageAt: c.lastMessageAt,
  messageCount: c.messageCount,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
});

const messagePayload = (m) => ({
  _id: m._id,
  role: m.role,
  content: m.content,
  intent: m.intent,
  language: m.language,
  source: m.source,
  data: m.data,
  createdAt: m.createdAt,
});

const listConversations = async (userId) => {
  const items = await Conversation.find({ owner: userId })
    .sort({ lastMessageAt: -1 })
    .limit(50)
    .lean();
  return items.map(conversationSummary);
};

const getConversationWithMessages = async (userId, conversationId) => {
  if (!mongoose.Types.ObjectId.isValid(conversationId)) {
    return { error: 'Invalid conversation id.', status: 400 };
  }
  const conversation = await Conversation.findOne({ _id: conversationId, owner: userId }).lean();
  if (!conversation) return { error: 'Conversation not found.', status: 404 };

  const messages = await ChatMessage.find({ owner: userId, conversation: conversationId })
    .sort({ createdAt: 1 })
    .limit(HISTORY_LIMIT)
    .lean();

  return { conversation: conversationSummary(conversation), messages: messages.map(messagePayload) };
};

const deleteConversation = async (userId, conversationId) => {
  if (!mongoose.Types.ObjectId.isValid(conversationId)) {
    return { error: 'Invalid conversation id.', status: 400 };
  }
  const conversation = await Conversation.findOneAndDelete({ _id: conversationId, owner: userId });
  if (!conversation) return { error: 'Conversation not found.', status: 404 };
  await ChatMessage.deleteMany({ owner: userId, conversation: conversationId });
  return { deleted: true };
};

const clearConversation = async (userId, conversationId) => {
  if (!mongoose.Types.ObjectId.isValid(conversationId)) {
    return { error: 'Invalid conversation id.', status: 400 };
  }
  const conversation = await Conversation.findOne({ _id: conversationId, owner: userId });
  if (!conversation) return { error: 'Conversation not found.', status: 404 };
  await ChatMessage.deleteMany({ owner: userId, conversation: conversationId });
  conversation.messageCount = 0;
  conversation.context = {
    lastIntent: '',
    lastCustomerId: null,
    lastCustomerName: '',
    lastRangeKey: '',
    lastLanguage: '',
  };
  conversation.title = 'New conversation';
  await conversation.save();
  return { cleared: true };
};

// ─── Intent execution against the secure tool layer ─────────────────────────

const runIntent = async (userId, intent, ctx, scope = {}) => {
  switch (intent) {
    case INTENTS.GREETING:
    case INTENTS.HELP:
      return { payload: {} };

    case INTENTS.CUSTOMER_BALANCE: {
      const balance = await tools.getCustomerBalance(userId, ctx.customer._id, scope);
      return { payload: { customer: ctx.customer, balance } };
    }

    case INTENTS.CUSTOMER_LAST_PAYMENT: {
      const [lastPayment, balance] = await Promise.all([
        tools.getCustomerLastPayment(userId, ctx.customer._id, scope),
        tools.getCustomerBalance(userId, ctx.customer._id, scope),
      ]);
      return { payload: { customer: ctx.customer, lastPayment: lastPayment || null, balance } };
    }

    case INTENTS.CUSTOMER_HISTORY: {
      const [balance, transactions] = await Promise.all([
        tools.getCustomerBalance(userId, ctx.customer._id, scope),
        tools.getCustomerTransactions(userId, ctx.customer._id, 10, scope),
      ]);
      return { payload: { customer: ctx.customer, balance, transactions } };
    }

    case INTENTS.TOTAL_CREDIT:
    case INTENTS.TOTAL_PAYMENTS:
    case INTENTS.TOTAL_OUTSTANDING: {
      const totals = await tools.getLifetimeTotals(userId, scope);
      return { payload: totals };
    }

    case INTENTS.TODAY_COLLECTION: {
      const c = await tools.getTodayCollection(userId, scope);
      return {
        payload: { totalCollected: c.totalCollected, paymentCount: methodCount(c), hasData: c.hasData },
      };
    }

    case INTENTS.LAST7_COLLECTION: {
      const c = await tools.getLast7DaysCollection(userId, scope);
      return {
        payload: { totalCollected: c.totalCollected, paymentCount: methodCount(c), hasData: c.hasData },
      };
    }

    case INTENTS.MONTHLY_COLLECTION: {
      const c = await tools.getMonthlyCollections(userId, scope);
      return {
        payload: {
          totalCollected: c.totalCollected,
          creditGiven: c.creditGiven,
          pendingAmount: c.pendingAmount,
          collectionPercentage: c.collectionPercentage,
          hasData: c.hasData,
        },
      };
    }

    case INTENTS.MONTHLY_CREDIT: {
      const c = await tools.getMonthlyCollections(userId, scope);
      return { payload: { creditGiven: c.creditGiven, hasData: c.hasData } };
    }

    case INTENTS.COLLECTION_PERCENTAGE: {
      const c = await tools.getMonthlyCollections(userId, scope);
      return {
        payload: {
          collectionPercentage: c.collectionPercentage,
          totalCollected: c.totalCollected,
          creditGiven: c.creditGiven,
          hasData: c.hasData,
        },
      };
    }

    case INTENTS.HIGHEST_OUTSTANDING: {
      const data = await tools.getHighestOutstandingCustomer(userId, scope);
      return { payload: data };
    }

    case INTENTS.ZERO_BALANCE: {
      const data = await tools.getZeroBalanceCustomers(userId, scope);
      return { payload: data };
    }

    case INTENTS.PENDING_PAYMENTS: {
      const data = await tools.getPendingPayments(userId, scope);
      return { payload: { ...data, hasData: data.count > 0 || data.totalPending > 0 } };
    }

    case INTENTS.PERIOD_COMPARISON: {
      const data = await tools.getMonthComparison(userId, scope);
      return { payload: data };
    }

    case INTENTS.INSIGHTS: {
      const data = await tools.getInsights(userId, scope);
      return { payload: data };
    }

    default:
      return { payload: {} };
  }
};

const CUSTOMER_SCOPED = new Set([
  INTENTS.CUSTOMER_BALANCE,
  INTENTS.CUSTOMER_LAST_PAYMENT,
  INTENTS.CUSTOMER_HISTORY,
]);

// ─── Main chat entry point ──────────────────────────────────────────────────

const chat = async (userId, body = {}, scope = {}) => {
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) return { error: 'Please type a question first.', status: 400 };
  if (message.length > MAX_MESSAGE_LENGTH) {
    return { error: `Message is too long (max ${MAX_MESSAGE_LENGTH} characters).`, status: 400 };
  }

  const convoResult = await getOrCreateConversation(userId, body.conversationId);
  if (convoResult.error) return convoResult;
  const conversation = convoResult.conversation;

  // 1) Understand the question (pure, no DB)
  const customers = await tools.listCustomers(userId, scope);
  const normalized = nlu.normalize(message);
  const language = nlu.detectLanguage(message, normalized);
  const range = nlu.detectRange(normalized);
  const followUp = nlu.isFollowUp(normalized);

  const match = nlu.extractCustomer(normalized, customers);
  let customer = match.status === 'ok' ? match.customer : null;
  let usedContextCustomer = false;
  if (!customer && followUp && conversation.context?.lastCustomerId) {
    customer =
      customers.find((c) => String(c._id) === String(conversation.context.lastCustomerId)) || null;
    usedContextCustomer = Boolean(customer);
  }

  // 2) Detect intent
  const intent =
    match.status === 'ambiguous'
      ? INTENTS.AMBIGUOUS_CUSTOMER
      : nlu.detectIntent({ normalized, hasCustomer: Boolean(customer), range });

  const source = aiProvider.describe().source;

  // 3) Persist the user's message immediately (so history is never lost)
  const userMessage = await ChatMessage.create({
    owner: userId,
    conversation: conversation._id,
    role: 'user',
    content: message,
    intent,
    language,
  });

  // 4) Execute the verified query and phrase the answer
  const payload =
    intent === INTENTS.AMBIGUOUS_CUSTOMER
      ? { query: message, candidates: match.candidates || [] }
      : (await runIntent(userId, intent, { customer, range }, scope)).payload;

  const formatted = formatter.build(intent, payload, { language, customer });

  const meta = {
    intent,
    language,
    rangeKey: range.key,
    rangeLabel: range.label,
    usedContextCustomer,
    engine: aiProvider.describe().engine,
    externalModelConnected: aiProvider.describe().externalModelConnected,
  };

  const assistantMessage = await ChatMessage.create({
    owner: userId,
    conversation: conversation._id,
    role: 'assistant',
    content: formatted.text,
    intent,
    language,
    source,
    data: { cards: formatted.cards || [], customers: formatted.customers || [], meta },
  });

  // 5) Update durable conversation context for follow-ups
  conversation.messageCount = (conversation.messageCount || 0) + 2;
  conversation.lastMessageAt = new Date();
  if (!conversation.title || conversation.title === 'New conversation') {
    conversation.title = message.slice(0, 60);
  }
  const nextContext = {
    lastIntent: intent,
    lastCustomerId: conversation.context?.lastCustomerId || null,
    lastCustomerName: conversation.context?.lastCustomerName || '',
    lastRangeKey: range.key,
    lastLanguage: language,
  };
  if (customer && CUSTOMER_SCOPED.has(intent)) {
    nextContext.lastCustomerId = customer._id;
    nextContext.lastCustomerName = customer.name;
  }
  if (intent === INTENTS.AMBIGUOUS_CUSTOMER || intent === INTENTS.UNKNOWN) {
    nextContext.lastIntent = conversation.context?.lastIntent || '';
  }
  conversation.context = nextContext;
  await conversation.save();

  return {
    conversation: conversationSummary(conversation),
    userMessage: messagePayload(userMessage),
    assistantMessage: messagePayload(assistantMessage),
  };
};

const getInsightsForUser = async (userId, scope = {}) => tools.getInsights(userId, scope);

module.exports = {
  SUGGESTIONS,
  chat,
  listConversations,
  getConversationWithMessages,
  deleteConversation,
  clearConversation,
  getInsightsForUser,
};
