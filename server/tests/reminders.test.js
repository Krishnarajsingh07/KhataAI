const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const {
  getISTNowParts,
  getISTStartOfDay,
  getISTDateKey,
} = require('../services/reminderService');
const {
  computeScheduledAtIST,
  computeTodayAtIST,
  isInQuietHours,
  buildAutoTriggers,
  DAY_MS,
} = require('../services/reminderSchedulerService');
const {
  generateReminderMessage,
  checkSendPermission,
  dispatchReminder,
  toIndianMsisdn,
} = require('../services/reminderMessagingService');
const {
  sendTransactionalSms,
  normalizeRecipient,
  describeSmsProvider,
} = require('../services/smsService');
const Reminder = require('../models/Reminder');
const Notification = require('../models/Notification');
const ReminderSchedule = require('../models/ReminderSchedule');
const PaymentPromise = require('../models/PaymentPromise');
const reminderRouter = require('../routes/reminders');
const reminderController = require('../controllers/reminderController');
const realApp = require('../app');

/**
 * Phase 5 — Smart Payment Reminder tests.
 *
 * The suite covers the deterministic, side-effect-free core (IST scheduling,
 * quiet hours, schedule planning, AI message generation, consent gating), the
 * WhatsApp + SMS integrations via MOCKED transports (never a real customer
 * message), the duplicate-prevention / owner-scoping schema guarantees, and the
 * HTTP wiring. No database and no external network are required.
 */

const listenApp = (expressApp) =>
  new Promise((resolve) => {
    const server = http.createServer(expressApp);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ baseUrl: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(r)) });
    });
  });

const OID = '507f1f77bcf86cd799439011';

// ─── Time-zone (IST) handling ────────────────────────────────────────────────

test('IST day boundaries and date keys are correct across the UTC midnight gap', () => {
  const early = getISTNowParts(new Date('2026-01-05T00:00:00Z'));
  assert.equal(early.dateKey, '2026-01-05');
  assert.equal(early.hour, 5);
  assert.equal(early.minute, 30);
  assert.equal(early.startOfTodayIST.toISOString(), '2026-01-04T18:30:00.000Z');
  assert.equal(early.endOfTodayIST.toISOString(), '2026-01-05T18:29:59.999Z');

  // 18:30 UTC is already the *next* IST calendar day.
  const late = getISTNowParts(new Date('2026-01-05T18:30:00Z'));
  assert.equal(late.dateKey, '2026-01-06');
  assert.equal(late.startOfTodayIST.toISOString(), '2026-01-05T18:30:00.000Z');

  assert.equal(getISTDateKey(new Date('2026-01-05T19:00:00Z')), '2026-01-06');
  assert.equal(getISTStartOfDay(new Date('2026-01-05T19:00:00Z')).toISOString(), '2026-01-05T18:30:00.000Z');
});

test('computeScheduledAtIST / computeTodayAtIST place reminders at the IST clock time', () => {
  const due = new Date('2026-01-10T00:00:00Z');

  assert.equal(computeScheduledAtIST(due, 0, '09:00').toISOString(), '2026-01-10T03:30:00.000Z');
  assert.equal(computeScheduledAtIST(due, -3, '09:00').toISOString(), '2026-01-07T03:30:00.000Z');
  assert.equal(computeScheduledAtIST(due, 2, '18:00').toISOString(), '2026-01-12T12:30:00.000Z');
  assert.equal(computeScheduledAtIST('not-a-date', 0, '09:00'), null);

  const ist = getISTNowParts(new Date('2026-01-05T00:00:00Z'));
  assert.equal(computeTodayAtIST(ist, '10:00').toISOString(), '2026-01-05T04:30:00.000Z');
});

