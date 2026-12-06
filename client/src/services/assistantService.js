import api from './api';

// Day 9 — AI Assistant API wrappers. Every endpoint is private (JWT attached
// automatically by the axios interceptor) and scoped to the logged-in user.
const assistantService = {
  getMeta: () => api.get('/assistant/meta'),

  getInsights: () => api.get('/assistant/insights'),

  sendMessage: ({ message, conversationId }) =>
    api.post('/assistant/chat', {
      message,
      ...(conversationId ? { conversationId } : {}),
    }),

  getConversations: () => api.get('/assistant/conversations'),

  getConversation: (id) => api.get(`/assistant/conversations/${id}`),

  deleteConversation: (id) => api.delete(`/assistant/conversations/${id}`),

  clearConversation: (id) => api.post(`/assistant/conversations/${id}/clear`),
};

export default assistantService;
