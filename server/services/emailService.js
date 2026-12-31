'use strict';

const crypto = require('crypto');
const { Resend } = require('resend');

let resendClient = null;

function getResend() {
  if (!resendClient) {
    const apiKey = process.env.EMAIL_PROVIDER_API_KEY;
    if (!apiKey) return null;
    resendClient = new Resend(apiKey);
  }
  return resendClient;
}

const fromEmail = process.env.EMAIL_FROM || 'Khata AI <onboarding@resend.dev>';

const OTP_CODE_REGEX = /^\d{6}$/;

/**
 * Generate a 6-digit numeric OTP.
 */
function generateOtp() {
  return String(crypto.randomInt(100000, 999999)).padStart(6, '0');
}

function hashOtp(otp) {
  return crypto.createHash('sha256').update(otp).digest('hex');
}

function otpTtlMinutes() {
  const minutes = Number.parseInt(process.env.OTP_TTL_MINUTES || '10', 10);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 10;
}

function isConfigured() {
  return Boolean(process.env.EMAIL_PROVIDER_API_KEY);
}

/**
 * Send the OTP email via Resend.
 * Returns { success: true } or throws on failure.
 */
async function sendOtpEmail({ to, otp }) {
  const client = getResend();
  if (!client) {
    const err = new Error('Email provider not configured');
    err.statusCode = 501;
    err.code = 'OTP_NOT_CONFIGURED';
    throw err;
  }

  const { data, error } = await client.emails.send({
    from: fromEmail,
    to: [to],
    subject: `Your Khata AI login code: ${otp}`,
    html: `
      <div style="font-family:sans-serif; line-height:1.5; color:#1E1B4B;">
        <h2 style="margin:0 0 12px; font-size:20px;">Your Khata AI login code</h2>
        <p style="margin:0 0 12px; font-size:14px;">
          Use the code below to sign in. It expires in ${otpTtlMinutes()} minutes.
        </p>
        <div style="font-size:28px; font-weight:bold; letter-spacing:8px; color:#5946D2; padding:16px; border:1px dashed #C7D2FE; border-radius:8px; text-align:center;">
          ${otp}
        </div>
        <p style="margin:12px 0 0; font-size:12px; color:#78716C;">
          If you didn’t request this, you can safely ignore this email.
        </p>
      </div>
    `,
    text: `Your Khata AI login code is: ${otp}. It expires in ${otpTtlMinutes()} minutes.`,
  });

  if (error) {
    const err = new Error(`Resend send failed: ${error.message}`);
    err.statusCode = 502;
    err.code = 'EMAIL_SEND_FAILED';
    throw err;
  }

  return { success: true, id: data && data.id ? data.id : null };
}

module.exports = {
  Resend,
  getResend,
  generateOtp,
  hashOtp,
  otpTtlMinutes,
  isConfigured,
  sendOtpEmail,
  OTP_CODE_REGEX,
};
