import api from './api';

// Payment Promise API wrappers. Every endpoint is private (the axios
// interceptor attaches the JWT) and scoped to the logged-in user.
const paymentPromiseService = {
  getAll: (params = {}) => api.get('/payment-promises', { params }),
  create: (data) => api.post('/payment-promises', data),
  getById: (id) => api.get(`/payment-promises/${id}`),
  update: (id, data) => api.patch(`/payment-promises/${id}`, data),
  // Phase 5 — pending / fulfilled / missed / upcoming overview + follow-up notes
  getSummary: () => api.get('/payment-promises/summary'),
  addNote: (id, note) => api.post(`/payment-promises/${id}/notes`, { note }),
  delete: (id) => api.delete(`/payment-promises/${id}`),
};

export default paymentPromiseService;