test('isInQuietHours understands overnight windows', () => {
  const overnight = { enabled: true, start: '21:00', end: '08:00' };
  assert.equal(isInQuietHours(22 * 60, overnight), true);
  assert.equal(isInQuietHours(7 * 60, overnight), true);
  assert.equal(isInQuietHours(21 * 60, overnight), true);
  assert.equal(isInQuietHours(8 * 60, overnight), false);
  assert.equal(isInQuietHours(12 * 60, overnight), false);

  const daytime = { enabled: true, start: '13:00', end: '15:00' };
  assert.equal(isInQuietHours(14 * 60, daytime), true);
  assert.equal(isInQuietHours(16 * 60, daytime), false);

  assert.equal(isInQuietHours(22 * 60, { enabled: false, start: '21:00', end: '08:00' }), false);
});

// ─── Reminder scheduling engine ─────────────────────────────────────────────

const FULL_SCHEDULE = {
  beforeDue: { enabled: true, offsetDays: -3, channel: 'whatsapp', timeOfDay: '09:00' },
  onDue: { enabled: true, offsetDays: 0, channel: 'in_app', timeOfDay: '09:00' },
  afterDue: { enabled: true, offsetDays: 1, channel: 'sms', timeOfDay: '09:00' },
  dailyOverdue: { enabled: true, offsetDays: 0, channel: 'in_app', timeOfDay: '10:00' },
  weeklyFollowUp: { enabled: true, intervalDays: 7, channel: 'in_app', timeOfDay: '10:00' },
  customSchedules: [
    { label: 'Final notice', enabled: true, offsetDays: 1, channel: 'whatsapp', timeOfDay: '18:00' },
  ],
};

test('buildAutoTriggers plans relative + recurring reminders within the horizon', () => {
  const ist = getISTNowParts(new Date('2026-01-05T00:00:00Z'));
  const dueDate = new Date('2026-01-10T00:00:00Z');

  const nearHorizon = new Date(ist.endOfTodayIST.getTime() + 2 * DAY_MS);
  const near = buildAutoTriggers({ schedule: FULL_SCHEDULE, dueDate, ist, horizonEnd: nearHorizon });
  assert.deepEqual(
    near.map((t) => t.key).sort(),
    ['before_due', 'daily_overdue', 'weekly_follow_up']
  );
  const beforeDue = near.find((t) => t.key === 'before_due');
  assert.equal(beforeDue.channel, 'whatsapp');
  assert.equal(beforeDue.reminderType, 'payment_reminder');
  assert.equal(beforeDue.scheduledAt.toISOString(), '2026-01-07T03:30:00.000Z');

  const farHorizon = new Date(ist.endOfTodayIST.getTime() + 10 * DAY_MS);
  const far = buildAutoTriggers({ schedule: FULL_SCHEDULE, dueDate, ist, horizonEnd: farHorizon });
  assert.deepEqual(
    far.map((t) => t.key).sort(),
    ['after_due', 'before_due', 'custom_0', 'daily_overdue', 'on_due', 'weekly_follow_up']
  );
});

test('buildAutoTriggers never backfills past dates', () => {
  const ist = getISTNowParts(new Date('2026-01-05T00:00:00Z'));
  const pastDue = new Date('2020-01-01T00:00:00Z');
  const horizonEnd = new Date(ist.endOfTodayIST.getTime() + 30 * DAY_MS);

  const triggers = buildAutoTriggers({ schedule: FULL_SCHEDULE, dueDate: pastDue, ist, horizonEnd });
  // Relative triggers are all in the deep past -> dropped. Only the recurring
  // "today" triggers remain (no historical reminders are fabricated).
  assert.deepEqual(triggers.map((t) => t.key).sort(), ['daily_overdue', 'weekly_follow_up']);
});

// ─── AI reminder assistant ───────────────────────────────────────────────────

