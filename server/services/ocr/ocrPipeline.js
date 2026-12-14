'use strict';
const fs = require('fs');
const mongoose = require('mongoose');
const Customer = require('../../models/Customer');
const Service = require('../../models/Service');
const Document = require('../../models/Document');
const storage = require('../../utils/documentStorage');
const ocrService = require('./ocrService');
const ocrProvider = require('./ocrProvider');
const billService = require('../billService');

/**
 * Phase 4 — OCR orchestration.
 *
 * Glue between the pure recogniser (ocrService), the optional vision provider
 * (ocrProvider), the document store and the existing bill engine. Keeps the
 * HTTP controllers thin and, more importantly, keeps three hard guarantees in
 * ONE place:
 *
 *   1. Nothing is ever fabricated — a value is only stored when it was actually
 *      recognised. `available:false` is returned honestly when no engine can
 *      run (e.g. an image upload with no vision model configured).
 *   2. Recognition is INERT — extracting or reviewing a document never creates a
 *      bill, a transaction or a payment.
 *   3. A payment screenshot can never become a bill/payment automatically; only
 *      an explicit bill confirmation (via the shared billService) writes money.
 */

const fail = (status, message, details) => {
  const err = new Error(message);
  err.status = status;
  if (details !== undefined) err.details = details;
  return err;
};

const isPaymentType = (documentType) => documentType === 'payment_screenshot';

/** Normalised document kind used by the recogniser. */
const kindOf = (documentType) => (isPaymentType(documentType) ? 'payment' : 'bill');

// ─── Recognition ────────────────────────────────────────────────────────────

/**
 * Run recognition over an image (vision provider, when configured) or over
 * plain text (deterministic rules engine). Never throws, never fabricates.
 * @returns {Promise<object>} the `finalize()` shape plus `providerLabel`.
 */
const runExtraction = async ({
  documentType = 'bill_photo',
  dataUrl = '',
  text = '',
  timeoutMs = 45000,
} = {}) => {
  const documentKind = kindOf(documentType);
  const provider = ocrProvider.describe();
  const image = String(dataUrl || '');
  const rawText = String(text || '');

  // 1. External vision model — only when a key is actually configured.
  if (image && ocrProvider.isExternalActive()) {
    const res = await ocrProvider.recognize({ dataUrl: image, documentType, timeoutMs });

    if (res.ok && res.data) {
      const normalized = ocrService.normalizeProviderResult(res.data, {
        documentType,
        engine: ocrProvider.providerName(),
      });
      return { ...ocrService.finalize(normalized, { documentType, text: rawText }), providerLabel: provider.label };
    }

    // The provider failed. Fall back to the rules engine when we have text —
    // otherwise report the failure honestly instead of inventing anything.
    if (rawText) {
      return {
        ...ocrService.finalize(ocrService.parseTextExtraction(rawText, { documentType }), {
          documentType,
          text: rawText,
        }),
        providerLabel: provider.label,
        providerError: res.error || '',
      };
    }
    return {
      ...ocrService.unavailableResult({
        reason: 'provider_failed',
        engine: ocrProvider.providerName() || ocrService.ENGINE_TEXT_RULES,
        documentKind,
        error: res.error || '',
      }),
      providerLabel: provider.label,
    };
  }

  // 2. Deterministic text-rules engine (pasted text / a future PDF text layer).
  if (rawText) {
    return {
      ...ocrService.finalize(ocrService.parseTextExtraction(rawText, { documentType }), { documentType, text: rawText }),
      providerLabel: provider.label,
    };
  }

  // 3. Nothing can run. Images need a vision model; say so instead of guessing.
  return {
    ...ocrService.unavailableResult({
      reason: image ? 'not_configured' : 'no_input',
      engine: ocrService.ENGINE_TEXT_RULES,
      documentKind,
    }),
    providerLabel: provider.label,
  };
};

// ─── Matching (customers / products) ────────────────────────────────────────

/**
 * Match recognised values against the owner's real customers and catalogue.
 * Read-only and always owner-scoped.
 */
