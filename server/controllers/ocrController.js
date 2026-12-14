'use strict';
const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Service = require('../models/Service');
const Document = require('../models/Document');
const ocrService = require('../services/ocr/ocrService');
const ocrProvider = require('../services/ocr/ocrProvider');
const ocrPipeline = require('../services/ocr/ocrPipeline');
const { businessFilter } = require('../middleware/businessScope');

/**
 * Phase 4 — OCR endpoints.
 *
 * Every handler runs behind `protect` (routes/ocr.js), scopes all data to
 * req.user._id and is strictly READ-ONLY for money: extraction/review never
 * creates a bill or a transaction. Only POST /bills/confirm writes, and it does
 * so exclusively through the shared bill engine — and never for a payment
 * screenshot.
 */

const DOCUMENT_TYPES = Document.schema.path('documentType').enumValues;
const OCR_TYPES = DOCUMENT_TYPES.filter((type) => type !== 'other');

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected.' });
    return false;
  }
  return true;
};

const handleError = (res, err, scope) => {
  if (err.status) return res.status(err.status).json({ success: false, message: err.message, details: err.details });
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: Object.values(err.errors).map((e) => e.message).join('. '),
    });
  }
  if (err.name === 'CastError') return res.status(400).json({ success: false, message: 'Invalid identifier.' });
  console.error(`${scope}:`, err.message);
  return res.status(500).json({ success: false, message: 'Internal server error.' });
};

const badRequest = (message) => {
  const err = new Error(message);
  err.status = 400;
  return err;
};

const normalizeType = (value, fallback) => {
  const type = String(value || fallback || 'bill_photo');
  if (!DOCUMENT_TYPES.includes(type)) {
    throw badRequest(`Invalid document type. Allowed: ${DOCUMENT_TYPES.join(', ')}.`);
  }
  return type;
};

/** Public-safe document summary (never leaks storagePath). */
const serializeDocument = (doc) => ({
  id: doc._id,
  _id: doc._id,
  customer: doc.customer,
  bill: doc.bill,
  documentType: doc.documentType,
  paymentProvider: doc.paymentProvider || '',
  description: doc.description || '',
  originalFilename: doc.originalFilename,
  mimeType: doc.mimeType,
  sizeBytes: doc.sizeBytes,
  kind: doc.kind,
  verified: Boolean(doc.verified),
  uploadedAt: doc.createdAt,
  ocr: ocrPipeline.serializeOcr(doc),
});

// ─── GET /api/ocr/meta ──────────────────────────────────────────────────────

const getMeta = async (req, res) => {
  try {
    const provider = ocrProvider.describe();
    return res.status(200).json({
      success: true,
      provider: {
        engine: provider.engine,
        label: provider.label,
        externalModelConnected: provider.externalModelConnected,
      },
      supportedDocumentTypes: OCR_TYPES,
      manualEntryFallbackRequired: !provider.externalModelConnected,
      safety: {
        confirmsBills: false,
        confirmsPayments: false,
        note:
          'Recognition only proposes values for your review. A bill is created only when you confirm it, and a payment screenshot never marks a payment as paid.',
      },
    });
  } catch (err) {
    return handleError(res, err, 'ocr meta');
  }
};

// ─── Shared extraction handlers ─────────────────────────────────────────────

/**
 * Run recognition for a payload that is either an already-uploaded document
 * (`{ documentId }`), pasted text (`{ text }`) or an inline image
 * (`{ data: <data URL> }`).
 */
const runForPayload = async ({ owner, documentType, body, businessId = null }) => {
  const { documentId, data, text } = body || {};

  if (documentId) {
    const { document, result, matches } = await ocrPipeline.extractFromDocument({
      owner,
      documentId,
      text: typeof text === 'string' ? text : '',
      businessId,
    });
    return { result, matches, document };
  }

  const dataUrl = typeof data === 'string' ? data : '';
  const rawText = typeof text === 'string' ? text : '';
  if (!dataUrl && !rawText) {
    throw badRequest('Provide a documentId, an image "data" URL, or "text" to recognise.');
  }

  const result = await ocrPipeline.runExtraction({ documentType, dataUrl, text: rawText });
  const matches = await ocrPipeline.buildMatches({
    owner,
    documentKind: result.documentKind,
    fields: result.extracted || {},
    lineItems: result.lineItems || [],
    businessId,
  });
  return { result, matches, document: null };
};

const buildExtractionResponse = ({ result, matches, document }) => ({
  success: true,
  extraction: result,
  matches: {
    customer: matches.customerMatch,
    products: matches.productSuggestions,
  },
  ...(document ? { document: serializeDocument(document) } : {}),
});

// ─── POST /api/ocr/bills/extract ────────────────────────────────────────────

const extractBill = async (req, res) => {
  if (!checkDB(res)) return;
  try {
    const documentType = normalizeType(req.body?.documentType, 'bill_photo');
    if (documentType === 'payment_screenshot') {
      throw badRequest('Use the payment screenshot endpoint for payment documents.');
    }
    const payload = await runForPayload({ owner: req.user._id, documentType, body: req.body || {}, businessId: req.businessId || null });
    return res.status(200).json(buildExtractionResponse(payload));
  } catch (err) {
    return handleError(res, err, 'ocr extract bill');
  }
};

// ─── POST /api/ocr/payments/extract ─────────────────────────────────────────

const extractPayment = async (req, res) => {
  if (!checkDB(res)) return;
  try {
    const payload = await runForPayload({
      owner: req.user._id,
      documentType: 'payment_screenshot',
      body: req.body || {},
      businessId: req.businessId || null,
    });
    return res.status(200).json({
      ...buildExtractionResponse(payload),
      // Explicit, machine-readable reminder for the client.
      paymentConfirmation: { allowed: false, reason: 'payment_screenshots_never_auto_confirm' },
    });
  } catch (err) {
    return handleError(res, err, 'ocr extract payment');
  }
};