test('generateReminderMessage produces polite, language-aware reminders', () => {
  const base = {
    customerName: 'Ramesh',
    amount: 1500,
    billNumber: 'INV-7',
    dueDate: '2026-01-20',
    businessName: 'Sharma Traders',
    daysOverdue: 3,
  };

  const en = generateReminderMessage({ ...base, language: 'en' });
  assert.equal(en.language, 'en');
  assert.equal(en.fallbackUsed, false);
  assert.deepEqual(en.missingFields, []);
  assert.match(en.message, /Ramesh/);
  assert.match(en.message, /Sharma Traders/);
  assert.match(en.message, /Rs\.1,500/);
  assert.match(en.message, /INV-7/);
  assert.match(en.message, /2026-01-20/);
  assert.match(en.message, /3 day\(s\) overdue/);

  const hi = generateReminderMessage({ ...base, language: 'hi' });
  assert.equal(hi.language, 'hi');
  assert.match(hi.message, /नमस्ते/);
  assert.match(hi.message, /₹1,500/);

  const hinglish = generateReminderMessage({ ...base, language: 'hinglish' });
  assert.equal(hinglish.language, 'hinglish');
  assert.match(hinglish.message, /Bakaya amount: Rs\.1,500/);

  // Marathi has no dedicated phrase set yet -> falls back to Hindi, disclosed.
  const mr = generateReminderMessage({ ...base, language: 'mr' });
  assert.equal(mr.language, 'hi');
  assert.equal(mr.fallbackUsed, true);
});

test('generateReminderMessage omits missing fields instead of inventing them', () => {
  const sparse = generateReminderMessage({ customerName: '', amount: 0, language: 'en' });
  assert.ok(sparse.missingFields.includes('customerName'));
  assert.ok(sparse.missingFields.includes('amount'));
  assert.equal(sparse.empty, true);
  assert.equal(/Rs\./.test(sparse.message), false); // no fabricated amount line
});

// ─── Consent + permission gating ─────────────────────────────────────────────

test('checkSendPermission enforces owner preference and customer consent', () => {
  const owner = { notifications: { paymentReminders: true } };
  const consented = { phone: '9876543210', whatsappConsent: true, whatsappOptOut: false };

  assert.equal(checkSendPermission({ owner, customer: consented, channel: 'in_app' }).allowed, true);
  assert.equal(checkSendPermission({ owner, customer: consented, channel: 'whatsapp' }).allowed, true);
  assert.equal(checkSendPermission({ owner, customer: consented, channel: 'sms' }).allowed, true);

  const noConsent = { phone: '9876543210', whatsappConsent: false };
  const denied = checkSendPermission({ owner, customer: noConsent, channel: 'whatsapp' });
  assert.equal(denied.allowed, false);
  assert.match(denied.reason, /consent/i);

  const optedOut = { phone: '9876543210', whatsappConsent: true, whatsappOptOut: true };
  assert.match(checkSendPermission({ owner, customer: optedOut, channel: 'whatsapp' }).reason, /opt/i);

  const noPhone = { phone: '', whatsappConsent: true };
  assert.match(checkSendPermission({ owner, customer: noPhone, channel: 'whatsapp' }).reason, /mobile/i);

  const disabledOwner = { notifications: { paymentReminders: false } };
  assert.match(
    checkSendPermission({ owner: disabledOwner, customer: consented, channel: 'sms' }).reason,
    /disabled/i
  );
});

// ─── WhatsApp + SMS integrations (mocked transport / HTTP) ───────────────────

