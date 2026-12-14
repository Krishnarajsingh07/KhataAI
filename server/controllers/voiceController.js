const mongoose = require('mongoose');
const voiceService = require('../services/voiceService');

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected. Please try again later.' });
    return false;
  }
  return true;
};

const handleError = (res, context, err) => {
  console.error(`${context} error:`, err.message);
  const status = err.statusCode || 500;
  return res.status(status).json({ success: false, message: err.message || 'Internal server error.' });
};

// ─── POST /api/voice/process ─────────────────────────────────────────────────
const process = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const result = await voiceService.processVoiceCommand(req.user._id, req.body || {});
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return handleError(res, 'Voice process', err);
  }
};

// ─── POST /api/voice/confirm ─────────────────────────────────────────────────
const confirm = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const result = await voiceService.confirmVoiceTransaction(req.user._id, req.body || {});
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return handleError(res, 'Voice confirm', err);
  }
};

// ─── POST /api/voice/cancel ──────────────────────────────────────────────────
const cancel = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const result = await voiceService.cancelVoiceTransaction(req.user._id, req.body || {});
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return handleError(res, 'Voice cancel', err);
  }
};

// ─── GET /api/voice/history ──────────────────────────────────────────────────
const history = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const result = await voiceService.getVoiceHistory(req.user._id, {
      page: req.query.page,
      limit: req.query.limit,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return handleError(res, 'Voice history', err);
  }
};

module.exports = {
  process,
  confirm,
  cancel,
  history,
};
