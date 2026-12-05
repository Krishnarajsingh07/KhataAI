import api from './api';

const customerService = {
  getAll: (params = {}) => {
    const query = typeof params === 'string' ? { search: params } : { ...params };
    const cleanParams = Object.fromEntries(
      Object.entries(query).filter(([, value]) => value !== undefined && value !== null && value !== '')
    );
    return api.get('/customers', { params: cleanParams });
  },
  getById: (id) => api.get(`/customers/${id}`),
  create: (data) => api.post('/customers', data),
  update: (id, data) => api.put(`/customers/${id}`, data),
  delete: (id) => api.delete(`/customers/${id}`),
};

export default customerService;