// ─── POST /api/ocr/documents/:id/extract ────────────────────────────────────

const extractDocument = async (req, res) => {
  if (!checkDB(res)) return;
  try {
    const { result, matches, document } = await ocrPipeline.extractFromDocument({
      owner: req.user._id,
      documentId: req.params.id,
      text: typeof req.body?.text === 'string' ? req.body.text : '',
      businessId: req.businessId || null,
    });
    return res.status(200).json(buildExtractionResponse({ result, matches, document }));
  } catch (err) {
    return handleError(res, err, 'ocr extract document');
  }
};

// ─── GET /api/ocr/documents/:id/review ──────────────────────────────────────

const getDocumentReview = async (req, res) => {
  if (!checkDB(res)) return;
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid document id.' });
    }
    const document = await Document.findOne({ _id: req.params.id, owner: req.user._id });
    if (!document) return res.status(404).json({ success: false, message: 'Document not found.' });

    const ocr = ocrPipeline.serializeOcr(document);
    const matches = await ocrPipeline.buildMatches({
      owner: req.user._id,
      documentKind: ocr.documentKind,
      fields: ocr.fields || {},
      lineItems: ocr.lineItems || [],
      businessId: req.businessId || null,
    });

    const processed = ocr.status === 'processed';
    return res.status(200).json({
      success: true,
      document: serializeDocument(document),
      extraction: {
        available: processed,
        status: ocr.status,
        reason: processed ? '' : ocr.status === 'none' ? 'not_processed' : 'not_configured',
        engine: ocr.engine,
        providerLabel: ocr.providerLabel,
        language: ocr.language,
        documentKind: ocr.documentKind,
        extracted: ocr.fields || {},
        lineItems: ocr.lineItems || [],
        confidence: ocr.confidence ?? null,
        warnings: ocr.warnings || [],
        processedAt: ocr.processedAt || null,
      },
      matches: {
        customer: matches.customerMatch,
        products: matches.productSuggestions,
      },
      confirmedBill: ocr.confirmedBill || null,
      paymentConfirmation: { allowed: false, reason: 'payment_screenshots_never_auto_confirm' },
    });
  } catch (err) {
    return handleError(res, err, 'ocr document review');
  }
};

// ─── POST /api/ocr/match/customer ───────────────────────────────────────────

const matchCustomer = async (req, res) => {
  if (!checkDB(res)) return;
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone : '';
    const customers = await Customer.find({ owner: req.user._id, ...businessFilter(req) }).select('name phone').limit(500).lean();
    const match = ocrService.matchCustomer({ name, phone }, customers);
    return res.status(200).json({ success: true, match });
  } catch (err) {
    return handleError(res, err, 'ocr match customer');
  }
};

// ─── POST /api/ocr/match/products ───────────────────────────────────────────

const matchProducts = async (req, res) => {
  if (!checkDB(res)) return;
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const services = await Service.find({ owner: req.user._id, isActive: true })
      .select('name unit customUnit rate trackInventory')
      .limit(500)
      .lean();
    const suggestions = ocrService.suggestProducts(
      items.map((item) => ({ name: typeof item?.name === 'string' ? item.name : '' })),
      services
    );
    return res.status(200).json({ success: true, suggestions });
  } catch (err) {
    return handleError(res, err, 'ocr match products');
  }
};

// ─── POST /api/ocr/bills/confirm ────────────────────────────────────────────

/**
 * Confirm a reviewed bill. This is the ONLY OCR write that creates money, and
 * it delegates to the shared bill engine (ownership checks + DB transaction +
 * ledger entries + inventory deduction). Payment screenshots are rejected.
 */
const confirmBill = async (req, res) => {
  if (!checkDB(res)) return;
  try {
    const body = req.body || {};
    const { documentId = null, customerId, lines, billDate, discountAmount, paidAmount, paymentMethod, description, notes } = body;

    if (!customerId) throw badRequest('A customer must be selected before confirming the bill.');
    if (!Array.isArray(lines) || lines.length === 0) {
      throw badRequest('At least one bill line is required. Review the recognised items first.');
    }

    const result = await ocrPipeline.confirmBill({
      owner: req.user._id,
      documentId,
      businessId: req.businessId || null,
      billType: req.businessType === 'tractor_business' ? 'tractor' : 'shop',
      input: {
        customerId,
        lines,
        billDate,
        discountAmount,
        paidAmount,
        paymentMethod,
        description,
        notes,
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Bill confirmed and created.',
      bill: result.bill,
      invoiceNumber: result.invoiceNumber,
      stockDeducted: result.stockDeducted,
      documentId: result.documentId,
    });
  } catch (err) {
    return handleError(res, err, 'ocr confirm bill');
  }
};

// Keep a helper exported for the document controller's upload-time OCR.
const extractionForBuffer = async ({ owner, documentType, buffer, mimeType, text = '', businessId = null }) => {
  const dataUrl = buffer ? `data:${mimeType};base64,${buffer.toString('base64')}` : '';
  const result = await ocrPipeline.runExtraction({ documentType, dataUrl, text });
  const matches = await ocrPipeline.buildMatches({
    owner,
    documentKind: result.documentKind,
    fields: result.extracted || {},
    lineItems: result.lineItems || [],
    businessId,
  });
  return { result, matches };
};

module.exports = {
  getMeta,
  extractBill,
  extractPayment,
  extractDocument,
  getDocumentReview,
  matchCustomer,
  matchProducts,
  confirmBill,
  serializeDocument,
  extractionForBuffer,
};
