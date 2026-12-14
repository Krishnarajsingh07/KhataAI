import api from './api';

// AI Calling + Callback Schedule API wrappers. Every endpoint is private (the
// axios interceptor attaches the JWT) and scoped to the logged-in user.
const callService = {
  // ── AI calling ────────────────────────────────────────────────────────────
  initiate: (data) => api.post('/calls/initiate', data),
  getCallHistory: (params = {}) => api.get('/calls/history', { params }),
  getCallDetails: (id) => api.get(`/calls/${id}`),
  cancelCall: (id) => api.post(`/calls/${id}/cancel`),

  // ── Callback schedules ────────────────────────────────────────────────────
  getCallbacks: (params = {}) => api.get('/callbacks', { params }),
  createCallback: (data) => api.post('/callbacks', data),
  getCallback: (id) => api.get(`/callbacks/${id}`),
  updateCallback: (id, data) => api.patch(`/callbacks/${id}`, data),
  rescheduleCallback: (id, data) => api.post(`/callbacks/${id}/reschedule`, data),
  cancelCallback: (id) => api.delete(`/callbacks/${id}`),
};

export default callService;