test('dispatchReminder reports honest WhatsApp results from the injected transport', async () => {
  const owner = { notifications: { paymentReminders: true } };
  const customer = { phone: '9876543210', whatsappConsent: true, whatsappOptOut: false };

  // (a) Provider confirms delivery -> delivered with the provider message id.
  const seen = {};
  const ok = await dispatchReminder({
    owner,
    customer,
    channel: 'whatsapp',
    message: 'Hello Ramesh',
    transport: {
      whatsapp: {
        sendTextMessage: async (to, text) => {
          seen.to = to;
          seen.text = text;
          return { success: true, messageId: 'wamid.TEST' };
        },
      },
    },
  });
  assert.equal(ok.delivered, true);
  assert.equal(ok.messageId, 'wamid.TEST');
  assert.equal(seen.to, '919876543210');
  assert.equal(seen.text, 'Hello Ramesh');

  // (b) Provider rejects -> NOT delivered, reason surfaces the provider error.
  const rejected = await dispatchReminder({
    owner,
    customer,
    channel: 'whatsapp',
    message: 'x',
    transport: { whatsapp: { sendTextMessage: async () => ({ success: false, error: 'rejected' }) } },
  });
  assert.equal(rejected.delivered, false);
  assert.equal(rejected.providerConfigured, true);
  assert.match(rejected.reason, /rejected/);

  // (c) Unconfigured client throws -> surfaced honestly, never a fake success.
  const unconfigured = await dispatchReminder({
    owner,
    customer,
    channel: 'whatsapp',
    message: 'x',
    transport: {
      whatsapp: {
        sendTextMessage: async () => {
          throw new Error('WhatsApp not configured - missing phone number ID or access token');
        },
      },
    },
  });
  assert.equal(unconfigured.delivered, false);
  assert.equal(unconfigured.providerConfigured, false);
  assert.match(unconfigured.reason, /not configured/i);
});

test('dispatchReminder blocks WhatsApp without consent and never sends', async () => {
  let called = false;
  const res = await dispatchReminder({
    owner: { notifications: { paymentReminders: true } },
    customer: { phone: '9876543210', whatsappConsent: false },
    channel: 'whatsapp',
    message: 'x',
    transport: { whatsapp: { sendTextMessage: async () => { called = true; return { success: true }; } } },
  });
  assert.equal(called, false);
  assert.equal(res.delivered, false);
  assert.equal(res.providerConfigured, false);
});

test('dispatchReminder reports honest SMS results via the injected transport', async () => {
  const owner = { notifications: { paymentReminders: true } };
  const customer = { phone: '9876543210' };

  const ok = await dispatchReminder({
    owner,
    customer,
    channel: 'sms',
    message: 'Payment reminder',
    transport: {
      sms: {
        sendTransactionalSms: async ({ to }) => {
          assert.equal(to, '9876543210');
          return { success: true, configured: true, provider: 'msg91', messageId: 'sms-1' };
        },
      },
    },
  });
  assert.equal(ok.delivered, true);
  assert.equal(ok.provider, 'msg91');
  assert.equal(ok.messageId, 'sms-1');

  const unconfigured = await dispatchReminder({
    owner,
    customer,
    channel: 'sms',
    message: 'Payment reminder',
    transport: {
      sms: {
        sendTransactionalSms: async () => ({ success: false, configured: false, reason: 'SMS provider is not configured.' }),
      },
    },
  });
  assert.equal(unconfigured.delivered, false);
  assert.equal(unconfigured.providerConfigured, false);
  assert.match(unconfigured.reason, /not configured/i);

  // in_app is delivered internally without touching any provider.
  const inApp = await dispatchReminder({ owner, customer, channel: 'in_app', message: 'x' });
  assert.equal(inApp.delivered, true);
  assert.equal(inApp.provider, 'in_app');
});

