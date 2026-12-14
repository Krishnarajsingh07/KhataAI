/**
 * Day 9 — AI Financial Assistant endpoints.
 *
 * Every handler:
 *   • runs behind the `protect` JWT middleware (routes/assistant.js)
 *   • scopes every query to req.user._id (never trusts a client userId)
 *   • validates the request body
 *   • degrades safely on empty data / unconfigured provider
 *
 * The controller never touches MongoDB directly for financial figures — it
 * delegates to assistantService, which uses the read-only, owner-scoped tool
 * layer (Day 6/Day 8 services). No financial mutation is possible via chat.
 */
const mongoose = require('mongoose');
const assistantService = require('../services/assistant/assistantService');
const aiProvider = require('../services/assistant/provider');
const { businessFilter } = require('../middleware/businessScope');

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res
      .status(503)
      .json({ success: false, message: 'Database not connected. Please try again later.' });
    return false;
  }
  return true;
};

const handleError = (res, context, err) => {
  console.error(`${context} error:`, err.message);
  return res.status(500).json({ success: false, message: 'Internal server error.' });
};

// ─── POST /api/assistant/chat ───────────────────────────────────────────────
const chat = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const result = await assistantService.chat(req.user._id, req.body || {}, businessFilter(req));
    if (result.error) {
      return res.status(result.status || 400).json({ success: false, message: result.error });
    }
    return res.status(200).json({
      success: true,
      conversation: result.conversation,
      userMessage: result.userMessage,
      assistantMessage: result.assistantMessage,
    });
  } catch (err) {
    return handleError(res, 'Assistant chat', err);
  }
};

// ─── GET /api/assistant/conversations ───────────────────────────────────────
const listConversations = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const conversations = await assistantService.listConversations(req.user._id);
    return res.status(200).json({ success: true, conversations });
  } catch (err) {
    return handleError(res, 'Assistant conversations list', err);
  }
};

// ─── GET /api/assistant/conversations/:id ───────────────────────────────────
const getConversation = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const result = await assistantService.getConversationWithMessages(req.user._id, req.params.id);
    if (result.error) {
      return res.status(result.status || 404).json({ success: false, message: result.error });
    }
    return res.status(200).json({
      success: true,
      conversation: result.conversation,
      messages: result.messages,
    });
  } catch (err) {
    return handleError(res, 'Assistant conversation detail', err);
  }
};

// ─── DELETE /api/assistant/conversations/:id ────────────────────────────────
const deleteConversation = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const result = await assistantService.deleteConversation(req.user._id, req.params.id);
    if (result.error) {
      return res.status(result.status || 404).json({ success: false, message: result.error });
    }
    return res.status(200).json({ success: true, message: 'Conversation deleted.' });
  } catch (err) {
    return handleError(res, 'Assistant conversation delete', err);
  }
};

// ─── POST /api/assistant/conversations/:id/clear ─────────────────────────────
const clearConversation = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const result = await assistantService.clearConversation(req.user._id, req.params.id);
    if (result.error) {
      return res.status(result.status || 404).json({ success: false, message: result.error });
    }
    return res.status(200).json({ success: true, message: 'Conversation cleared.' });
  } catch (err) {
    return handleError(res, 'Assistant conversation clear', err);
  }
};

// ─── GET /api/assistant/insights ────────────────────────────────────────────
const getInsights = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const data = await assistantService.getInsightsForUser(req.user._id, businessFilter(req));
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return handleError(res, 'Assistant insights', err);
  }
};

// ─── GET /api/assistant/meta ────────────────────────────────────────────────
// Safe, non-secret description of the assistant + suggested questions.
const getMeta = async (req, res) => {
  try {
    const provider = aiProvider.describe();
    return res.status(200).json({
      success: true,
      suggestions: assistantService.SUGGESTIONS,
      provider: {
        engine: provider.engine,
        label: provider.label,
        externalModelConnected: provider.externalModelConnected,
      },
    });
  } catch (err) {
    return handleError(res, 'Assistant meta', err);
  }
};

module.exports = {
  chat,
  listConversations,
  getConversation,
  deleteConversation,
  clearConversation,
  getInsights,
  getMeta,
};
