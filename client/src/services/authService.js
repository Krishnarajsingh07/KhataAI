import api, { getDeduped } from './api';

const authService = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  getMe: () => getDeduped('/auth/me'),
  requestOtp: (phone) => api.post('/auth/otp/request', { phone, countryCode: '+91' }),
  verifyOtp: (phone, otp) => api.post('/auth/otp/verify', { phone, countryCode: '+91', otp }),
  // Email OTP (Resend-based)
  requestEmailOtp: (email) => api.post('/auth/otp/email/request', { email }),
  verifyEmailOtp: (email, code) => api.post('/auth/otp/email/verify', { email, code }),
  // WhatsApp OTP (Baileys wa.me click-to-chat)
  requestWhatsAppOtp: (phone) => api.post('/auth/otp/whatsapp/request', { phone }),
  verifyWhatsAppOtp: (phone, sessionId) => api.post('/auth/otp/whatsapp/verify', { phone, session_id: sessionId }),
  googleLogin: (credential) => api.post('/auth/google', { credential }),
};

export default authService;
