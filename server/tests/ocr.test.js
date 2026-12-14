const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const ocrService = require('../services/ocr/ocrService');
const ocrProvider = require('../services/ocr/ocrProvider');
const ocrPipeline = require('../services/ocr/ocrPipeline');
const ocrRouter = require('../routes/ocr');
const realApp = require('../app');

/**
 * Phase 4 — OCR tests.
 *
 * These cover the deterministic, side-effect-free core (the text-rules engine,
 * reconciliation, matching, dedupe fingerprint, provider config detection and
 * the HTTP wiring). No database and no external model are required, so the
 * suite also proves the honest-degradation path works when nothing is
 * configured.
 */

const listenApp = (expressApp) =>
  new Promise((resolve) => {
    const server = http.createServer(expressApp);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ baseUrl: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(r)) });
    });
  });

const BILL_TEXT = [
  'Sharma Traders',
  'Invoice No: 1001',
  'Customer Name: Ramesh Kumar',
  'Mobile: 9876543210',
  'Bill Date: 05/01/2026',
  '1. Basmati Rice 2 x 500 = 1000',
  '2. Urea Fertilizer 1 x 300 = 300',
  'Sub Total: 1300',
  'GST: 100',
  'Grand Total: 1400',
  'Due Date: 20-Jan-2026',
  'Status: Unpaid',
].join('\n');

// ─── Primitives ─────────────────────────────────────────────────────────────

test('OCR currency and date parsing handle Indian formats', () => {
  assert.equal(ocrService.parseCurrency('₹ 1,00,000.50'), 100000.5);
  assert.equal(ocrService.parseCurrency('Rs. 500/-'), 500);
  assert.equal(ocrService.parseCurrency(''), null);
  assert.equal(ocrService.parseCurrency('n/a'), null);

  assert.equal(ocrService.parseDateValue('05/01/2026').toISOString().slice(0, 10), '2026-01-05');
  assert.equal(ocrService.parseDateValue('20-Jan-2026').toISOString().slice(0, 10), '2026-01-20');
  assert.equal(ocrService.parseDateValue('2026-03-09').toISOString().slice(0, 10), '2026-03-09');
  assert.equal(ocrService.parseDateValue('not a date'), null);
  assert.equal(ocrService.parseDateValue(''), null);

  assert.equal(ocrService.normalizePhone('+91 98765 43210'), '9876543210');
});

// ─── Text-rules engine ──────────────────────────────────────────────────────

test('Text-rules engine extracts a bill without inventing values', () => {
  const finalized = ocrService.finalize(ocrService.parseTextExtraction(BILL_TEXT, { documentType: 'bill_photo' }), {
    documentType: 'bill_photo',
    text: BILL_TEXT,
  });

  assert.equal(finalized.available, true);
  assert.equal(finalized.documentKind, 'bill');
  assert.equal(finalized.engine, ocrService.ENGINE_TEXT_RULES);

  assert.equal(finalized.extracted.customerName, 'Ramesh Kumar');
  assert.equal(finalized.extracted.customerPhone, '9876543210');
  assert.equal(finalized.extracted.invoiceNumber, '1001');
  assert.equal(finalized.extracted.grandTotal, 1400);
  assert.equal(finalized.extracted.subtotal, 1300);
  assert.equal(finalized.extracted.taxAmount, 100);
  assert.equal(finalized.extracted.paymentStatus, 'unpaid');
  assert.equal(finalized.extracted.billDate.slice(0, 10), '2026-01-05');
  assert.equal(finalized.extracted.dueDate.slice(0, 10), '2026-01-20');

  assert.equal(finalized.lineItems.length, 2);
  assert.equal(finalized.lineItems[0].name, 'Basmati Rice');
  assert.equal(finalized.lineItems[0].total, 1000);
  assert.equal(finalized.validation.lineTotalSum, 1300);
  assert.equal(finalized.validation.totalsMatch, true);
  assert.deepEqual(finalized.validation.mismatchedItems, []);
});

