import api, { getDeduped } from './api';

const authService = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  getMe: () => getDeduped('/auth/me'),
  requestOtp: (phone) => api.post('/auth/otp/request', { phone, countryCode: '+91' }),
  verifyOtp: (phone, otp) => api.post('/auth/otp/verify', { phone, countryCode: '+91', otp }),
};

export default authService;
