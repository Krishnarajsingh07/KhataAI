import api from './api';

const billingService = {
  // Services
  getServices:    ()         => api.get('/billing/services'),
  createService:  (data)     => api.post('/billing/services', data),
  updateService:  (id, d)    => api.put(`/billing/services/${id}`, d),
  deleteService:  (id)       => api.delete(`/billing/services/${id}`),

  // Bills
  getBills:        (params = {}) => api.get('/billing/bills', { params }),
  getBillById:     (id)          => api.get(`/billing/bills/${id}`),
  createBill:      (data)        => api.post('/billing/bills', data),
  deleteBill:      (id)          => api.delete(`/billing/bills/${id}`),
  getBillsSummary: ()            => api.get('/billing/bills/summary'),

  // Priority 2 — collect payment on existing bill
  collectPayment: (id, data) => api.patch(`/billing/bills/${id}/collect`, data),

  // Priority 3 — cancel bill
  cancelBill: (id, data)     => api.patch(`/billing/bills/${id}/cancel`, data),
};

export default billingService;
