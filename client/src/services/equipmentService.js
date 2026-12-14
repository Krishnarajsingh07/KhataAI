import api from './api';

const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  );

/**
 * Equipment Management (tractor / machinery businesses).
 * Every call is automatically scoped to the selected business by the
 * `x-business-id` header attached in services/api.js.
 */
const equipmentService = {
  /** GET /api/equipment */
  getAll: (params = {}) => api.get('/equipment', { params: cleanParams(params) }),

  /** GET /api/equipment/:id (includes usage history) */
  getById: (id) => api.get(`/equipment/${id}`),

  /** POST /api/equipment */
  create: (payload) => api.post('/equipment', payload),

  /** PUT /api/equipment/:id */
  update: (id, payload) => api.put(`/equipment/${id}`, payload),

  /** DELETE /api/equipment/:id */
  remove: (id) => api.delete(`/equipment/${id}`),

  /** POST /api/equipment/usage */
  addUsage: (payload) => api.post('/equipment/usage', payload),

  /** GET /api/equipment/usage */
  getUsage: (params = {}) => api.get('/equipment/usage', { params: cleanParams(params) }),
};

export default equipmentService;
