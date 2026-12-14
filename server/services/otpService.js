const OtpChallenge = require('../models/OtpChallenge');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const { normalizeIndianPhone } = require('../utils/phone');
const {
  OtpServiceError,
  createOtpProvider,
  encryptSessionId,
  decryptSessionId,
} = require('./otpProvider');

const OTP_CODE_REGEX = /^\d{6}$/;

const createMongooseChallengeStore = () => ({
  findByPhone: (phone) => OtpChallenge.findOne({ phone }).lean(),
  upsertChallenge: (data) =>
    OtpChallenge.findOneAndUpdate(
      { phone: data.phone },
      { $set: data },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).lean(),
  recordAttempt: (phone, nowDate) =>
    OtpChallenge.findOneAndUpdate(
      {
        phone,
        consumedAt: null,
        expiresAt: { $gt: nowDate },
        $expr: { $lt: ['$attempts', '$maxAttempts'] },
      },
      { $inc: { attempts: 1 } },
      { returnDocument: 'after' }
    ).lean(),
  markConsumed: (phone, nowDate) =>
    OtpChallenge.findOneAndUpdate(
      { phone, consumedAt: null },
      { $set: { consumedAt: nowDate } },
      { returnDocument: 'after' }
    ).lean(),
});

const createMongooseUserRepo = () => ({
  findByPhone: (phone) => User.findOne({ phone }).sort({ createdAt: 1 }).lean(),
});

