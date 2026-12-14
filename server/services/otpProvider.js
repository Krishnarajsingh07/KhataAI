const crypto = require('crypto');
const axios = require('axios');

const DEFAULT_MSG91_BASE_URL = 'https://control.msg91.com/api/v5';
const DEFAULT_TWOFACTOR_BASE_URL = 'https://2factor.in/API/V1';

class OtpServiceError extends Error {
  constructor(statusCode, code, message, meta = {}) {
    super(message);
    this.name = 'OtpServiceError';
    this.statusCode = statusCode;
    this.code = code;
    this.meta = meta;
  }
}

const parsePositiveInt = (raw, fallback) => {
  const num = Number.parseInt(String(raw ?? ''), 10);
  return Number.isFinite(num) && num > 0 ? num : fallback;
};

const stripTrailingSlash = (url) => String(url || '').replace(/\/+$/, '');

const resolveProviderName = (env) => {
  const explicit = String(env.OTP_PROVIDER || '').trim().toLowerCase();
  if (explicit === 'msg91' || explicit === '2factor' || explicit === 'twofactor') {
    return explicit === '2factor' ? 'twofactor' : explicit;
  }
  if (String(env.MSG91_AUTH_KEY || '').trim() && String(env.MSG91_TEMPLATE_ID || '').trim()) {
    return 'msg91';
  }
  if (String(env.TWOFACTOR_API_KEY || '').trim()) {
    return 'twofactor';
  }
  return explicit;
};

const readOtpConfig = (env = process.env) => {
  const provider = resolveProviderName(env);
  const msg91AuthKey = String(env.MSG91_AUTH_KEY || '').trim();
  const msg91TemplateId = String(env.MSG91_TEMPLATE_ID || '').trim();
  const twoFactorApiKey = String(env.TWOFACTOR_API_KEY || '').trim();
  const twoFactorTemplateName = String(env.TWOFACTOR_TEMPLATE_NAME || '').trim();

  const missing = [];
  if (!provider) {
    missing.push('OTP_PROVIDER');
  } else if (provider === 'msg91') {
    if (!msg91AuthKey) missing.push('MSG91_AUTH_KEY');
    if (!msg91TemplateId) missing.push('MSG91_TEMPLATE_ID');
  } else if (provider === 'twofactor') {
    if (!twoFactorApiKey) missing.push('TWOFACTOR_API_KEY');
  } else {
    missing.push('OTP_PROVIDER (supported: msg91, twofactor)');
  }

  return {
    provider,
    configured: (provider === 'msg91' || provider === 'twofactor') && missing.length === 0,
    missing,
    msg91AuthKey,
    msg91TemplateId,
    msg91BaseUrl: stripTrailingSlash(env.MSG91_BASE_URL || DEFAULT_MSG91_BASE_URL),
    twoFactorApiKey,
    twoFactorTemplateName,
    twoFactorBaseUrl: stripTrailingSlash(env.TWOFACTOR_BASE_URL || DEFAULT_TWOFACTOR_BASE_URL),
    expirySeconds: parsePositiveInt(env.OTP_EXPIRY_SECONDS, 300),
    resendCooldownSeconds: parsePositiveInt(env.OTP_RESEND_COOLDOWN_SECONDS, 30),
    maxRequestsPerWindow: parsePositiveInt(env.OTP_MAX_REQUESTS_PER_WINDOW, 5),
    requestWindowMinutes: parsePositiveInt(env.OTP_REQUEST_WINDOW_MINUTES, 15),
    maxVerifyAttempts: parsePositiveInt(env.OTP_MAX_VERIFY_ATTEMPTS, 5),
    otpLength: 6,
  };
};

const describeOtpProvider = (env = process.env) => {
  const cfg = readOtpConfig(env);
  return {
    configured: cfg.configured,
    provider: cfg.provider || null,
    missing: cfg.missing,
    expirySeconds: cfg.expirySeconds,
    resendCooldownSeconds: cfg.resendCooldownSeconds,
    maxVerifyAttempts: cfg.maxVerifyAttempts,
  };
};

const redactSecrets = (text, env = process.env) => {
  let out = String(text || '');
  const secrets = [
    env.MSG91_AUTH_KEY,
    env.TWOFACTOR_API_KEY,
    env.JWT_SECRET,
    env.OTP_SESSION_SECRET,
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean);

  for (const secret of secrets) {
    out = out.split(secret).join('[REDACTED]');
    out = out.split(encodeURIComponent(secret)).join('[REDACTED]');
  }
  return out;
};

const deriveSessionKey = (env = process.env) => {
  const rawSecret = String(env.OTP_SESSION_SECRET || env.JWT_SECRET || '').trim();
  if (!rawSecret) {
    throw new OtpServiceError(500, 'OTP_CONFIG_ERROR', 'Server security key is missing.');
  }
  return crypto.createHash('sha256').update(rawSecret).digest();
};

const encryptSessionId = (plainText, env = process.env) => {
  if (!plainText) return null;
  const key = deriveSessionKey(env);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
};

