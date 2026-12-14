import api from './api';

const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );

const reminderService = {
  getAll: (params = {}) => api.get('/reminders', { params: cleanParams(params) }),
  getDashboardSummary: ({ syncGreeting = false } = {}) =>
    api.get('/reminders/dashboard-summary', { params: syncGreeting ? { syncGreeting: 'true' } : {} }),
  getTemplates: () => api.get('/reminders/templates'),
  getByCustomer: (customerId) => api.get(`/reminders/customer/${customerId}`),
  getById: (id) => api.get(`/reminders/${id}`),
  create: (data) => api.post('/reminders', data),
  update: (id, data) => api.put(`/reminders/${id}`, data),
  complete: (id) => api.patch(`/reminders/${id}/complete`),
  cancel: (id) => api.patch(`/reminders/${id}/cancel`),
  prepareSend: (id, data = {}) => api.post(`/reminders/${id}/prepare-send`, data),
  delete: (id) => api.delete(`/reminders/${id}`),

  // Phase 5 — automatic reminders, AI assistant & real (consent-gated) sending
  getDeliveryStats: () => api.get('/reminders/delivery-stats'),
  getSchedule: () => api.get('/reminders/schedule'),
  updateSchedule: (data) => api.put('/reminders/schedule', data),
  runAutomation: ({ dryRun = false } = {}) =>
    api.post('/reminders/run-automation', { dryRun }),
  generateMessage: (data) => api.post('/reminders/generate-message', data),
  send: (id, data = {}) => api.post(`/reminders/${id}/send`, data),
};

export default reminderService;