test('Text-rules engine leaves absent fields empty (nothing fabricated)', () => {
  const finalized = ocrService.finalize(ocrService.parseTextExtraction('', { documentType: 'bill_photo' }), {
    documentType: 'bill_photo',
    text: '',
  });

  assert.equal(finalized.available, true);
  assert.equal(finalized.extracted.customerName, '');
  // Missing non-date fields surface as '' (and as a "missing:" warning); missing
  // dates surface as null. Neither is ever defaulted to a guessed value.
  assert.equal(finalized.extracted.grandTotal, '');
  assert.equal(finalized.extracted.billDate, null);
  assert.equal(finalized.lineItems.length, 0);
  assert.equal(finalized.overallConfidence, null);
  assert.ok(finalized.warnings.includes('missing:customerName'));
  assert.ok(finalized.warnings.includes('missing:grandTotal'));
});

test('Line-item reconciliation flags derived totals and mismatches', () => {
  const reconciliation = ocrService.reconcileLineItems(
    [
      { name: 'Derived Item', quantity: 3, rate: 100 },
      { name: 'Wrong Total', quantity: 2, rate: 100, total: 999 },
    ],
    { grandTotal: 1299 }
  );

  assert.equal(reconciliation.items[0].derived, true);
  assert.equal(reconciliation.items[0].total, 300);
  assert.equal(reconciliation.items[1].mismatched, true);
  assert.deepEqual(reconciliation.mismatchedItems, ['Wrong Total']);
});

test('Payment screenshots produce a payment-kind result (never a bill)', () => {
  const paymentText = 'Paid to Sharma Traders\nAmount: ₹ 2,500\nUTR: 412345678901\nDate: 06/01/2026\nStatus: Success';
  const finalized = ocrService.finalize(
    ocrService.parseTextExtraction(paymentText, { documentType: 'payment_screenshot' }),
    { documentType: 'payment_screenshot', text: paymentText }
  );

  assert.equal(finalized.documentKind, 'payment');
  assert.equal(finalized.extracted.amount, 2500);
  assert.equal(finalized.extracted.referenceId, '412345678901');
  assert.equal(finalized.extracted.status, 'success');
  assert.equal(finalized.lineItems.length, 0);
});

test('Provider result normalization keeps unknown values null and validates enums', () => {
  const normalized = ocrService.normalizeProviderResult(
    {
      documentKind: 'bill',
      fields: { customerName: 'Amit', grandTotal: '₹1,200', paymentStatus: 'PAID', paymentMethod: 'UPI', billDate: '2026-02-02' },
      lineItems: [{ product: 'Wheat Seeds', qty: 4, unitPrice: 50 }],
      confidence: { grandTotal: 0.9 },
    },
    { documentType: 'bill_photo' }
  );

  assert.equal(normalized.fields.customerName, 'Amit');
  assert.equal(normalized.fields.grandTotal, 1200);
  assert.equal(normalized.fields.paymentStatus, 'paid');
  assert.equal(normalized.fields.paymentMethod, 'upi');
  assert.equal(normalized.lineItems[0].name, 'Wheat Seeds');
  assert.equal(normalized.lineItems[0].quantity, 4);
  assert.equal(normalized.lineItems[0].rate, 50);
  // Unmentioned fields stay null instead of being defaulted.
  assert.equal(normalized.fields.invoiceNumber, null);
});

// ─── Matching ───────────────────────────────────────────────────────────────

test('matchCustomer prefers exact phone and surfaces ambiguity', () => {
  const customers = [
    { _id: 'c1', name: 'Ramesh Kumar', phone: '9876543210' },
    { _id: 'c2', name: 'Suresh Kumar', phone: '9998887776' },
  ];

  const byPhone = ocrService.matchCustomer({ name: '', phone: '+91 98765 43210' }, customers);
  assert.equal(byPhone.status, 'matched');
  assert.equal(byPhone.matchType, 'phone');
  assert.equal(byPhone.customer._id, 'c1');

  const none = ocrService.matchCustomer({ name: 'Nobody Here', phone: '' }, customers);
  assert.equal(none.status, 'none');

  const ambiguous = ocrService.matchCustomer(
    { name: '', phone: '9000000000' },
    [
      { _id: 'd1', name: 'A', phone: '9000000000' },
      { _id: 'd2', name: 'B', phone: '9000000000' },
    ]
  );
  assert.equal(ambiguous.status, 'ambiguous');
  assert.equal(ambiguous.candidates.length, 2);
});