test('smsService sends through MSG91 / 2Factor and stays honest when unconfigured', async () => {
  // Unconfigured -> success:false, configured:false, no fake delivery.
  const unconfigured = await sendTransactionalSms({ to: '9876543210', message: 'hi', env: {} });
  assert.equal(unconfigured.success, false);
  assert.equal(unconfigured.configured, false);
  assert.match(unconfigured.reason, /not configured/i);

  const msg91Env = {
    OTP_PROVIDER: 'msg91',
    MSG91_AUTH_KEY: 'secret-key',
    MSG91_SMS_TEMPLATE_ID: 'tpl_sms',
    MSG91_BASE_URL: 'http://sms.local/api/v5',
  };
  let msg91Call = null;
  const msg91 = await sendTransactionalSms({
    to: '9876543210',
    message: 'Payment reminder',
    env: msg91Env,
    httpClient: {
      post: async (url, body, cfg) => {
        msg91Call = { url, body, cfg };
        return { data: { message: 'msg-id-1' } };
      },
    },
  });
  assert.equal(msg91.success, true);
  assert.equal(msg91.provider, 'msg91');
  assert.equal(msg91.messageId, 'msg-id-1');
  assert.equal(msg91Call.url, 'http://sms.local/api/v5/flow');
  assert.equal(msg91Call.cfg.headers.authkey, 'secret-key');
  assert.equal(msg91Call.body.recipients[0].mobiles, '919876543210');

  const twoFactorEnv = {
    OTP_PROVIDER: 'twofactor',
    TWOFACTOR_API_KEY: 'tf-key',
    SMS_SENDER_ID: 'SENDER',
    TWOFACTOR_BASE_URL: 'http://sms.local/API/V1',
  };
  const okTf = await sendTransactionalSms({
    to: '9876543210',
    message: 'hi',
    env: twoFactorEnv,
    httpClient: { post: async () => ({ data: { Status: 'Success', Details: 'sess-1' } }) },
  });
  assert.equal(okTf.success, true);
  assert.equal(okTf.provider, 'twofactor');

  const failTf = await sendTransactionalSms({
    to: '9876543210',
    message: 'hi',
    env: twoFactorEnv,
    httpClient: { post: async () => ({ data: { Status: 'Error', Details: 'carrier rejected' } }) },
  });
  assert.equal(failTf.success, false);
  assert.match(failTf.reason, /carrier rejected/);

  // Provider errors never leak the API key.
  const leaking = await sendTransactionalSms({
    to: '9876543210',
    message: 'hi',
    env: msg91Env,
    httpClient: { post: async () => { throw new Error(`failed with ${msg91Env.MSG91_AUTH_KEY}`); } },
  });
  assert.equal(leaking.success, false);
  assert.equal(leaking.reason.includes('secret-key'), false);

  assert.equal(normalizeRecipient('9876543210'), '919876543210');
  assert.equal(normalizeRecipient('+91 98765 43210'), '919876543210');
  assert.equal(toIndianMsisdn('9876543210'), '919876543210');

  const described = describeSmsProvider({});
  assert.equal(described.configured, false);
  assert.ok(described.missing.length > 0);
});

// ─── Duplicate prevention + owner scoping (schema guarantees) ────────────────

test('Notification dedupe + reminder scheduling schemas prevent duplicates', async () => {
  // Notification carries a UNIQUE partial index on { owner, dedupeKey } — the
  // mechanism that stops duplicate alerts/reminder notifications.
  const notifIndexes = Notification.schema.indexes();
  const dedupeIndex = notifIndexes.find(
    ([fields, options]) => fields.owner === 1 && fields.dedupeKey === 1 && options.unique
  );
  assert.ok(dedupeIndex, 'Notification must have a unique {owner,dedupeKey} index');
  assert.ok(dedupeIndex[1].partialFilterExpression, 'index must be partial on non-empty dedupeKey');

  // Reminder supports the query-based dedupe in the controller/scheduler.
  const reminderIndexes = Reminder.schema.indexes();
  assert.ok(
    reminderIndexes.some(
      ([fields]) => fields.owner === 1 && fields.customer === 1 && fields.status === 1
    ),
    'Reminder must index {owner,customer,status} for dedupe lookups'
  );

  // One schedule document per owner.
  const scheduleIndexes = ReminderSchedule.schema.indexes();
  assert.ok(
    scheduleIndexes.some(([fields, options]) => fields.owner === 1 && options.unique),
    'ReminderSchedule.owner must be unique'
  );

  // ReminderSchedule validation: bad time / channel / offset are rejected.
  const badTime = new ReminderSchedule({
    owner: OID,
    beforeDue: { enabled: true, offsetDays: 5, channel: 'whatsapp', timeOfDay: '25:00' },
  });
  await assert.rejects(() => badTime.validate(), (err) => {
    assert.ok(err.errors['beforeDue.timeOfDay']);
    return true;
  });

  const badChannel = new ReminderSchedule({
    owner: OID,
    onDue: { enabled: true, offsetDays: 0, channel: 'telegram', timeOfDay: '09:00' },
  });
  await assert.rejects(() => badChannel.validate(), (err) => {
    assert.ok(err.errors['onDue.channel']);
    return true;
  });

  assert.equal(ReminderSchedule.isValidTimeOfDay('09:30'), true);
  assert.equal(ReminderSchedule.isValidTimeOfDay('24:00'), false);
});

