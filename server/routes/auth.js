const express = require('express');
const { register, login, getMe, issueSession } = require('../controllers/authController');
const { googleLogin } = require('../controllers/googleAuthController');
const { otpStatus, otpRequest, otpVerify } = require('../controllers/otpController');
const { emailOtpRequestLimiter, requestEmailOtp, verifyEmailOtp } = require('../controllers/emailOtpController');
const {
  whatsappOtpRequestLimiter,
  webhookLimiter,
  requestWhatsAppOtp,
  verifyWhatsAppOtp,
  verifyInboundWebhook,
} = require('../controllers/whatsappOtpController');
const { body } = require('express-validator');
const protect = require('../middleware/protect');
const { createRateLimiter } = require('../middleware/rateLimiter');
const validate = require('../middleware/validate');

const createAuthRouter = ({
  otpHandlers = { otpStatus, otpRequest, otpVerify },
  otpRequestMax = 15,
  otpVerifyMax = 30,
  otpWindowMs = 15 * 60 * 1000,
} = {}) => {
  const router = express.Router();

  // Phase 1 security: brute-force protection on credential endpoints.
  // 20 attempts per 15 min is generous enough for legit users and CI
  // but blocks automated credential-stuffing at scale.
  const credentialLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: 'Too many login attempts. Please try again in 15 minutes.',
  });

  const otpRequestLimiter = createRateLimiter({
    windowMs: otpWindowMs,
    max: otpRequestMax,
    message: 'Too many OTP requests from this IP. Please try again later.',
  });

  const otpVerifyLimiter = createRateLimiter({
    windowMs: otpWindowMs,
    max: otpVerifyMax,
    message: 'Too many OTP verification attempts. Please try again later.',
  });

  // Public — rate-limited
  router.post('/register', credentialLimiter, register);
  router.post(
    '/login',
    credentialLimiter,
    body('email')
      .isString()
      .trim()
      .isEmail()
      .withMessage('Enter a valid email address')
      .isLength({ max: 254 })
      .not()
      .isObject(),
    body('password')
      .isString()
      .isLength({ min: 6, max: 128 })
      .withMessage('Password must be between 6 and 128 characters')
      .not()
      .isObject(),
    validate,
    login
  );

  // Mobile OTP Auth (Public, rate-limited)
  router.get('/otp/status', otpHandlers.otpStatus);
  router.post('/otp/request', otpRequestLimiter, otpHandlers.otpRequest);
  router.post('/otp/resend', otpRequestLimiter, otpHandlers.otpRequest);
  router.post('/otp/verify', otpVerifyLimiter, otpHandlers.otpVerify);

  // Email OTP Auth (Public, rate-limited) — Resend-based, free tier
  router.post('/otp/email/request', emailOtpRequestLimiter, requestEmailOtp);
  router.post('/otp/email/verify', otpVerifyLimiter, verifyEmailOtp);

  // WhatsApp OTP Auth (Public, rate-limited) — Baileys wa.me click-to-chat
  router.post('/otp/whatsapp/request', whatsappOtpRequestLimiter, requestWhatsAppOtp);
  router.post('/otp/whatsapp/verify', otpVerifyLimiter, verifyWhatsAppOtp);

  // WhatsApp inbound webhook (called by Baileys bot) — rate limited
  router.post('/otp/whatsapp/verify-inbound', webhookLimiter, verifyInboundWebhook);

  // Google Sign-In (Public, rate-limited)
  router.post('/google', credentialLimiter, googleLogin);

  // Protected
  router.get('/me', protect, getMe);

  return router;
};

const defaultRouter = createAuthRouter();
defaultRouter.createAuthRouter = createAuthRouter;

module.exports = defaultRouter;
