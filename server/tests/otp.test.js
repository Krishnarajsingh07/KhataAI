const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');

const { normalizeIndianPhone } = require('../utils/phone');
const {
  createOtpProvider,
  decryptSessionId,
  redactSecrets,
} = require('../services/otpProvider');
const { createOtpService } = require('../services/otpService');
const { createOtpController } = require('../controllers/otpController');
const { createAuthRouter } = require('../routes/auth');
const OtpChallenge = require('../models/OtpChallenge');
const realApp = require('../app');

const createInMemoryChallengeStore = () => {
  const map = new Map();

  return {
    _map: map,
    async findByPhone(phone) {
      const rec = map.get(phone);
      return rec ? { ...rec } : null;
    },
    async upsertChallenge(data) {
      const rec = { ...data };
      map.set(data.phone, rec);
      return { ...rec };
    },
    async recordAttempt(phone, nowDate) {
      const rec = map.get(phone);
      if (
        !rec ||
        rec.consumedAt !== null ||
        new Date(rec.expiresAt).getTime() <= nowDate.getTime() ||
        rec.attempts >= rec.maxAttempts
      ) {
        return null;
      }
      rec.attempts += 1;
      return { ...rec };
    },
    async markConsumed(phone, nowDate) {
      const rec = map.get(phone);
      if (!rec || rec.consumedAt !== null) {
        return null;
      }
      rec.consumedAt = nowDate;
      return { ...rec };
    },
  };
};

const listenApp = (expressApp) =>
  new Promise((resolve) => {
    const server = http.createServer(expressApp);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });

const jsonRequest = async (url, { method = 'GET', body } = {}) => {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
};

test('Indian mobile phone validation accepts valid formats and rejects invalid ones', () => {
  assert.deepEqual(normalizeIndianPhone('9876543210'), {
    valid: true,
    phone10: '9876543210',
    e164: '+919876543210',
    msisdn: '919876543210',
  });
  assert.equal(normalizeIndianPhone('+91 98765 43210').phone10, '9876543210');
  assert.equal(normalizeIndianPhone('919876543210').phone10, '9876543210');

  assert.equal(normalizeIndianPhone('').valid, false);
  assert.equal(normalizeIndianPhone('5876543210').valid, false);
  assert.equal(normalizeIndianPhone('98765').valid, false);
  assert.equal(normalizeIndianPhone('98765432109').valid, false);
  assert.equal(normalizeIndianPhone('abcdefghij').valid, false);
  assert.equal(normalizeIndianPhone('9876543210', '+1').valid, false);
});

test('Unconfigured app routes fail safely with 503 OTP_NOT_CONFIGURED and preserve login route', async () => {
  const prevProvider = process.env.OTP_PROVIDER;
  const prevMsgKey = process.env.MSG91_AUTH_KEY;
  const prevMsgTpl = process.env.MSG91_TEMPLATE_ID;
  const prevTfKey = process.env.TWOFACTOR_API_KEY;
  delete process.env.OTP_PROVIDER;
  delete process.env.MSG91_AUTH_KEY;
  delete process.env.MSG91_TEMPLATE_ID;
  delete process.env.TWOFACTOR_API_KEY;

  const srv = await listenApp(realApp);
  try {
    const statusRes = await jsonRequest(`${srv.baseUrl}/api/auth/otp/status`);
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.configured, false);

    const reqInvalid = await jsonRequest(`${srv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '12345' },
    });
    assert.equal(reqInvalid.status, 400);
    assert.equal(reqInvalid.data.code, 'INVALID_PHONE');

    const reqUnconfigured = await jsonRequest(`${srv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '9876543210' },
    });
    assert.equal(reqUnconfigured.status, 503);
    assert.equal(reqUnconfigured.data.code, 'OTP_NOT_CONFIGURED');
    assert.match(reqUnconfigured.data.message, /not configured on the server yet/i);

    const verifyBadOtp = await jsonRequest(`${srv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      body: { phone: '9876543210', otp: '12ab' },
    });
    assert.equal(verifyBadOtp.status, 400);
    assert.equal(verifyBadOtp.data.code, 'INVALID_OTP_FORMAT');

    const verifyUnconfigured = await jsonRequest(`${srv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      body: { phone: '9876543210', otp: '654321' },
    });
    assert.equal(verifyUnconfigured.status, 503);
    assert.equal(verifyUnconfigured.data.code, 'OTP_NOT_CONFIGURED');

    const emailLoginValidation = await jsonRequest(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      body: { email: '', password: '' },
    });
    assert.equal(emailLoginValidation.status, 400);
    assert.equal(emailLoginValidation.data.message, 'Email and password are required.');
  } finally {
    await srv.close();
    if (prevProvider !== undefined) process.env.OTP_PROVIDER = prevProvider;
    if (prevMsgKey !== undefined) process.env.MSG91_AUTH_KEY = prevMsgKey;
    if (prevMsgTpl !== undefined) process.env.MSG91_TEMPLATE_ID = prevMsgTpl;
    if (prevTfKey !== undefined) process.env.TWOFACTOR_API_KEY = prevTfKey;
  }
});