const createOtpService = ({
  provider = createOtpProvider(),
  challengeStore = createMongooseChallengeStore(),
  userRepo = createMongooseUserRepo(),
  tokenGenerator = generateToken,
  nowFn = () => Date.now(),
  getEnv = () => process.env,
} = {}) => {
  const requestOtp = async ({ phone, countryCode = '+91' } = {}) => {
    const normalized = normalizeIndianPhone(phone, countryCode);
    if (!normalized.valid) {
      throw new OtpServiceError(400, 'INVALID_PHONE', normalized.message);
    }

    const { cfg, env } = provider.requireConfigured();

    const user = await userRepo.findByPhone(normalized.phone10);
    if (!user) {
      throw new OtpServiceError(
        404,
        'USER_NOT_FOUND',
        'No account found with this mobile number. Please sign up first.'
      );
    }

    const now = nowFn();
    const nowDate = new Date(now);
    const existing = await challengeStore.findByPhone(normalized.phone10);

    if (existing?.lastSentAt) {
      const elapsedMs = now - new Date(existing.lastSentAt).getTime();
      const cooldownMs = cfg.resendCooldownSeconds * 1000;
      if (elapsedMs < cooldownMs) {
        const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
        throw new OtpServiceError(
          429,
          'OTP_COOLDOWN',
          `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
          { retryAfterSeconds }
        );
      }
    }

    const windowMs = cfg.requestWindowMinutes * 60 * 1000;
    const withinWindow =
      existing?.requestWindowStart &&
      now - new Date(existing.requestWindowStart).getTime() < windowMs;

    if (withinWindow && existing.requestCount >= cfg.maxRequestsPerWindow) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((windowMs - (now - new Date(existing.requestWindowStart).getTime())) / 1000)
      );
      throw new OtpServiceError(
        429,
        'OTP_RATE_LIMITED',
        'Too many OTP requests for this mobile number. Please try again later.',
        { retryAfterSeconds }
      );
    }

    const isResendActive = Boolean(
      existing &&
        existing.provider === cfg.provider &&
        !existing.consumedAt &&
        new Date(existing.expiresAt).getTime() > now
    );

    const delivery = await provider.sendOtp({
      msisdn: normalized.msisdn,
      isResendActive,
    });

    const providerSessionCipher = delivery.sessionId
      ? encryptSessionId(delivery.sessionId, env)
      : null;

    await challengeStore.upsertChallenge({
      phone: normalized.phone10,
      provider: delivery.provider,
      providerSessionCipher,
      expiresAt: new Date(now + cfg.expirySeconds * 1000),
      lastSentAt: nowDate,
      requestWindowStart: withinWindow ? new Date(existing.requestWindowStart) : nowDate,
      requestCount: withinWindow ? existing.requestCount + 1 : 1,
      attempts: 0,
      maxAttempts: cfg.maxVerifyAttempts,
      consumedAt: null,
    });

    return {
      success: true,
      message: 'OTP sent successfully.',
      phone: normalized.phone10,
      expiresInSeconds: cfg.expirySeconds,
      cooldownSeconds: cfg.resendCooldownSeconds,
    };
  };

  const verifyOtp = async ({ phone, countryCode = '+91', otp } = {}) => {
    const normalized = normalizeIndianPhone(phone, countryCode);
    if (!normalized.valid) {
      throw new OtpServiceError(400, 'INVALID_PHONE', normalized.message);
    }

    const cleanOtp = String(otp ?? '').trim();
    if (!OTP_CODE_REGEX.test(cleanOtp)) {
      throw new OtpServiceError(400, 'INVALID_OTP_FORMAT', 'Enter a valid 6-digit numeric OTP.');
    }

    const { env } = provider.requireConfigured();

    const now = nowFn();
    const nowDate = new Date(now);
    const challenge = await challengeStore.findByPhone(normalized.phone10);

    if (!challenge) {
      throw new OtpServiceError(400, 'OTP_NOT_REQUESTED', 'No active OTP found. Please request a new OTP.');
    }
    if (challenge.consumedAt) {
      throw new OtpServiceError(400, 'OTP_ALREADY_USED', 'This OTP is no longer active. Please request a new OTP.');
    }
    if (new Date(challenge.expiresAt).getTime() <= now) {
      throw new OtpServiceError(410, 'OTP_EXPIRED', 'OTP has expired. Please request a new OTP.');
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      throw new OtpServiceError(
        429,
        'OTP_ATTEMPTS_EXCEEDED',
        'Too many failed OTP attempts. Please request a new OTP.'
      );
    }

    const updatedChallenge = await challengeStore.recordAttempt(normalized.phone10, nowDate);
    if (!updatedChallenge) {
      throw new OtpServiceError(
        429,
        'OTP_ATTEMPTS_EXCEEDED',
        'OTP verification unavailable. Please request a new OTP.'
      );
    }

    const sessionId = challenge.providerSessionCipher
      ? decryptSessionId(challenge.providerSessionCipher, env)
      : null;

    const result = await provider.verifyOtp({
      msisdn: normalized.msisdn,
      sessionId,
      otp: cleanOtp,
    });

    if (result.expired) {
      await challengeStore.markConsumed(normalized.phone10, nowDate);
      throw new OtpServiceError(410, 'OTP_EXPIRED', 'OTP has expired. Please request a new OTP.');
    }

    if (!result.verified) {
      const remainingAttempts = Math.max(0, updatedChallenge.maxAttempts - updatedChallenge.attempts);
      if (remainingAttempts === 0) {
        await challengeStore.markConsumed(normalized.phone10, nowDate);
        throw new OtpServiceError(
          429,
          'OTP_ATTEMPTS_EXCEEDED',
          'Too many failed OTP attempts. Please request a new OTP.',
          { remainingAttempts: 0 }
        );
      }
      throw new OtpServiceError(
        400,
        'OTP_INVALID',
        `Invalid OTP. ${remainingAttempts} attempt(s) remaining.`,
        { remainingAttempts }
      );
    }

    const consumed = await challengeStore.markConsumed(normalized.phone10, nowDate);
    if (!consumed) {
      throw new OtpServiceError(400, 'OTP_ALREADY_USED', 'This OTP has already been used.');
    }

    const user = await userRepo.findByPhone(normalized.phone10);
    if (!user) {
      throw new OtpServiceError(404, 'USER_NOT_FOUND', 'Account not found.');
    }

    const token = tokenGenerator(user._id);
    return {
      success: true,
      message: 'OTP verified successfully.',
      token,
      user,
    };
  };

  return {
    requestOtp,
    verifyOtp,
    getStatus: () => provider.describe(),
  };
};

module.exports = {
  createOtpService,
  defaultOtpService: createOtpService(),
};
