const {
  formatCurrencyNumber,
  getContactAvailability,
} = require('./notificationService');
const whatsappService = require('./whatsappService');
const smsService = require('./smsService');

/**
 * Phase 5 — Reminder message generation + delivery.
 *
 * Two responsibilities:
 *   1. `generateReminderMessage` — the deterministic "AI Reminder Assistant".
 *      It composes a polite, language-aware reminder from the outstanding
 *      balance, days overdue, customer language and business preferences.
 *      It NEVER invents data: missing fields are simply omitted.
 *   2. `dispatchReminder` — sends through the EXISTING WhatsApp (Meta Cloud API)
 *      and SMS (MSG91 / 2Factor) integrations. It refuses to run without the
 *      required owner permission + customer consent, and it never reports a
 *      success that the provider did not actually return.
 */

const SUPPORTED_LANGUAGES = ['en', 'hi', 'hinglish'];
// mr / gu fall back to Hindi until dedicated scripts are authored.
const LANGUAGE_FALLBACK = { mr: 'hi', gu: 'hi' };

const PHRASES = {
  en: {
    greeting: 'Namaste {name},',
    intro: 'This is a gentle payment reminder from {business}.',
    amount: 'Outstanding amount: Rs.{amount}.',
    bill: 'Bill no: {billNo}.',
    due: 'Due date: {dueDate}.',
    overdue: 'This payment is {days} day(s) overdue.',
    ask: 'Kindly arrange the payment at your earliest convenience.',
    instructions: '{instructions}',
    thanks: 'Thank you.',
  },
  hi: {
    greeting: 'नमस्ते {name},',
    intro: '{business} की ओर से यह एक विनम्र भुगतान रिमाइंडर है।',
    amount: 'बकाया राशि: ₹{amount}।',
    bill: 'बिल नंबर: {billNo}।',
    due: 'देय तिथि: {dueDate}।',
    overdue: 'यह भुगतान {days} दिन से बकाया है।',
    ask: 'कृपया यथाशीघ्र भुगतान करने की कृपा करें।',
    instructions: '{instructions}',
    thanks: 'धन्यवाद।',
  },
  hinglish: {
    greeting: 'Namaste {name},',
    intro: '{business} ki taraf se ye ek vinamra payment reminder hai.',
    amount: 'Bakaya amount: Rs.{amount}.',
    bill: 'Bill no: {billNo}.',
    due: 'Due date: {dueDate}.',
    overdue: 'Ye payment {days} din se overdue hai.',
    ask: 'Kripya jaldi se jaldi payment karne ki kripa karein.',
    instructions: '{instructions}',
    thanks: 'Dhanyavaad.',
  },
};

const DEFAULT_INSTRUCTIONS =
  'Pay via UPI, cash or bank transfer and share the receipt with us.';

const pickLanguage = (requested, fallback = 'en') => {
  const raw = String(requested || '').trim().toLowerCase();
  if (SUPPORTED_LANGUAGES.includes(raw)) return { language: raw, fallbackUsed: false };
  if (LANGUAGE_FALLBACK[raw]) return { language: LANGUAGE_FALLBACK[raw], fallbackUsed: true };
  return { language: fallback, fallbackUsed: Boolean(raw) };
};

const fill = (template, values) =>
  String(template || '').replace(/\{(\w+)\}/g, (_m, key) =>
    values[key] === undefined || values[key] === null ? '' : String(values[key])
  );

/**
 * Composes a polite reminder message.
 *
 * @returns {{ message: string, language: string, fallbackUsed: boolean,
 *             missingFields: string[], empty: boolean }}
 */
const generateReminderMessage = ({
  customerName,
  amount,
  billNumber,
  dueDate,
  businessName,
  daysOverdue = 0,
  language = 'en',
  instructions = '',
  fallbackLanguage = 'en',
} = {}) => {
  const { language: lang, fallbackUsed } = pickLanguage(language, fallbackLanguage);
  const p = PHRASES[lang];
  const missingFields = [];

  const safeName = String(customerName || '').trim();
  if (!safeName) missingFields.push('customerName');

  const numericAmount = Number(amount);
  const hasAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  if (!hasAmount) missingFields.push('amount');

  const business = String(businessName || '').trim();
  const billNo = String(billNumber || '').trim();
  const due = String(dueDate || '').trim();
  const overdueDays = Number.parseInt(daysOverdue, 10) || 0;

  const lines = [
    fill(p.greeting, { name: safeName || (lang === 'hi' ? 'ग्राहक' : 'Customer') }),
    fill(p.intro, { business: business || (lang === 'hi' ? 'आपके व्यापार' : 'your business') }),
  ];
  if (hasAmount) lines.push(fill(p.amount, { amount: formatCurrencyNumber(numericAmount) }));
  if (billNo) lines.push(fill(p.bill, { billNo }));
  if (due) lines.push(fill(p.due, { dueDate: due }));
  if (overdueDays > 0) lines.push(fill(p.overdue, { days: overdueDays }));
  lines.push(p.ask);
  lines.push(fill(p.instructions, { instructions: String(instructions || '').trim() || DEFAULT_INSTRUCTIONS }));
  lines.push(p.thanks);

  const message = lines.filter((line) => line && line.trim()).join(' ');

  return {
    message,
    language: lang,
    fallbackUsed,
    missingFields,
    empty: !hasAmount && !safeName,
  };
};

