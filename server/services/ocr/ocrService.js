'use strict';
const nlu = require('../assistant/nlu');

/**
 * Phase 4 — Document recognition service.
 *
 * Two engines feed the SAME result shape:
 *   1. TEXT RULES  — always available, deterministic, zero AI credits. Used for
 *      pasted / already-OCR'd text and as the honest fallback when no vision
 *      model is configured.
 *   2. VISION      — optional external model (services/ocr/ocrProvider.js).
 *
 * Hard rules honoured here:
 *   • Missing values stay missing. Nothing is invented or defaulted.
 *   • Every value carries a confidence (null = not detected).
 *   • Line totals are reconciled against the extracted bill total and any
 *     mismatch is reported instead of being silently "fixed".
 *
 * The module is pure (no DB / no I/O) so it is unit-testable.
 */

const ENGINE_TEXT_RULES = 'text-rules';

const BILL_FIELDS = [
  'customerName', 'customerPhone', 'invoiceNumber', 'billDate', 'dueDate',
  'subtotal', 'discountAmount', 'taxAmount', 'grandTotal',
  'paymentStatus', 'paymentMethod',
];
const PAYMENT_FIELDS = [
  'amount', 'transactionDate', 'referenceId', 'senderName', 'recipientName', 'status',
];

const BILL_PAYMENT_STATUSES = ['', 'unpaid', 'partial', 'paid'];
const PAYMENT_STATUSES = ['unknown', 'success', 'pending', 'failed'];
const BILL_PAYMENT_METHODS = ['', 'cash', 'upi', 'bank_transfer', 'cheque', 'credit', 'other'];

const DATE_FIELDS = new Set(['billDate', 'dueDate', 'transactionDate']);

// ─── Primitive helpers ──────────────────────────────────────────────────────

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const clamp01 = (n) => Math.min(1, Math.max(0, Number(n) || 0));

const toNum = (value) => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const cleaned = String(value).replace(/[^\d.\-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
};

/**
 * Parse an Indian-currency amount from text or number.
 * Handles ₹ / Rs / INR, lakh-style grouping (1,00,000.00) and "500/-".
 */
const parseCurrency = (value) => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? round2(value) : null;
  let s = String(value).trim();
  if (!s) return null;
  s = s.replace(/₹|(?:\brs\.?\b)|(?:\binr\b)|rupees?/gi, '');
  s = s.replace(/,/g, '');
  s = s.replace(/[^\d.\-]/g, '');
  if (!s || s === '-' || s === '.') return null;
  // Keep only the first well-formed decimal number.
  const match = /-?\d+(?:\.\d+)?/.exec(s);
  if (!match) return null;
  const n = Number(match[0]);
  return Number.isFinite(n) ? round2(n) : null;
};

