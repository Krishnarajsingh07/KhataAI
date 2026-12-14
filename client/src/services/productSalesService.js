import api from './api';

const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );

const productSalesService = {
  getAnalytics: (params = {}) =>
    api.get('/product-sales/analytics', { params: cleanParams(params) }),
};

export default productSalesService;
