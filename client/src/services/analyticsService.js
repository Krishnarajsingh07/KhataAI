import api from './api';

const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );

// Reads the server-provided filename (falls back to a sensible default) and
// triggers a browser download for a binary response.
const downloadBlob = (response, fallbackName) => {
  const disposition = response.headers?.['content-disposition'] || '';
  const match = /filename="?([^"]+)"?/.exec(disposition);
  const filename = match ? match[1] : fallbackName;

  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
  return filename;
};

const fetchBlob = async (url, params, fallbackName) => {
  const response = await api.get(url, {
    params: cleanParams(params),
    responseType: 'blob',
  });
  return downloadBlob(response, fallbackName);
};

const analyticsService = {
  getOverview: (params = {}) => api.get('/analytics/overview', { params: cleanParams(params) }),
  getMonthly: (params = {}) => api.get('/analytics/monthly', { params: cleanParams(params) }),
  getDaily: (params = {}) => api.get('/analytics/daily', { params: cleanParams(params) }),
  getCustomers: (params = {}) => api.get('/analytics/customers', { params: cleanParams(params) }),
  getCollections: (params = {}) => api.get('/analytics/collections', { params: cleanParams(params) }),
  getReports: (params = {}) => api.get('/analytics/reports', { params: cleanParams(params) }),

  exportTransactions: (params = {}) =>
    fetchBlob('/analytics/export/transactions', params, 'khataai-transactions.csv'),
  exportMonthly: (params = {}) =>
    fetchBlob('/analytics/export/monthly', params, 'khataai-monthly-summary.csv'),
  exportReport: (params = {}) => fetchBlob('/analytics/export/report', params, 'khataai-report.pdf'),
};

export default analyticsService;