test('suggestProducts ranks an exact catalogue match as confident', () => {
  const services = [
    { _id: 's1', name: 'Urea Fertilizer', unit: 'bag', rate: 300, trackInventory: true },
    { _id: 's2', name: 'Basmati Rice', unit: 'kg', rate: 500, trackInventory: true },
  ];

  const suggestions = ocrService.suggestProducts(
    [{ name: 'Urea Fertilizer' }, { name: 'Unknown Widget' }],
    services
  );

  assert.equal(suggestions[0].suggestions[0].name, 'Urea Fertilizer');
  assert.equal(suggestions[0].confident, true);
  assert.deepEqual(suggestions[1].suggestions, []);
  assert.equal(suggestions[1].confident, false);
});

// ─── Dedupe + honest degradation ────────────────────────────────────────────

test('buildDedupeKey is deterministic and stable across uploads of the same bill', () => {
  const input = { customerId: 'cust-1', invoiceNumber: 'INV-7', grandTotal: 1400, billDate: '2026-01-05T00:00:00.000Z' };
  const key = ocrPipeline.buildDedupeKey(input);
  assert.equal(key, 'bill|cust-1|inv-7|1400|2026-01-05');
  assert.equal(ocrPipeline.buildDedupeKey(input), key);
  assert.notEqual(
    ocrPipeline.buildDedupeKey({ ...input, grandTotal: 1450 }),
    key
  );
});

test('runExtraction degrades honestly when no engine can run', async () => {
  const empty = await ocrPipeline.runExtraction({ documentType: 'bill_photo' });
  assert.equal(empty.available, false);
  assert.equal(empty.reason, 'no_input');

  const imageOnly = await ocrPipeline.runExtraction({
    documentType: 'bill_photo',
    dataUrl: 'data:image/png;base64,AAAA',
  });
  assert.equal(imageOnly.available, false);
  assert.equal(imageOnly.reason, 'not_configured');

  const withText = await ocrPipeline.runExtraction({ documentType: 'bill_photo', text: BILL_TEXT });
  assert.equal(withText.available, true);
  assert.equal(withText.extracted.grandTotal, 1400);
});

test('OCR document-kind helpers separate bills from payment screenshots', () => {
  assert.equal(ocrPipeline.isPaymentType('payment_screenshot'), true);
  assert.equal(ocrPipeline.isPaymentType('bill_photo'), false);
  assert.equal(ocrPipeline.kindOf('payment_screenshot'), 'payment');
  assert.equal(ocrPipeline.kindOf('bill_photo'), 'bill');
});

// ─── Provider configuration detection ───────────────────────────────────────

test('vision provider reports itself unconfigured and never exposes a key', () => {
  const keys = ['AI_ENABLED', 'AI_API_KEY', 'AI_PROVIDER', 'AI_BASE_URL', 'AI_MODEL', 'AI_OCR_MODEL'];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  for (const k of keys) delete process.env[k];

  try {
    assert.equal(ocrProvider.isExternalActive(), false);
    const info = ocrProvider.describe();
    assert.equal(info.externalModelConnected, false);
    assert.equal(info.engine, ocrService.ENGINE_TEXT_RULES);
    assert.equal(Object.prototype.hasOwnProperty.call(info, 'apiKey'), false);

    process.env.AI_ENABLED = 'true';
    process.env.AI_API_KEY = 'test-key-not-real';
    process.env.AI_PROVIDER = 'openai';
    assert.equal(ocrProvider.isExternalActive(), true);
    const configured = ocrProvider.describe();
    assert.equal(configured.externalModelConnected, true);
    assert.equal(configured.engine, 'openai');
    assert.equal(JSON.stringify(configured).includes('test-key-not-real'), false);
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

// ─── HTTP wiring ────────────────────────────────────────────────────────────

test('OCR routes are mounted under /api/ocr and are protected', async () => {
  assert.equal(typeof ocrRouter, 'function');

  const srv = await listenApp(realApp);
  try {
    const res = await fetch(`${srv.baseUrl}/api/ocr/meta`);
    const data = await res.json();
    assert.equal(res.status, 401);
    assert.equal(data.success, false);
  } finally {
    await srv.close();
  }
});
