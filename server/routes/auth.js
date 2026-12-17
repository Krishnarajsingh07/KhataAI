const express = require('express');
const { register, login, getMe } = require('../controllers/authController');
const { otpStatus, otpRequest, otpVerify } = require('../controllers/otpController');
const protect = require('../middleware/protect');
const { createRateLimiter } = require('../middleware/rateLimiter');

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
  router.post('/login',    credentialLimiter, login);

  // Mobile OTP Auth (Public, rate-limited)
  router.get('/otp/status', otpHandlers.otpStatus);
  router.post('/otp/request', otpRequestLimiter, otpHandlers.otpRequest);
  router.post('/otp/resend', otpRequestLimiter, otpHandlers.otpRequest);
  router.post('/otp/verify', otpVerifyLimiter, otpHandlers.otpVerify);

  // Protected
  router.get('/me', protect, getMe);

  return router;
};

const defaultRouter = createAuthRouter();
defaultRouter.createAuthRouter = createAuthRouter;

module.exports = defaultRouter;
