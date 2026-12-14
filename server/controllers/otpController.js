const mongoose = require('mongoose');
const { userPayload } = require('./authController');
const { normalizeIndianPhone } = require('../utils/phone');
const { OtpServiceError, redactSecrets } = require('../services/otpProvider');
const { defaultOtpService } = require('../services/otpService');

const OTP_CODE_REGEX = /^\d{6}$/;

const createOtpController = ({
  otpService = defaultOtpService,
  checkDbReady = () => mongoose.connection.readyState === 1,
} = {}) => {
  const sendServiceError = (res, err, logLabel) => {
    if (err instanceof OtpServiceError) {
      return res.status(err.statusCode).json({
        success: false,
        code: err.code,
        message: err.message,
        ...err.meta,
      });
    }
    console.error(`${logLabel} error:`, redactSecrets(err?.message || 'Unexpected error'));
    return res.status(500).json({
      success: false,
      code: 'OTP_INTERNAL_ERROR',
      message: 'Unable to process OTP request right now.',
    });
  };

  // GET /api/auth/otp/status
  const otpStatus = (req, res) => {
    const status = otpService.getStatus();
    return res.status(200).json({
      success: true,
      ...status,
    });
  };

  // POST /api/auth/otp/request (and /resend)
  const otpRequest = async (req, res) => {
    try {
      const { phone, countryCode = '+91' } = req.body || {};

      const normalized = normalizeIndianPhone(phone, countryCode);
      if (!normalized.valid) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_PHONE',
          message: normalized.message,
        });
      }

      if (!otpService.getStatus().configured) {
        return res.status(503).json({
          success: false,
          code: 'OTP_NOT_CONFIGURED',
          message: 'OTP service is not configured on the server yet. Please sign in with email and password.',
        });
      }

      if (!checkDbReady()) {
        return res.status(503).json({
          success: false,
          code: 'DB_UNAVAILABLE',
          message: 'Database not connected. Please try again later.',
        });
      }

      const result = await otpService.requestOtp({ phone, countryCode });
      return res.status(200).json(result);
    } catch (err) {
      return sendServiceError(res, err, 'otpRequest');
    }
  };

  // POST /api/auth/otp/verify
  const otpVerify = async (req, res) => {
    try {
      const { phone, countryCode = '+91', otp } = req.body || {};

      const normalized = normalizeIndianPhone(phone, countryCode);
      if (!normalized.valid) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_PHONE',
          message: normalized.message,
        });
      }

      if (!OTP_CODE_REGEX.test(String(otp ?? '').trim())) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_OTP_FORMAT',
          message: 'Enter a valid 6-digit numeric OTP.',
        });
      }

      if (!otpService.getStatus().configured) {
        return res.status(503).json({
          success: false,
          code: 'OTP_NOT_CONFIGURED',
          message: 'OTP service is not configured on the server yet. Please sign in with email and password.',
        });
      }

      if (!checkDbReady()) {
        return res.status(503).json({
          success: false,
          code: 'DB_UNAVAILABLE',
          message: 'Database not connected. Please try again later.',
        });
      }

      const result = await otpService.verifyOtp({ phone, countryCode, otp });
      return res.status(200).json({
        success: true,
        message: result.message,
        token: result.token,
        user: userPayload(result.user),
      });
    } catch (err) {
      return sendServiceError(res, err, 'otpVerify');
    }
  };

  return { otpStatus, otpRequest, otpVerify };
};

const defaultController = createOtpController();

module.exports = {
  ...defaultController,
  createOtpController,
};
