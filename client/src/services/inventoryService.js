import api from './api';

const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );

const inventoryService = {
  // Reads
  getOverview:      (params = {}) => api.get('/inventory/overview', { params: cleanParams(params) }),
  getProducts:      (params = {}) => api.get('/inventory/products', { params: cleanParams(params) }),
  getCatalogue:     ()            => api.get('/inventory/catalogue'),
  getMovements:     (params = {}) => api.get('/inventory/movements', { params: cleanParams(params) }),
  getProductHistory:(id, params = {}) => api.get(`/inventory/products/${id}/history`, { params: cleanParams(params) }),

  // Writes
  addStock:    (data) => api.post('/inventory/stock', data),
  adjustStock: (data) => api.post('/inventory/adjust', data),
  returnStock: (data) => api.post('/inventory/return', data),
};

export default inventoryService;
