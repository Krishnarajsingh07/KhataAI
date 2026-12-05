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
};

export default reminderService;
