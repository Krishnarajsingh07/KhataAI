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

  // Public
  router.post('/register', register);
  router.post('/login', login);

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
