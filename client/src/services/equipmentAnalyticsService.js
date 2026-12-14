import api from './api';

// Drops empty values so the server can fall back to its own defaults.
const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  );

const equipmentAnalyticsService = {
  /** GET /api/equipment-analytics/analytics?range=month&startDate=…&endDate=… */
  getAnalytics: (params = {}) =>
    api.get('/equipment-analytics/analytics', { params: cleanParams(params) }),
};

export default equipmentAnalyticsService;
