const axios = require('axios');
const { readOtpConfig, redactSecrets } = require('./otpProvider');

/**
 * Phase 5 — Transactional SMS sender.
 *
 * Reuses the SAME provider credentials already configured for OTP
 * (MSG91 / 2Factor) — no new provider or package is introduced. When the
 * provider is not configured this module NEVER fakes a successful send:
 * it returns `{ success:false, configured:false, reason }` so the reminder
 * delivery path stays honest.
 */

const stripTrailingSlash = (url) => String(url || '').replace(/\/+$/, '');

const resolveSender = (env = process.env) => String(env.SMS_SENDER_ID || '').trim();

const readSmsConfig = (env = process.env) => {
  const otp = readOtpConfig(env);
  const senderId = resolveSender(env);
  const msg91TemplateId = String(env.MSG91_SMS_TEMPLATE_ID || '').trim();

  const missing = [];
  if (!otp.provider) {
    missing.push('OTP_PROVIDER');
  } else if (otp.provider === 'msg91') {
    if (!otp.msg91AuthKey) missing.push('MSG91_AUTH_KEY');
    if (!msg91TemplateId) missing.push('MSG91_SMS_TEMPLATE_ID');
  } else if (otp.provider === 'twofactor') {
    if (!otp.twoFactorApiKey) missing.push('TWOFACTOR_API_KEY');
    if (!senderId) missing.push('SMS_SENDER_ID');
  }

  return {
    provider: otp.provider || null,
    configured:
      (otp.provider === 'msg91' || otp.provider === 'twofactor') && missing.length === 0,
    missing,
    msg91AuthKey: otp.msg91AuthKey,
    msg91BaseUrl: otp.msg91BaseUrl,
    msg91TemplateId,
    twoFactorApiKey: otp.twoFactorApiKey,
    twoFactorBaseUrl: otp.twoFactorBaseUrl,
    senderId,
  };
};

const describeSmsProvider = (env = process.env) => {
  const cfg = readSmsConfig(env);
  return {
    configured: cfg.configured,
    provider: cfg.provider,
    senderId: cfg.senderId || null,
    missing: cfg.missing,
  };
};

const normalizeRecipient = (to) => {
  const digits = String(to || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return digits;
};

/**
 * Sends a transactional SMS. Returns an honest result object:
 *   - unconfigured  -> { success:false, configured:false, reason }
 *   - provider error-> { success:false, configured:true,  reason }
 *   - delivered     -> { success:true,  configured:true,  messageId }
 */
const sendTransactionalSms = async ({ to, message, env = process.env, httpClient = axios } = {}) => {
  const cfg = readSmsConfig(env);
  const recipient = normalizeRecipient(to);
  const text = String(message || '').trim();

  if (!recipient || recipient.length < 12) {
    return { success: false, configured: cfg.configured, reason: 'Invalid recipient phone number.' };
  }
  if (!text) {
    return { success: false, configured: cfg.configured, reason: 'Message body is empty.' };
  }
  if (!cfg.configured) {
    return {
      success: false,
      configured: false,
      provider: cfg.provider,
      reason: `SMS provider is not configured (missing: ${cfg.missing.join(', ') || 'credentials'}).`,
    };
  }

  try {
    if (cfg.provider === 'msg91') {
      const url = `${stripTrailingSlash(cfg.msg91BaseUrl)}/flow`;
      const response = await httpClient.post(
        url,
        {
          template_id: cfg.msg91TemplateId,
          sender: cfg.senderId || undefined,
          recipients: [{ mobiles: recipient, VAR1: text, message: text }],
        },
        { headers: { authkey: cfg.msg91AuthKey, 'Content-Type': 'application/json' } }
      );
      return {
        success: true,
        configured: true,
        provider: 'msg91',
        messageId: response?.data?.message || null,
        raw: response?.data,
      };
    }

    // 2Factor transactional SMS
    const url = `${stripTrailingSlash(cfg.twoFactorBaseUrl)}/${cfg.twoFactorApiKey}/ADDON_SERVICES/SEND/TSMS`;
    const response = await httpClient.post(url, {
      From: cfg.senderId,
      To: recipient,
      Msg: text,
    });
    const ok = String(response?.data?.Status || '').toLowerCase() === 'success';
    return {
      success: ok,
      configured: true,
      provider: 'twofactor',
      messageId: response?.data?.Details || null,
      reason: ok ? '' : String(response?.data?.Details || '2Factor rejected the SMS request.'),
      raw: response?.data,
    };
  } catch (error) {
    const detail = error?.response?.data || error?.message || 'Unknown SMS provider error';
    return {
      success: false,
      configured: true,
      provider: cfg.provider,
      reason: redactSecrets(typeof detail === 'string' ? detail : JSON.stringify(detail), env),
    };
  }
};

module.exports = {
  describeSmsProvider,
  readSmsConfig,
  normalizeRecipient,
  sendTransactionalSms,
};