test('Reminder and PaymentPromise schemas enforce required owning fields', async () => {
  // Reminder creation requires owner, customer, amount, due & scheduled dates.
  const invalidReminder = new Reminder({ amount: 0 });
  await assert.rejects(() => invalidReminder.validate(), (err) => {
    assert.ok(err.errors.owner);
    assert.ok(err.errors.customer);
    assert.ok(err.errors.amount);
    assert.ok(err.errors.dueDate);
    assert.ok(err.errors.scheduledAt);
    return true;
  });

  const validReminder = new Reminder({
    owner: OID,
    customer: OID,
    amount: 1500,
    dueDate: new Date('2026-01-20'),
    scheduledAt: new Date('2026-01-18T03:30:00Z'),
  });
  await validReminder.validate();
  assert.equal(validReminder.channel, 'in_app');
  assert.equal(validReminder.status, 'scheduled');
  assert.equal(validReminder.deliveryStatus, 'not_sent');

  // PaymentPromise: owner-scoped (userId required) + follow-up notes default [].
  const invalidPromise = new PaymentPromise({ customerId: OID, promisedAmount: 500, promisedDate: new Date() });
  await assert.rejects(() => invalidPromise.validate(), (err) => {
    assert.ok(err.errors.userId);
    return true;
  });

  const promise = new PaymentPromise({
    userId: OID,
    customerId: OID,
    outstandingAtCallTime: 1200,
    promisedAmount: 500,
    promisedDate: new Date('2026-02-01'),
  });
  await promise.validate();
  assert.deepEqual(promise.followUpNotes.toObject ? promise.followUpNotes.toObject() : promise.followUpNotes, []);

  promise.followUpNotes.push({ note: 'Customer will pay by Friday.' });
  await promise.validate();
  assert.equal(promise.followUpNotes.length, 1);

  promise.followUpNotes.push({ note: 'x'.repeat(1001) });
  await assert.rejects(() => promise.validate(), (err) => {
    assert.ok(err.errors['followUpNotes.1.note']);
    return true;
  });
});

// ─── HTTP wiring ─────────────────────────────────────────────────────────────

test('Phase 5 reminder, promise and WhatsApp routes are mounted and protected', async () => {
  assert.equal(typeof reminderRouter, 'function');
  assert.equal(typeof reminderController.getSchedule, 'function');
  assert.equal(typeof reminderController.updateSchedule, 'function');
  assert.equal(typeof reminderController.runAutomation, 'function');
  assert.equal(typeof reminderController.sendReminder, 'function');
  assert.equal(typeof reminderController.generateReminderDraft, 'function');

  const srv = await listenApp(realApp);
  try {
    const protectedPaths = [
      ['GET', '/api/reminders/schedule'],
      ['GET', '/api/reminders/delivery-stats'],
      ['POST', '/api/reminders/run-automation'],
      ['POST', '/api/reminders/generate-message'],
      ['GET', '/api/payment-promises/summary'],
      ['GET', '/api/whatsapp/status'],
      ['POST', '/api/whatsapp/connect'],
    ];
    for (const [method, path] of protectedPaths) {
      const res = await fetch(`${srv.baseUrl}${path}`, { method });
      const data = await res.json();
      assert.equal(res.status, 401, `${method} ${path} should require auth`);
      assert.equal(data.success, false);
    }
  } finally {
    await srv.close();
  }
});