test('MSG91 OTP delivery, verification, JWT issuance, expiry, brute-force, resend cooldown & limits', async () => {
  const gatewayCalls = [];
  let activeGatewayOtp = '492817';
  let gatewayDown = false;

  const mockMsg91 = express();
  mockMsg91.post('/api/v5/otp', (req, res) => {
    gatewayCalls.push({ path: req.path, headers: req.headers, query: req.query, url: req.originalUrl });
    if (gatewayDown) return res.status(502).json({ type: 'error', message: 'Gateway down' });
    return res.json({ type: 'success', message: 'req_123' });
  });
  mockMsg91.get('/api/v5/otp/retry', (req, res) => {
    gatewayCalls.push({ path: req.path, headers: req.headers, query: req.query, url: req.originalUrl });
    return res.json({ type: 'success', message: 'retry send successfully' });
  });
  mockMsg91.get('/api/v5/otp/verify', (req, res) => {
    gatewayCalls.push({ path: req.path, headers: req.headers, query: req.query, url: req.originalUrl });
    if (req.query.otp === activeGatewayOtp) {
      return res.json({ type: 'success', message: 'OTP verified success' });
    }
    return res.json({ type: 'error', message: 'OTP not match' });
  });

  const gatewaySrv = await listenApp(mockMsg91);
  let now = 1_700_000_000_000;
  const challengeStore = createInMemoryChallengeStore();
  const sampleUser = {
    _id: '507f1f77bcf86cd799439011',
    name: 'Ramesh Kirana',
    email: 'ramesh@example.com',
    phone: '9876543210',
    password: 'hashed_password_must_never_leak',
    createdAt: new Date(now),
  };

  const env = {
    OTP_PROVIDER: 'msg91',
    MSG91_AUTH_KEY: 'super_secret_msg91_key_value',
    MSG91_TEMPLATE_ID: 'tpl_987',
    MSG91_BASE_URL: `${gatewaySrv.baseUrl}/api/v5`,
    JWT_SECRET: 'test_jwt_secret_key_for_khataai',
    OTP_EXPIRY_SECONDS: '300',
    OTP_RESEND_COOLDOWN_SECONDS: '30',
    OTP_MAX_REQUESTS_PER_WINDOW: '3',
    OTP_REQUEST_WINDOW_MINUTES: '15',
    OTP_MAX_VERIFY_ATTEMPTS: '3',
  };

  const loggedOutput = [];
  const origLog = console.log;
  const origErr = console.error;
  console.log = (...args) => loggedOutput.push(args.join(' '));
  console.error = (...args) => loggedOutput.push(args.join(' '));

  const provider = createOtpProvider({ getEnv: () => env });
  const otpService = createOtpService({
    provider,
    challengeStore,
    userRepo: {
      async findByPhone(phone) {
        return phone === sampleUser.phone ? sampleUser : null;
      },
    },
    tokenGenerator: (id) => jwt.sign({ id }, env.JWT_SECRET, { expiresIn: '7d' }),
    nowFn: () => now,
    getEnv: () => env,
  });
  const otpCtrl = createOtpController({
    otpService,
    checkDbReady: () => true,
  });
  const app = express();
  app.use(express.json());
  app.use('/api/auth', createAuthRouter({ otpHandlers: otpCtrl, otpRequestMax: 20, otpVerifyMax: 20 }));
  const apiSrv = await listenApp(app);

  try {
    // 1. Unregistered mobile rejects with 404 without wasting SMS credits
    const unreg = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '9999988888' },
    });
    assert.equal(unreg.status, 404);
    assert.equal(unreg.data.code, 'USER_NOT_FOUND');
    assert.equal(gatewayCalls.length, 0);

    // 2. Valid delivery with +91 prefix
    const delivered = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '+91 9876543210' },
    });
    assert.equal(delivered.status, 200);
    assert.equal(delivered.data.success, true);
    assert.equal(delivered.data.phone, '9876543210');
    assert.equal(gatewayCalls.length, 1);
    assert.equal(gatewayCalls[0].headers.authkey, env.MSG91_AUTH_KEY);
    assert.equal(gatewayCalls[0].url.includes(env.MSG91_AUTH_KEY), false);

    // Challenge record never stores plaintext OTP
    const stored = challengeStore._map.get('9876543210');
    assert.equal(JSON.stringify(stored).includes(activeGatewayOtp), false);

    // 3. Resend within cooldown blocked with 429
    now += 10 * 1000;
    const tooSoon = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '9876543210' },
    });
    assert.equal(tooSoon.status, 429);
    assert.equal(tooSoon.data.code, 'OTP_COOLDOWN');
    assert.equal(tooSoon.data.retryAfterSeconds, 20);

    // 4. Incorrect OTP decrements attempts & rejects
    const wrongOtp = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      body: { phone: '9876543210', otp: '111111' },
    });
    assert.equal(wrongOtp.status, 400);
    assert.equal(wrongOtp.data.code, 'OTP_INVALID');
    assert.equal(wrongOtp.data.remainingAttempts, 2);
    assert.equal(wrongOtp.data.token, undefined);

    // 5. Correct OTP succeeds & issues verified JWT without password
    const validVerify = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      body: { phone: '9876543210', otp: activeGatewayOtp },
    });
    assert.equal(validVerify.status, 200);
    assert.equal(validVerify.data.success, true);
    assert.equal(validVerify.data.user.password, undefined);
    assert.equal(validVerify.data.user._id, sampleUser._id);
    const decoded = jwt.verify(validVerify.data.token, env.JWT_SECRET);
    assert.equal(decoded.id, sampleUser._id);

    // 6. Replay of already-consumed OTP fails
    const replay = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      body: { phone: '9876543210', otp: activeGatewayOtp },
    });
    assert.equal(replay.status, 400);
    assert.equal(replay.data.code, 'OTP_ALREADY_USED');

    // 7. Request new OTP after cooldown + test brute-force lockout (3 wrong attempts)
    now += 35 * 1000;
    const secondSend = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '9876543210' },
    });
    assert.equal(secondSend.status, 200);

    for (const code of ['000001', '000002']) {
      const fail = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/verify`, {
        method: 'POST',
        body: { phone: '9876543210', otp: code },
      });
      assert.equal(fail.status, 400);
    }
    const thirdFail = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      body: { phone: '9876543210', otp: '000003' },
    });
    assert.equal(thirdFail.status, 429);
    assert.equal(thirdFail.data.code, 'OTP_ATTEMPTS_EXCEEDED');

    // Even correct OTP is now rejected until a fresh OTP is sent
    const lockedCorrect = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      body: { phone: '9876543210', otp: activeGatewayOtp },
    });
    assert.equal(lockedCorrect.status, 400);
    assert.equal(lockedCorrect.data.code, 'OTP_ALREADY_USED');

    // 8. Third send inside 15-min window succeeds, then test expiry
    now += 35 * 1000;
    const thirdSend = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '9876543210' },
    });
    assert.equal(thirdSend.status, 200);

    // Fourth send inside 15-min window exceeds per-phone limit
    now += 35 * 1000;
    const overWindow = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '9876543210' },
    });
    assert.equal(overWindow.status, 429);
    assert.equal(overWindow.data.code, 'OTP_RATE_LIMITED');

    // Advance past 5-minute OTP TTL -> verify fails with 410 OTP_EXPIRED
    now += 310 * 1000;
    const expiredVerify = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      body: { phone: '9876543210', otp: activeGatewayOtp },
    });
    assert.equal(expiredVerify.status, 410);
    assert.equal(expiredVerify.data.code, 'OTP_EXPIRED');

    // 9. Provider failure handles safely without leaking keys
    now += 20 * 60 * 1000; // reset 15-min window
    gatewayDown = true;
    const gwFail = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '9876543210' },
    });
    assert.equal(gwFail.status, 502);
    assert.equal(JSON.stringify(gwFail.data).includes(env.MSG91_AUTH_KEY), false);

    // No OTP codes or secrets ever logged
    const combinedLogs = loggedOutput.join('\n');
    assert.equal(combinedLogs.includes(activeGatewayOtp), false);
    assert.equal(combinedLogs.includes(env.MSG91_AUTH_KEY), false);
  } finally {
    console.log = origLog;
    console.error = origErr;
    await apiSrv.close();
    await gatewaySrv.close();
  }
});

test('2Factor OTP flow encrypts session ID at rest, redacts API keys on errors, and enforces IP rate limit', async () => {
  const secretSessionId = 'SESSION-UUID-9988';
  const tfApiKey = 'super_secret_2factor_key_123';
  const expectedOtp = '739104';

  const mockTwoFactor = express();
  mockTwoFactor.get('/API/V1/:apiKey/SMS/:msisdn/AUTOGEN', (req, res) => {
    if (req.params.apiKey !== tfApiKey) {
      return res.status(401).json({ Status: 'Error', Details: 'Invalid key' });
    }
    return res.json({ Status: 'Success', Details: secretSessionId });
  });
  mockTwoFactor.get('/API/V1/:apiKey/SMS/VERIFY/:sessionId/:otp', (req, res) => {
    if (req.params.sessionId !== secretSessionId) {
      return res.status(400).json({ Status: 'Error', Details: 'Invalid session' });
    }
    if (req.params.otp === expectedOtp) {
      return res.json({ Status: 'Success', Details: 'OTP Matched' });
    }
    return res.status(400).json({ Status: 'Error', Details: 'OTP Mismatch' });
  });

  const tfSrv = await listenApp(mockTwoFactor);
  const env = {
    OTP_PROVIDER: 'twofactor',
    TWOFACTOR_API_KEY: tfApiKey,
    TWOFACTOR_BASE_URL: `${tfSrv.baseUrl}/API/V1`,
    JWT_SECRET: 'test_jwt_secret_2factor',
    OTP_RESEND_COOLDOWN_SECONDS: '30',
    OTP_MAX_REQUESTS_PER_WINDOW: '5',
    OTP_REQUEST_WINDOW_MINUTES: '15',
  };

  const challengeStore = createInMemoryChallengeStore();
  const sampleUser = {
    _id: '507f1f77bcf86cd799439022',
    name: 'Meera Stores',
    email: 'meera@example.com',
    phone: '9123456789',
    createdAt: new Date(),
  };

  const otpService = createOtpService({
    provider: createOtpProvider({ getEnv: () => env }),
    challengeStore,
    userRepo: {
      async findByPhone(phone) {
        return phone === sampleUser.phone ? sampleUser : null;
      },
    },
    tokenGenerator: (id) => jwt.sign({ id }, env.JWT_SECRET, { expiresIn: '7d' }),
    getEnv: () => env,
  });

  const otpCtrl = createOtpController({ otpService, checkDbReady: () => true });
  const app = express();
  app.use(express.json());
  app.use('/api/auth', createAuthRouter({ otpHandlers: otpCtrl, otpRequestMax: 2, otpVerifyMax: 5 }));
  const apiSrv = await listenApp(app);

  try {
    const reqRes = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '9123456789' },
    });
    assert.equal(reqRes.status, 200);

    // Encrypted session ID stored at rest (not plaintext) and decryptable only with key
    const stored = challengeStore._map.get('9123456789');
    assert.ok(stored.providerSessionCipher.startsWith('v1:'));
    assert.equal(stored.providerSessionCipher.includes(secretSessionId), false);
    assert.equal(decryptSessionId(stored.providerSessionCipher, env), secretSessionId);

    const badVerify = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      body: { phone: '9123456789', otp: '123456' },
    });
    assert.equal(badVerify.status, 400);
    assert.equal(badVerify.data.code, 'OTP_INVALID');

    const okVerify = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      body: { phone: '9123456789', otp: expectedOtp },
    });
    assert.equal(okVerify.status, 200);
    assert.equal(jwt.verify(okVerify.data.token, env.JWT_SECRET).id, sampleUser._id);

    // IP Rate limiter triggers HTTP 429 on request > max (2)
    await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '9123456789' },
    });
    const thirdIpHit = await jsonRequest(`${apiSrv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      body: { phone: '9123456789' },
    });
    assert.equal(thirdIpHit.status, 429);

    // Redaction helper scrubs API secrets safely
    const scrubbed = redactSecrets(`GET ${tfSrv.baseUrl}/API/V1/${tfApiKey}/SMS/919123456789`, env);
    assert.equal(scrubbed.includes(tfApiKey), false);
    assert.equal(scrubbed.includes('[REDACTED]'), true);
  } finally {
    await apiSrv.close();
    await tfSrv.close();
  }
});

test('OtpChallenge schema enforces phone/provider rules without plaintext OTP fields or duplicate indexes', async () => {
  assert.equal(Boolean(OtpChallenge.schema.path('otp')), false);
  assert.equal(OtpChallenge.schema.indexes().length, 2);

  const validDoc = new OtpChallenge({
    phone: '9876543210',
    provider: 'msg91',
    expiresAt: new Date(Date.now() + 300_000),
    lastSentAt: new Date(),
    requestWindowStart: new Date(),
  });
  await validDoc.validate();

  const invalidDoc = new OtpChallenge({
    phone: '12345',
    provider: 'unknown',
    expiresAt: new Date(),
    lastSentAt: new Date(),
    requestWindowStart: new Date(),
  });
  await assert.rejects(() => invalidDoc.validate(), (err) => {
    assert.ok(err.errors.phone);
    assert.ok(err.errors.provider);
    return true;
  });
});
