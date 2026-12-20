import api from './api';

const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );

const transactionService = {
  getAll: (params = {}) => api.get('/transactions', { params: cleanParams(params) }),
  getSummary: () => api.get('/transactions/summary'),
  getNumbers: () => api.get('/transactions/numbers'),
  getByCustomer: (customerId, params = {}) =>
    api.get(`/transactions/customer/${customerId}`, { params: cleanParams(params) }),
  getById: (id) => api.get(`/transactions/${id}`),
  create: (data) => api.post('/transactions', data),
  update: (id, data) => api.put(`/transactions/${id}`, data),
  delete: (id) => api.delete(`/transactions/${id}`),
};

export default transactionService;