/**
 * Owner permission + customer consent gate. Sending is refused unless this
 * returns `allowed: true` — "never send messages without configured permission
 * and appropriate user consent".
 */
const checkSendPermission = ({ owner, customer, channel }) => {
  if (channel === 'in_app') {
    return { allowed: true, reason: '' };
  }

  if (!owner) {
    return { allowed: false, reason: 'Owner context is required to send reminders.' };
  }
  if (owner.notifications && owner.notifications.paymentReminders === false) {
    return {
      allowed: false,
      reason: 'Payment reminder notifications are disabled in the owner preferences.',
    };
  }

  const contact = getContactAvailability(customer);
  if (!contact.hasPhone) {
    return {
      allowed: false,
      reason: `A valid 10-digit mobile number is required to send ${channel.toUpperCase()} reminders.`,
    };
  }

  if (channel === 'whatsapp') {
    if (customer?.whatsappOptOut) {
      return { allowed: false, reason: 'Customer has opted out of WhatsApp messages.' };
    }
    if (!customer?.whatsappConsent) {
      return {
        allowed: false,
        reason: 'Customer WhatsApp consent has not been recorded. Explicit consent is required before sending.',
      };
    }
  }

  if (channel === 'email') {
    if (!contact.hasEmail) {
      return { allowed: false, reason: 'A valid email address is required to send email reminders.' };
    }
  }

  return { allowed: true, reason: '' };
};

const defaultTransport = () => ({
  whatsapp: { sendTextMessage: (to, text) => whatsappService.sendTextMessage(to, text) },
  sms: { sendTransactionalSms: (args) => smsService.sendTransactionalSms(args) },
});

const toIndianMsisdn = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
};

/**
 * Sends a reminder through the requested channel. Injectable `transport`
 * allows tests to mock WhatsApp/SMS without touching the network.
 *
 * @returns {{ delivered: boolean, channel: string, provider: string,
 *             providerConfigured: boolean, messageId: string|null, reason: string }}
 */
const dispatchReminder = async ({
  owner,
  customer,
  message,
  channel,
  transport = defaultTransport(),
}) => {
  const permission = checkSendPermission({ owner, customer, channel });
  if (!permission.allowed) {
    return {
      delivered: false,
      channel,
      provider: channel,
      providerConfigured: false,
      messageId: null,
      reason: permission.reason,
    };
  }

  if (channel === 'in_app') {
    return {
      delivered: true,
      channel,
      provider: 'in_app',
      providerConfigured: true,
      messageId: null,
      reason: '',
    };
  }

  const text = String(message || '').trim();
  if (!text) {
    return {
      delivered: false,
      channel,
      provider: channel,
      providerConfigured: false,
      messageId: null,
      reason: 'Reminder message is empty.',
    };
  }

  if (channel === 'email') {
    return {
      delivered: false,
      channel,
      provider: 'email',
      providerConfigured: false,
      messageId: null,
      reason: 'Email provider is not configured. No message was sent.',
    };
  }

  if (channel === 'whatsapp') {
    try {
      const res = await transport.whatsapp.sendTextMessage(toIndianMsisdn(customer.phone), text);
      if (res && res.success) {
        return {
          delivered: true,
          channel,
          provider: 'whatsapp',
          providerConfigured: true,
          messageId: res.messageId || null,
          reason: '',
        };
      }
      const detail = res && res.error ? JSON.stringify(res.error) : 'WhatsApp provider rejected the message.';
      return {
        delivered: false,
        channel,
        provider: 'whatsapp',
        providerConfigured: true,
        messageId: null,
        reason: detail,
      };
    } catch (err) {
      // whatsappService throws when the Meta Cloud API is not configured —
      // surface that honestly instead of simulating success.
      return {
        delivered: false,
        channel,
        provider: 'whatsapp',
        providerConfigured: false,
        messageId: null,
        reason: err.message || 'WhatsApp is not configured.',
      };
    }
  }

  if (channel === 'sms') {
    const res = await transport.sms.sendTransactionalSms({ to: customer.phone, message: text });
    return {
      delivered: Boolean(res && res.success),
      channel,
      provider: res?.provider || 'sms',
      providerConfigured: Boolean(res && res.configured),
      messageId: (res && res.messageId) || null,
      reason: res?.reason || '',
    };
  }

  return {
    delivered: false,
    channel,
    provider: channel,
    providerConfigured: false,
    messageId: null,
    reason: `Unsupported reminder channel: ${channel}.`,
  };
};

module.exports = {
  SUPPORTED_LANGUAGES,
  LANGUAGE_FALLBACK,
  PHRASES,
  DEFAULT_INSTRUCTIONS,
  pickLanguage,
  generateReminderMessage,
  checkSendPermission,
  dispatchReminder,
  toIndianMsisdn,
};