const decryptSessionId = (payload, env = process.env) => {
  if (!payload) return null;
  const parts = String(payload).split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new OtpServiceError(400, 'OTP_INVALID_SESSION', 'Invalid OTP session.');
  }
  try {
    const [, ivHex, tagHex, dataHex] = parts;
    const key = deriveSessionKey(env);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    throw new OtpServiceError(400, 'OTP_INVALID_SESSION', 'Invalid OTP session.');
  }
};

const mapHttpError = (err) => {
  if (err instanceof OtpServiceError) return err;
  if (err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT') {
    return new OtpServiceError(504, 'OTP_PROVIDER_TIMEOUT', 'SMS provider timed out. Please try again.');
  }
  if (err?.response) {
    return new OtpServiceError(502, 'OTP_PROVIDER_ERROR', 'Unable to reach OTP service right now. Please try again.');
  }
  return new OtpServiceError(502, 'OTP_PROVIDER_UNREACHABLE', 'Unable to connect to SMS provider. Please try again.');
};

const createOtpProvider = ({ httpClient = null, getEnv = () => process.env } = {}) => {
  const client = httpClient || axios.create({ timeout: 10000 });

  const requireConfigured = () => {
    const env = getEnv();
    const cfg = readOtpConfig(env);
    if (!cfg.configured) {
      throw new OtpServiceError(
        503,
        'OTP_NOT_CONFIGURED',
        'OTP service is not configured on the server yet. Please sign in with email and password.'
      );
    }
    return { cfg, env };
  };

  const sendOtp = async ({ msisdn, isResendActive = false }) => {
    const { cfg } = requireConfigured();

    try {
      if (cfg.provider === 'msg91') {
        const res = isResendActive
          ? await client.get(`${cfg.msg91BaseUrl}/otp/retry`, {
              headers: { authkey: cfg.msg91AuthKey },
              params: { mobile: msisdn, retrytype: 'text' },
            })
          : await client.post(`${cfg.msg91BaseUrl}/otp`, null, {
              headers: { authkey: cfg.msg91AuthKey },
              params: {
                template_id: cfg.msg91TemplateId,
                mobile: msisdn,
                otp_expiry: Math.max(1, Math.ceil(cfg.expirySeconds / 60)),
                otp_length: cfg.otpLength,
              },
            });

        if (res?.data?.type !== 'success') {
          throw new OtpServiceError(502, 'OTP_DELIVERY_FAILED', 'Could not send OTP right now. Please try again.');
        }

        return {
          provider: 'msg91',
          sessionId: null,
        };
      }

      const templateSegment = cfg.twoFactorTemplateName
        ? `/${encodeURIComponent(cfg.twoFactorTemplateName)}`
        : '';
      const url = `${cfg.twoFactorBaseUrl}/${encodeURIComponent(cfg.twoFactorApiKey)}/SMS/${encodeURIComponent(msisdn)}/AUTOGEN${templateSegment}`;
      const res = await client.get(url);

      if (res?.data?.Status !== 'Success' || !res?.data?.Details) {
        throw new OtpServiceError(502, 'OTP_DELIVERY_FAILED', 'Could not send OTP right now. Please try again.');
      }

      return {
        provider: 'twofactor',
        sessionId: String(res.data.Details),
      };
    } catch (err) {
      throw mapHttpError(err);
    }
  };

  const verifyOtp = async ({ msisdn, sessionId, otp }) => {
    const { cfg } = requireConfigured();

    try {
      if (cfg.provider === 'msg91') {
        const res = await client.get(`${cfg.msg91BaseUrl}/otp/verify`, {
          headers: { authkey: cfg.msg91AuthKey },
          params: { otp, mobile: msisdn },
        });

        if (res?.data?.type === 'success') {
          return { verified: true, expired: false };
        }
        const detail = String(res?.data?.message || '');
        return {
          verified: false,
          expired: /expir/i.test(detail),
        };
      }

      if (!sessionId) {
        return { verified: false, expired: true };
      }

      const url = `${cfg.twoFactorBaseUrl}/${encodeURIComponent(cfg.twoFactorApiKey)}/SMS/VERIFY/${encodeURIComponent(sessionId)}/${encodeURIComponent(otp)}`;
      const res = await client.get(url);

      if (res?.data?.Status === 'Success' && /matched/i.test(String(res?.data?.Details || ''))) {
        return { verified: true, expired: false };
      }

      const detail = String(res?.data?.Details || '');
      return {
        verified: false,
        expired: /expir/i.test(detail),
      };
    } catch (err) {
      // Some gateways return HTTP 400 with Status: Error on OTP mismatch/expiry.
      const status = err?.response?.status;
      const body = err?.response?.data;
      if (status === 400 || status === 422) {
        const msg = String(body?.Details || body?.message || '');
        if (/mismatch|invalid|incorrect|wrong|otp/i.test(msg)) {
          return { verified: false, expired: /expir/i.test(msg) };
        }
      }
      throw mapHttpError(err);
    }
  };

  return {
    sendOtp,
    verifyOtp,
    requireConfigured,
    getConfig: () => readOtpConfig(getEnv()),
    describe: () => describeOtpProvider(getEnv()),
  };
};

module.exports = {
  OtpServiceError,
  readOtpConfig,
  describeOtpProvider,
  redactSecrets,
  encryptSessionId,
  decryptSessionId,
  createOtpProvider,
};