const MONTH_INDEX = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/** Parse a date written in Indian (day-first) or ISO form. Returns Date|null. */
const parseDateValue = (value) => {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const s = String(value).trim();
  if (!s) return null;

  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // dd/mm/yyyy · dd-mm-yyyy · dd.mm.yyyy  (day first, tolerant of mm/dd)
  m = /(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/.exec(s);
  if (m) {
    let day = +m[1];
    let month = +m[2];
    let year = +m[3];
    if (year < 100) year += 2000;
    if (month > 12 && day <= 12) {
      const swap = day;
      day = month;
      month = swap;
    }
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const d = new Date(Date.UTC(year, month - 1, day));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // 12 Jan 2026 / 12-Jan-26
  m = /(\d{1,2})[\s\-.]*([A-Za-z]{3,9})[\s\-.,]*(\d{2,4})/.exec(s);
  if (m) {
    const month = MONTH_INDEX[m[2].slice(0, 3).toLowerCase()];
    if (month === undefined) return null;
    let year = +m[3];
    if (year < 100) year += 2000;
    const d = new Date(Date.UTC(year, month, +m[1]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Jan 12, 2026
  m = /([A-Za-z]{3,9})[\s\-.]*(\d{1,2})[\s\-.,]*(\d{2,4})/.exec(s);
  if (m) {
    const month = MONTH_INDEX[m[1].slice(0, 3).toLowerCase()];
    if (month === undefined) return null;
    let year = +m[3];
    if (year < 100) year += 2000;
    const d = new Date(Date.UTC(year, month, +m[2]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
};

/** Last 10 digits of an Indian mobile (strips +91 / spaces / dashes). */
const normalizePhone = (value) => {
  const digits = String(value == null ? '' : value).replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
};

const languageOf = (text) => {
  const raw = String(text || '');
  if (!raw.trim()) return '';
  return nlu.detectLanguage(raw, nlu.normalize(raw));
};

// ─── Reconciliation ─────────────────────────────────────────────────────────

/**
 * Normalise extracted line items and validate them against the bill total.
 * A total is only ever *derived* from a present quantity × rate; it is never
 * invented.
 */
const reconcileLineItems = (items = [], totals = {}) => {
  const { subtotal = null, taxAmount = null, discountAmount = null, grandTotal = null } = totals || {};

  const normalized = (Array.isArray(items) ? items : []).map((item) => {
    const quantity = toNum(item.quantity);
    const rate = parseCurrency(item.rate);
    const declared = parseCurrency(item.total);
    let total = declared;
    let derived = false;
    if (total === null && quantity !== null && rate !== null) {
      total = round2(quantity * rate);
      derived = true;
    }
    const expected = quantity !== null && rate !== null ? round2(quantity * rate) : null;
    const mismatched = expected !== null && declared !== null && Math.abs(expected - declared) > 1;
    return {
      name: String(item.name || '').slice(0, 120).trim(),
      quantity,
      rate,
      total,
      derived,
      mismatched,
    };
  });

  const lineTotalSum = round2(normalized.reduce((sum, item) => sum + (item.total || 0), 0));
  const discount = discountAmount || 0;
  const tax = taxAmount || 0;
  const expectedTotal = round2(lineTotalSum - discount + tax);
  const extractedTotal = grandTotal != null ? grandTotal : subtotal;
  const difference = extractedTotal != null ? round2(expectedTotal - extractedTotal) : null;
  const totalsMatch = extractedTotal != null ? Math.abs(difference) <= 1 : null;

  return {
    items: normalized,
    lineTotalSum,
    expectedTotal,
    extractedTotal,
    difference,
    totalsMatch,
    itemCount: normalized.length,
    mismatchedItems: normalized.filter((item) => item.mismatched).map((item) => item.name),
  };
};

// ─── Smart matching (customers / products) ──────────────────────────────────

/**
 * Match extracted customer details against the owner's real customers.
 * Phone (exact) wins over name; ambiguity is always surfaced, never resolved
 * automatically.
 * @returns {{status:'matched'|'ambiguous'|'none', matchType:'phone'|'name'|'', customer?:object, candidates:object[]}}
 */
const matchCustomer = ({ name = '', phone = '' } = {}, customers = []) => {
  const list = Array.isArray(customers) ? customers : [];

  const digits = normalizePhone(phone);
  if (digits.length === 10) {
    const byPhone = list.filter((c) => normalizePhone(c.phone) === digits);
    if (byPhone.length === 1) return { status: 'matched', matchType: 'phone', customer: byPhone[0], candidates: byPhone };
    if (byPhone.length > 1) return { status: 'ambiguous', matchType: 'phone', candidates: byPhone };
  }

  const trimmed = String(name || '').trim();
  if (trimmed) {
    const result = nlu.extractCustomer(nlu.normalize(trimmed), list);
    if (result.status === 'ok') return { status: 'matched', matchType: 'name', customer: result.customer, candidates: [result.customer] };
    if (result.status === 'ambiguous') return { status: 'ambiguous', matchType: 'name', candidates: result.candidates };
  }

  return { status: 'none', matchType: '', candidates: [] };
};

const tokenize = (value) => nlu.normalize(value).split(' ').filter((token) => token.length >= 2);

/** Suggest existing inventory/catalog products for each extracted line item. */
const suggestProducts = (items = [], services = []) => {
  const list = Array.isArray(services) ? services : [];
  return (Array.isArray(items) ? items : []).map((item) => {
    const name = String(item.name || '').trim();
    const tokens = new Set(tokenize(name));

    const scored = list
      .map((service) => {
        const serviceTokens = tokenize(service.name);
        const overlap = serviceTokens.filter((token) => tokens.has(token)).length;
        const allPresent = serviceTokens.length > 0 && serviceTokens.every((token) => tokens.has(token));
        let score = overlap * 10 + (allPresent ? 25 : 0);
        if (nlu.normalize(service.name) === nlu.normalize(name)) score += 50;
        return { service, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    return {
      name,
      suggestions: scored.slice(0, 3).map((entry) => ({
        id: entry.service._id || entry.service.id,
        name: entry.service.name,
        unit: entry.service.unit,
        rate: entry.service.rate,
        trackInventory: Boolean(entry.service.trackInventory),
        score: entry.score,
      })),
      confident: Boolean(scored[0] && scored[0].score >= 25 && (!scored[1] || scored[0].score > scored[1].score)),
    };
  });
};

// ─── Text-rules engine ──────────────────────────────────────────────────────

const LABELS = {
  invoiceNumber: [
    /(?:invoice|inv|bill|receipt)\s*(?:no|number|num|#)?\s*[.:\-]?\s*([A-Za-z]{0,4}[0-9][A-Za-z0-9\-\/]{1,29})/i,
  ],
  customerName: [
    /(?:customer\s*name|customer|party\s*name|party|buyer|bill\s*to|ग्राहक|नाम)\s*[:\-]\s*([^\n|]{2,60})/i,
  ],
  customerPhone: [
    /(?:mobile|phone|contact|mob|cell|मोबाइल|फोन)\s*(?:no|number|numbar)?\s*[.:\-]?\s*((?:\+?91[\s-]?)?[6-9]\d{9})/i,
    /\b((?:\+?91[\s-]?)?[6-9]\d{9})\b/,
  ],
  billDate: [
    /(?:bill\s*date|invoice\s*date|date\s*of\s*bill|दिनांक|तारीख)\s*[.:\-]?\s*(\d{1,4}[/\-.]\d{1,2}[/\-.]\d{2,4}|\d{1,2}[\s\-][A-Za-z]{3,9}[\s\-]\d{2,4})/i,
  ],
  dueDate: [
    /(?:due\s*date|payment\s*due|due\s*on|भुगतान\s*दिनांक)\s*[.:\-]?\s*(\d{1,4}[/\-.]\d{1,2}[/\-.]\d{2,4}|\d{1,2}[\s\-][A-Za-z]{3,9}[\s\-]\d{2,4})/i,
  ],
  subtotal: [
    /(?:sub\s*total|subtotal|taxable\s*value|net\s*amount|उप\s*योग)\s*[.:\-]?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ],
  discountAmount: [
    /(?:discount|disc\.?|rebate|छूट)\s*[.:\-]?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ],
  taxAmount: [
    /(?:gst|tax|vat|कर)\s*(?:@\s*\d+(?:\.\d+)?\s*%)?\s*[.:\-]?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ],
  grandTotal: [
    // The bare "total" alternative must not fire on a "Sub Total" line, or a
    // bill with both lines would report the subtotal as the grand total.
    /(?:grand\s*total|total\s*amount|net\s*payable|amount\s*payable|(?<!sub\s)(?<!sub)total|कुल)\s*[.:\-]?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ],
  referenceId: [
    /(?:utr|rrn|ref(?:erence)?\s*(?:no|id|number)?|transaction\s*id|txn\s*id|order\s*id)\s*[.:\-]?\s*([A-Za-z0-9]{6,40})/i,
  ],
  senderName: [
    /(?:from|sender|paid\s*by|debited\s*from|भेजने\s*वाला)\s*[.:\-]?\s*([^\n|]{2,60})/i,
  ],
  recipientName: [
    /(?:paid\s*to|credited\s*to|receiver|to)\s*[.:\-]?\s*([^\n|]{2,60})/i,
  ],
};

/** Returns the first pattern index that matched, or -1. */
const matchIndexed = (text, patterns) => {
  for (let i = 0; i < patterns.length; i += 1) {
    const m = patterns[i].exec(text);
    if (m && m[1]) return { value: String(m[1]).trim(), index: i };
  }
  return { value: null, index: -1 };
};

const firstLabelMatch = (text, patterns) => matchIndexed(text, patterns).value;

// A line item needs three distinct numbers (qty, rate, total). The `(?!\d)`
// guards stop a single number from being split into several — without them
// "Invoice No: 1001" is misread as qty 10 × rate 0 = total 1.
const LINE_ITEM_RE =
  /^\s*(?:\d{1,3}[.)]\s*)?(.+?)\s+([\d,]+(?:\.\d{1,2})?)(?!\d)\s*(?:x|×|\*)?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)(?!\d)\s*(?:=|->)?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)\s*$/i;

const SKIP_LINE_RE =
  /(sub\s*total|grand\s*total|discount|gst|tax|vat|amount\s*payable|net\s*payable|total\s*amount|^qty|quantity|^rate|^price|^amount|^total|^item|^product|^description|^s\.?\s*no|^sr\b)/i;

const parseLineItemsFromText = (text) => {
  const items = [];
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.replace(/[|]+/g, ' ').trim();
    if (!line || line.length > 180) continue;
    if (SKIP_LINE_RE.test(line)) continue;
    const m = LINE_ITEM_RE.exec(line);
    if (!m) continue;
    const name = m[1].replace(/[.,;:\-]+$/, '').trim();
    if (!name || !/[A-Za-z\u0900-\u097F]/.test(name)) continue;
    const quantity = toNum(m[2]);
    const rate = parseCurrency(m[3]);
    const total = parseCurrency(m[4]);
    if (quantity === null || (rate === null && total === null)) continue;
    items.push({ name: name.slice(0, 120), quantity, rate, total });
  }
  return items;
};

const largestCurrencyValue = (text) => {
  const matches = String(text || '').match(/(?:₹|\brs\.?\b|\binr\b)\s*([\d,]+(?:\.\d{1,2})?)/gi) || [];
  const values = matches.map((entry) => parseCurrency(entry)).filter((v) => v !== null && v > 0);
  if (values.length === 0) return null;
  return round2(Math.max(...values));
};

const detectPaymentStatusFromText = (text) => {
  const t = String(text || '').toLowerCase();
  if (/\b(success|successful|paid|completed|credited|received)\b/.test(t)) return 'success';
  if (/\b(failed|declined|unsuccessful)\b/.test(t)) return 'failed';
  if (/\b(pending|processing|initiated|awaiting)\b/.test(t)) return 'pending';
  return 'unknown';
};

const detectBillPaymentStatusFromText = (text) => {
  const t = String(text || '').toLowerCase();
  if (/\b(unpaid|not\s*paid|due|बाकी|बकाया)\b/.test(t)) return 'unpaid';
  if (/\b(partially\s*paid|partial|आंशिक)\b/.test(t)) return 'partial';
  if (/\b(paid|जमा|भुगतान\s*हो\s*गया)\b/.test(t)) return 'paid';
  return '';
};

const detectPaymentMethodFromText = (text) => {
  const t = String(text || '').toLowerCase();
  if (/\b(google\s*pay|gpay|g\s*pay)\b/.test(t)) return 'upi';
  if (/\b(phonepe|phone\s*pe)\b/.test(t)) return 'upi';
  if (/\b(paytm)\b/.test(t)) return 'upi';
  if (/\b(upi|vpa|@ok\w+|@ybl|@paytm)\b/.test(t)) return 'upi';
  if (/\b(neft|imps|rtgs|bank|a\/c|account)\b/.test(t)) return 'bank_transfer';
  if (/\b(cheque|check)\b/.test(t)) return 'cheque';
  if (/\bcard\b/.test(t)) return 'other';
  if (/\bcredit\b/.test(t)) return 'credit';
  if (/\b(cash|नकद)\b/.test(t)) return 'cash';
  return '';
};

/**
 * Deterministic recognition from plain text (pasted text, or text returned by a
 * provider). Values that are not present are left null — nothing is invented.
 * @param {string} text
 * @param {{ documentType?: string }} [options]
 * @returns {object} same shape as normalizeProviderResult
 */
const parseTextExtraction = (text, { documentType = 'bill_photo', engine = ENGINE_TEXT_RULES } = {}) => {
  const content = String(text || '');
  const isPayment = documentType === 'payment_screenshot';

  if (isPayment) {
    const amount = largestCurrencyValue(content)
      ?? parseCurrency(firstLabelMatch(content, [/(?:amount|paid|received)\s*[.:\-]?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i]));
    const dateMatch = matchIndexed(content, [
      /(?:date|on)\s*[.:\-]?\s*(\d{1,4}[/\-.]\d{1,2}[/\-.]\d{2,4})/i,
      /(\d{1,2}[\s\-][A-Za-z]{3,9}[\s\-,]*\d{2,4})/,
    ]);
    const refMatch = matchIndexed(content, LABELS.referenceId);
    const senderMatch = matchIndexed(content, LABELS.senderName);
    const recipientMatch = matchIndexed(content, LABELS.recipientName);
    const status = detectPaymentStatusFromText(content);

    const fields = {
      amount,
      transactionDate: dateMatch.value,
      referenceId: refMatch.value,
      senderName: senderMatch.value,
      recipientName: recipientMatch.value,
      status,
    };
    // Heuristic confidence — the labelled patterns are more reliable than the
    // bare-number fallbacks, and nothing is ever claimed as certain.
    const confidence = {
      amount: amount !== null ? 0.8 : null,
      transactionDate: dateMatch.value ? 0.8 - dateMatch.index * 0.2 : null,
      referenceId: refMatch.value ? 0.85 : null,
      senderName: senderMatch.value ? 0.6 : null,
      recipientName: recipientMatch.value ? 0.6 : null,
      status: status !== 'unknown' ? 0.7 : null,
    };
    return { engine, documentKind: 'payment', fields, lineItems: [], confidence, raw: content };
  }

  const lineItems = parseLineItemsFromText(content);
  const nameMatch = matchIndexed(content, LABELS.customerName);
  const phoneMatch = matchIndexed(content, LABELS.customerPhone);
  const invoiceMatch = matchIndexed(content, LABELS.invoiceNumber);
  const billDateMatch = matchIndexed(content, LABELS.billDate);
  const dueDateMatch = matchIndexed(content, LABELS.dueDate);
  const subtotalMatch = matchIndexed(content, LABELS.subtotal);
  const discountMatch = matchIndexed(content, LABELS.discountAmount);
  const taxMatch = matchIndexed(content, LABELS.taxAmount);
  const grandTotalMatch = matchIndexed(content, LABELS.grandTotal);

  const fields = {
    customerName: nameMatch.value,
    customerPhone: phoneMatch.value,
    invoiceNumber: invoiceMatch.value,
    billDate: billDateMatch.value,
    dueDate: dueDateMatch.value,
    subtotal: parseCurrency(subtotalMatch.value),
    discountAmount: parseCurrency(discountMatch.value),
    taxAmount: parseCurrency(taxMatch.value),
    grandTotal: parseCurrency(grandTotalMatch.value),
    paymentStatus: detectBillPaymentStatusFromText(content),
    paymentMethod: detectPaymentMethodFromText(content),
  };

  const confOf = (match, base) => (match.value ? clamp01(base - match.index * 0.2) : null);
  const confidence = {
    customerName: confOf(nameMatch, 0.75),
    customerPhone: confOf(phoneMatch, 0.85),
    invoiceNumber: confOf(invoiceMatch, 0.8),
    billDate: confOf(billDateMatch, 0.85),
    dueDate: confOf(dueDateMatch, 0.85),
    subtotal: confOf(subtotalMatch, 0.8),
    discountAmount: confOf(discountMatch, 0.8),
    taxAmount: confOf(taxMatch, 0.75),
    grandTotal: confOf(grandTotalMatch, 0.8),
    paymentStatus: fields.paymentStatus ? 0.7 : null,
    paymentMethod: fields.paymentMethod ? 0.7 : null,
  };

  return { engine, documentKind: 'bill', fields, lineItems, confidence, raw: content };
};

/**
 * Normalise an external vision-model JSON payload into the same shape.
 * Unknown / unusable values become null — never defaulted.
 */
const normalizeProviderResult = (raw = {}, { documentType = 'bill_photo', engine = 'vision' } = {}) => {
  const source = raw && typeof raw === 'object' ? raw : {};
  const rawFields = source.fields && typeof source.fields === 'object' ? source.fields : source;
  const confidenceIn = source.confidence && typeof source.confidence === 'object' ? source.confidence : {};

  const documentKind = source.documentKind === 'payment' || documentType === 'payment_screenshot' ? 'payment' : 'bill';
  const keys = documentKind === 'payment' ? PAYMENT_FIELDS : BILL_FIELDS;

  const fields = {};
  const confidence = {};

  for (const key of keys) {
    const value = rawFields[key];
    let parsed = null;

    if (value !== undefined && value !== null && value !== '') {
      if (key === 'amount' || key === 'subtotal' || key === 'discountAmount' || key === 'taxAmount' || key === 'grandTotal') {
        parsed = parseCurrency(value);
      } else if (DATE_FIELDS.has(key)) {
        parsed = value;
      } else if (key === 'paymentStatus') {
        const v = String(value).toLowerCase().trim();
        parsed = BILL_PAYMENT_STATUSES.includes(v) ? v : '';
      } else if (key === 'paymentMethod') {
        const v = String(value).toLowerCase().trim().replace(/\s+/g, '_');
        parsed = BILL_PAYMENT_METHODS.includes(v) ? v : '';
      } else if (key === 'status') {
        const v = String(value).toLowerCase().trim();
        parsed = PAYMENT_STATUSES.includes(v) ? v : 'unknown';
      } else {
        parsed = String(value).slice(0, 120).trim();
      }
    }

    fields[key] = parsed;
    const c = toNum(confidenceIn[key]);
    confidence[key] = parsed === null || parsed === '' ? null : c === null ? null : clamp01(c);
  }

  const rawItems = Array.isArray(source.lineItems) ? source.lineItems : Array.isArray(source.items) ? source.items : [];
  const lineItems = rawItems.map((item) => ({
    name: String(item.name || item.product || item.description || '').slice(0, 120).trim(),
    quantity: toNum(item.quantity ?? item.qty),
    rate: parseCurrency(item.rate ?? item.unitPrice ?? item.price),
    total: parseCurrency(item.total ?? item.amount ?? item.lineTotal),
  }));

  return {
    engine,
    documentKind,
    fields,
    lineItems,
    confidence,
    language: source.language ? String(source.language).slice(0, 12) : '',
    raw: '',
  };
};

/**
 * Finalise a raw extraction: reconcile totals, attach confidences, language and
 * warnings, and compute an honest overall confidence.
 * @param {object} raw result of parseTextExtraction / normalizeProviderResult
 * @param {{ documentType?: string, text?: string }} [options]
 */
const finalize = (raw = {}, { documentType = 'bill_photo', text = '' } = {}) => {
  const documentKind = raw.documentKind === 'payment' ? 'payment' : 'bill';
  const keys = documentKind === 'payment' ? PAYMENT_FIELDS : BILL_FIELDS;
  const fields = raw.fields || {};
  const confidence = raw.confidence || {};

  const lineItems = documentKind === 'bill' ? raw.lineItems || [] : [];
  const validation = reconcileLineItems(lineItems, {
    subtotal: parseCurrency(fields.subtotal),
    taxAmount: parseCurrency(fields.taxAmount),
    discountAmount: parseCurrency(fields.discountAmount),
    grandTotal: parseCurrency(fields.grandTotal),
  });

  const missing = [];
  const warnings = [];
  const extracted = {};

  for (const key of keys) {
    let value = fields[key];

    if (DATE_FIELDS.has(key)) {
      const date = parseDateValue(value);
      extracted[key] = date ? date.toISOString() : null;
      if (!date) missing.push(key);
      continue;
    }

    if (typeof value === 'number') {
      extracted[key] = Number.isFinite(value) ? round2(value) : null;
    } else {
      extracted[key] = value === undefined || value === null ? '' : value;
    }

    const empty = extracted[key] === null || extracted[key] === '';
    if (empty) missing.push(key);

    const c = confidence[key];
    if (!empty && c !== null && c !== undefined && c < 0.6) warnings.push(`uncertain:${key}`);
  }

  for (const key of missing) warnings.push(`missing:${key}`);

  if (documentKind === 'bill') {
    if (validation.mismatchedItems.length > 0) warnings.push('line_items_mismatch');
    if (validation.totalsMatch === false) warnings.push('totals_mismatch');
  }

  const confidences = keys
    .map((key) => confidence[key])
    .filter((c) => c !== null && c !== undefined);

  const overallConfidence = confidences.length
    ? clamp01(confidences.reduce((sum, c) => sum + c, 0) / confidences.length)
    : null;

  const language = raw.language || languageOf(text);

  return {
    available: true,
    reason: '',
    engine: raw.engine || ENGINE_TEXT_RULES,
    language,
    documentKind,
    extracted,
    confidence,
    lineItems: validation.items,
    validation,
    warnings,
    missing,
    overallConfidence,
  };
};

/** An honest "no recognition performed" result — used when nothing can run. */
const unavailableResult = ({ reason = 'not_configured', engine = ENGINE_TEXT_RULES, documentKind = 'bill', error = '' } = {}) => ({
  available: false,
  reason,
  error,
  engine,
  language: '',
  documentKind,
  extracted: {},
  confidence: {},
  lineItems: [],
  validation: reconcileLineItems([], {}),
  warnings: [],
  missing: [],
  overallConfidence: null,
});

module.exports = {
  ENGINE_TEXT_RULES,
  BILL_FIELDS,
  PAYMENT_FIELDS,
  BILL_PAYMENT_STATUSES,
  PAYMENT_STATUSES,
  BILL_PAYMENT_METHODS,
  round2,
  clamp01,
  parseCurrency,
  parseDateValue,
  normalizePhone,
  languageOf,
  reconcileLineItems,
  matchCustomer,
  suggestProducts,
  parseTextExtraction,
  normalizeProviderResult,
  finalize,
  unavailableResult,
};