const buildMatches = async ({ owner, documentKind, fields = {}, lineItems = [], businessId = null }) => {
  const ownerId = new mongoose.Types.ObjectId(String(owner));

  if (documentKind === 'payment') {
    return { customerMatch: { status: 'none', matchType: '', candidates: [] }, productSuggestions: [] };
  }

  const scope = businessId ? { business: businessId } : {};
  const [customers, services] = await Promise.all([
    Customer.find({ owner: ownerId, ...scope }).select('name phone').limit(500).lean(),
    Service.find({ owner: ownerId, isActive: true, ...scope })
      .select('name unit customUnit rate trackInventory')
      .limit(500)
      .lean(),
  ]);

  const customerMatch = ocrService.matchCustomer(
    { name: fields.customerName || '', phone: fields.customerPhone || '' },
    customers
  );

  const productSuggestions = ocrService.suggestProducts(
    lineItems.map((item) => ({ name: item?.name || '' })),
    services
  );

  return { customerMatch, productSuggestions };
};

// ─── Persistence on the document ────────────────────────────────────────────

/**
 * Content fingerprint used to block duplicate bill processing. Two uploads of
 * the same bill (same customer, invoice, total and date) produce one key.
 */
const buildDedupeKey = ({ customerId = '', invoiceNumber = '', grandTotal = null, billDate = '' } = {}) => {
  const total = grandTotal === null || grandTotal === undefined ? '' : String(grandTotal);
  const date = billDate ? String(billDate).slice(0, 10) : '';
  const invoice = String(invoiceNumber || '').trim().toLowerCase();
  // Without an invoice number the fingerprint is weaker, so fall back to the
  // amount + date + customer triple which still uniquely identifies most bills.
  return ['bill', String(customerId || ''), invoice, total, date]
    .filter((part) => part !== '' && part !== 'undefined')
    .join('|')
    .slice(0, 220);
};

/** Write a recogniser result onto the document (in memory; caller saves). */
const applyExtraction = (document, result, { customerId = null } = {}) => {
  document.ocr = {
    status: result.available ? 'processed' : 'unavailable',
    engine: result.engine || '',
    providerLabel: result.providerLabel || '',
    language: result.language || '',
    documentKind: result.documentKind === 'payment' ? 'payment' : 'bill',
    confidence: result.overallConfidence ?? null,
    warnings: Array.isArray(result.warnings) ? result.warnings.slice(0, 40) : [],
    fields: result.extracted || {},
    lineItems: (result.lineItems || []).map((item) => ({
      name: item.name || '',
      quantity: item.quantity ?? null,
      rate: item.rate ?? null,
      total: item.total ?? null,
      derived: Boolean(item.derived),
      mismatched: Boolean(item.mismatched),
    })),
    customer: customerId || null,
    processedAt: new Date(),
    dedupeKey: document.ocr?.dedupeKey || '',
    confirmedBill: document.ocr?.confirmedBill || null,
    confirmedAt: document.ocr?.confirmedAt || null,
  };
  document.markModified('ocr');
};

/** Public-safe view of a document's stored OCR block. */
const serializeOcr = (document) => {
  const ocr = (document.ocr && document.ocr.toObject ? document.ocr.toObject() : document.ocr) || {};
  return {
    status: ocr.status || 'none',
    engine: ocr.engine || '',
    providerLabel: ocr.providerLabel || '',
    language: ocr.language || '',
    documentKind: ocr.documentKind || 'bill',
    confidence: ocr.confidence ?? null,
    warnings: ocr.warnings || [],
    fields: ocr.fields || {},
    lineItems: ocr.lineItems || [],
    customer: ocr.customer || null,
    processedAt: ocr.processedAt || null,
    confirmedBill: ocr.confirmedBill || null,
    confirmedAt: ocr.confirmedAt || null,
  };
};

/** Read a stored image/document back into a data URL for the vision provider. */
const storedFileToDataUrl = async (document) => {
  if (!document.storagePath) return '';
  let absolutePath;
  try {
    absolutePath = storage.resolveStoragePath(document.storagePath);
  } catch {
    return '';
  }
  try {
    const buffer = await fs.promises.readFile(absolutePath);
    return `data:${document.mimeType};base64,${buffer.toString('base64')}`;
  } catch {
    return '';
  }
};

