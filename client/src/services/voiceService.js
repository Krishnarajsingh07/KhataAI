import api from './api';

// Day 10 — Voice Assistant API wrappers. Every endpoint is private (JWT attached
// automatically by the axios interceptor) and scoped to the logged-in user.
const voiceService = {
  processVoice: ({ transcription }) =>
    api.post('/voice/process', { transcription }),

  confirmVoice: (pendingActionId) =>
    api.post('/voice/confirm', { pendingActionId }),

  cancelVoice: (pendingActionId) =>
    api.post('/voice/cancel', { pendingActionId }),

  getVoiceHistory: ({ page = 1, limit = 20 } = {}) =>
    api.get('/voice/history', { params: { page, limit } }),
};

export default voiceService;