/**
 * Recognise an already-uploaded document and persist the review block.
 * `text` may be supplied to run the deterministic engine (e.g. a PDF text
 * layer the client extracted); images otherwise rely on the vision provider.
 */
const extractFromDocument = async ({ owner, documentId, text = '', businessId = null }) => {
  if (!mongoose.Types.ObjectId.isValid(documentId)) throw fail(400, 'Invalid document id.');

  const document = await Document.findOne({ _id: documentId, owner }).select('+storagePath');
  if (!document) throw fail(404, 'Document not found.');

  const documentType = document.documentType || 'bill_photo';
  const dataUrl = document.kind === 'image' ? await storedFileToDataUrl(document) : '';
  const result = await runExtraction({ documentType, dataUrl, text });

  const matches = await buildMatches({
    owner,
    documentKind: result.documentKind,
    fields: result.extracted || {},
    lineItems: result.lineItems || [],
    businessId,
  });

  const matchedCustomerId =
    matches.customerMatch?.status === 'matched' ? matches.customerMatch.customer?._id || null : null;

  applyExtraction(document, result, { customerId: matchedCustomerId });
  await document.save();

  return { document, result, matches };
};

// ─── Confirmation (bill creation) ───────────────────────────────────────────

/**
 * Confirm a reviewed bill and create the real Bill (plus its ledger entries and
 * inventory deduction) through the SHARED bill engine. Never called for a
 * payment screenshot.
 *
 * @returns {Promise<{ bill, invoiceNumber, stockDeducted, documentId }>}
 */
const confirmBill = async ({ owner, documentId = null, input = {}, businessId = null, billType = 'shop' }) => {
  let document = null;

  if (documentId) {
    if (!mongoose.Types.ObjectId.isValid(documentId)) throw fail(400, 'Invalid document id.');
    document = await Document.findOne({ _id: documentId, owner });
    if (!document) throw fail(404, 'Document not found.');

    if (isPaymentType(document.documentType)) {
      throw fail(
        400,
        'A payment screenshot can never be turned into a bill. Payments are recorded only through Receive Payment.'
      );
    }
    if (document.ocr?.confirmedBill) {
      throw fail(409, 'This document has already been confirmed as a bill.');
    }
  }

  // Content-based duplicate guard: block the same bill being processed twice
  // (e.g. the same photo uploaded and confirmed twice).
  const dedupeKey = buildDedupeKey({
    customerId: input.customerId || '',
    invoiceNumber: input.invoiceNumber || '',
    grandTotal: input.grandTotal ?? null,
    billDate: input.billDate || '',
  });

  if (dedupeKey) {
    const duplicate = await Document.findOne({
      owner,
      'ocr.dedupeKey': dedupeKey,
      'ocr.confirmedBill': { $ne: null },
    })
      .select('_id')
      .lean();
    if (duplicate && String(duplicate._id) !== String(documentId || '')) {
      throw fail(
        409,
        'This bill appears to be a duplicate of an already-confirmed bill. Open the existing bill before creating another.'
      );
    }
  }

  const { bill, invoiceNumber, stockDeducted } = await billService.createBillForUser({
    ownerId: owner,
    businessId,
    billType,
    input,
  });

  if (document) {
    document.bill = bill._id;
    document.verified = true;
    document.verifiedAt = new Date();
    document.ocr.dedupeKey = dedupeKey;
    document.ocr.confirmedBill = bill._id;
    document.ocr.confirmedAt = new Date();
    document.ocr.customer = bill.customer?._id || bill.customer || document.ocr.customer || null;
    document.markModified('ocr');
    await document.save();
  }

  return { bill, invoiceNumber, stockDeducted, documentId: document ? document._id : null };
};

module.exports = {
  kindOf,
  isPaymentType,
  runExtraction,
  buildMatches,
  buildDedupeKey,
  applyExtraction,
  serializeOcr,
  extractFromDocument,
  confirmBill,
};
