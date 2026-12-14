'use strict';
const fs = require('fs');
const mongoose = require('mongoose');
const Document = require('../models/Document');
const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const Bill = require('../models/Bill');
const Reminder = require('../models/Reminder');
const storage = require('../utils/documentStorage');
const ocrPipeline = require('../services/ocr/ocrPipeline');
const { extractionForBuffer } = require('./ocrController');

const DOCUMENT_TYPES = Document.schema.path('documentType').enumValues;
const PAYMENT_PROVIDERS = Document.schema.path('paymentProvider').enumValues;
const EXTRACTION_STATUSES = Document.schema.path('extracted.status').enumValues;

// Types where a payment provider makes sense.
const PAYMENT_TYPES = ['payment_screenshot', 'other'];

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ success: false, message: 'Database not connected.' });
    return false;
  }
  return true;
};

const handleError = (res, err, scope) => {
  if (err.statusCode) {
    return res.status(err.statusCode).json({ success: false, message: err.message });
  }
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: Object.values(err.errors).map((e) => e.message).join('. '),
    });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Invalid identifier.' });
  }
  console.error(`${scope}:`, err.message);
  return res.status(500).json({ success: false, message: 'Internal server error.' });
};

const badRequest = (message, statusCode = 400) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

/** Shape returned to clients — never leaks storagePath / storedFilename. */
const sanitize = (doc) => ({
  id: doc._id,
  _id: doc._id,
  customer: doc.customer,
  transaction: doc.transaction,
  bill: doc.bill,
  reminder: doc.reminder,
  business: doc.business,
  documentType: doc.documentType,
  paymentProvider: doc.paymentProvider || '',
  description: doc.description || '',
  originalFilename: doc.originalFilename,
  mimeType: doc.mimeType,
  sizeBytes: doc.sizeBytes,
  kind: doc.kind,
  extracted: {
    amount: doc.extracted?.amount ?? null,
    transactionDate: doc.extracted?.transactionDate ?? null,
    referenceId: doc.extracted?.referenceId || '',
    senderName: doc.extracted?.senderName || '',
    status: doc.extracted?.status || 'unknown',
  },
  verified: Boolean(doc.verified),
  verifiedAt: doc.verifiedAt || null,
  // Phase 4 — text recognition review block (inert: never creates money).
  ocr: ocrPipeline.serializeOcr(doc),
  uploadedAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

const isValidId = (value) => Boolean(value) && mongoose.Types.ObjectId.isValid(value);

/**
 * Validate every association and derive the implied ones.
 * Guarantees the linked records belong to the requesting owner.
 */
const resolveAssociations = async (userId, input) => {
  const result = {
    customer: null,
    transaction: null,
    bill: null,
    reminder: null,
    business: null,
  };

  if (input.customer) {
    if (!isValidId(input.customer)) throw badRequest('Invalid customer id.');
    const customer = await Customer.findOne({ _id: input.customer, owner: userId }).select('_id business');
    if (!customer) throw badRequest('Customer not found.', 404);
    result.customer = customer._id;
    result.business = customer.business || null;
  }

  if (input.transaction) {
    if (!isValidId(input.transaction)) throw badRequest('Invalid transaction id.');
    const tx = await Transaction.findOne({ _id: input.transaction, owner: userId })
      .select('_id customer business');
    if (!tx) throw badRequest('Transaction not found.', 404);
    result.transaction = tx._id;
    result.customer = tx.customer || result.customer;
    result.business = tx.business || result.business;
  }

  if (input.bill) {
    if (!isValidId(input.bill)) throw badRequest('Invalid bill id.');
    const bill = await Bill.findOne({ _id: input.bill, owner: userId }).select('_id customer business');
    if (!bill) throw badRequest('Bill not found.', 404);
    result.bill = bill._id;
    result.customer = bill.customer || result.customer;
    result.business = bill.business || result.business;
  }

  if (input.reminder) {
    if (!isValidId(input.reminder)) throw badRequest('Invalid reminder id.');
    const reminder = await Reminder.findOne({ _id: input.reminder, owner: userId })
      .select('_id customer transaction');
    if (!reminder) throw badRequest('Reminder not found.', 404);
    result.reminder = reminder._id;
    result.customer = reminder.customer || result.customer;
    result.transaction = result.transaction || reminder.transaction || null;
  }

  return result;
};

const parseExtracted = (raw) => {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;

  if (raw.amount !== undefined && raw.amount !== null && raw.amount !== '') {
    const amount = Number(raw.amount);
    if (Number.isNaN(amount) || amount < 0) throw badRequest('Extracted amount must be a positive number.');
    out.amount = amount;
  }
  if (raw.transactionDate) {
    const d = new Date(raw.transactionDate);
    if (Number.isNaN(d.getTime())) throw badRequest('Extracted date is invalid.');
    out.transactionDate = d;
  }
  if (raw.referenceId !== undefined) out.referenceId = String(raw.referenceId).slice(0, 120).trim();
  if (raw.senderName !== undefined) out.senderName = String(raw.senderName).slice(0, 120).trim();
  if (raw.status !== undefined && raw.status !== '') {
    if (!EXTRACTION_STATUSES.includes(raw.status)) {
      throw badRequest(`Invalid payment status. Allowed: ${EXTRACTION_STATUSES.join(', ')}.`);
    }
    out.status = raw.status;
  }
  return out;
};

const parseListQuery = (query) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
};

// ─── Controllers ───────────────────────────────────────────────────────────

/** POST /api/documents */
const createDocument = async (req, res) => {
  if (!checkDB(res)) return;

  const owner = req.user._id;
  let stored = null;

  try {
    const body = req.body || {};

    const documentType = body.documentType || 'bill_photo';
    if (!DOCUMENT_TYPES.includes(documentType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid document type. Allowed: ${DOCUMENT_TYPES.join(', ')}.`,
      });
    }

    let paymentProvider = body.paymentProvider || '';
    if (paymentProvider && !PAYMENT_PROVIDERS.includes(paymentProvider)) {
      return res.status(400).json({
        success: false,
        message: `Invalid payment provider. Allowed: ${PAYMENT_PROVIDERS.filter(Boolean).join(', ')}.`,
      });
    }
    if (paymentProvider && !PAYMENT_TYPES.includes(documentType)) paymentProvider = '';

    const originalFilename = String(body.originalFilename || body.filename || 'document')
      .slice(0, 260)
      .replace(/[\r\n]/g, ' ')
      .trim() || 'document';

    const { buffer, declaredMime } = storage.decodePayload(body.data || body.dataUrl);
    const meta = storage.validateBuffer(buffer, declaredMime);

    const links = await resolveAssociations(owner, body);

    stored = await storage.saveBuffer(owner, buffer, meta.ext);

    const document = await Document.create({
      owner,
      business: links.business,
      customer: links.customer,
      transaction: links.transaction,
      bill: links.bill,
      reminder: links.reminder,
      documentType,
      paymentProvider,
      description: String(body.description || '').slice(0, 500).trim(),
      originalFilename,
      storedFilename: stored.storedFilename,
      storagePath: stored.storagePath,
      mimeType: meta.mimeType,
      sizeBytes: meta.sizeBytes,
      kind: meta.kind,
      checksum: meta.checksum,
      extracted: parseExtracted(body.extracted),
    });

    // Optional: run text recognition at upload time (opt-in via `runOcr`).
    // Never fatal — the upload always succeeds even when recognition cannot
    // run, and no value is ever fabricated (missing fields stay empty).
    const wantOcr = body.runOcr === true || body.runOcr === 'true';
    if (wantOcr && documentType !== 'other') {
      try {
        const bufForOcr = meta.kind === 'image' ? buffer : null;
        const { result, matches } = await extractionForBuffer({
          owner,
          documentType,
          buffer: bufForOcr,
          mimeType: meta.mimeType,
          text: typeof body.text === 'string' ? body.text : '',
          businessId: req.businessId || null,
        });
        const matchedCustomerId =
          matches.customerMatch?.status === 'matched'
            ? matches.customerMatch.customer?._id || null
            : null;
        ocrPipeline.applyExtraction(document, result, { customerId: matchedCustomerId });
        await document.save();
      } catch (ocrErr) {
        console.error('createDocument ocr:', ocrErr.message);
      }
    }

    return res.status(201).json({ success: true, document: sanitize(document) });
  } catch (err) {
    if (stored?.storagePath) await storage.removeStoredFile(stored.storagePath);
    return handleError(res, err, 'createDocument');
  }
};

/** GET /api/documents */
const getDocuments = async (req, res) => {
  if (!checkDB(res)) return;

  try {
    const { page, limit, skip } = parseListQuery(req.query);
    const filter = { owner: req.user._id };

    for (const key of ['customer', 'transaction', 'bill', 'reminder']) {
      const value = req.query[key];
      if (!value) continue;
      if (!isValidId(value)) {
        return res.status(400).json({ success: false, message: `Invalid ${key} id.` });
      }
      filter[key] = value;
    }
    if (req.query.documentType) {
      if (!DOCUMENT_TYPES.includes(req.query.documentType)) {
        return res.status(400).json({ success: false, message: 'Invalid document type filter.' });
      }
      filter.documentType = req.query.documentType;
    }
    if (req.query.kind && ['image', 'pdf'].includes(req.query.kind)) filter.kind = req.query.kind;

    const [documents, total] = await Promise.all([
      Document.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Document.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      documents: documents.map(sanitize),
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      total,
      hasMore: skip + documents.length < total,
    });
  } catch (err) {
    return handleError(res, err, 'getDocuments');
  }
};

/** GET /api/documents/:id */
const getDocumentById = async (req, res) => {
  if (!checkDB(res)) return;

  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid document id.' });
    }
    const document = await Document.findOne({ _id: req.params.id, owner: req.user._id });
    if (!document) return res.status(404).json({ success: false, message: 'Document not found.' });

    return res.status(200).json({ success: true, document: sanitize(document) });
  } catch (err) {
    return handleError(res, err, 'getDocumentById');
  }
};

/**
 * GET /api/documents/:id/content?download=1
 * Streams the stored file with an authenticated, owner-scoped check.
 * The file is never exposed through a public/static URL.
 */
const getDocumentContent = async (req, res) => {
  if (!checkDB(res)) return;

  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid document id.' });
    }
    const document = await Document.findOne({ _id: req.params.id, owner: req.user._id })
      .select('+storagePath');
    if (!document) return res.status(404).json({ success: false, message: 'Document not found.' });

    let absolutePath;
    try {
      absolutePath = storage.resolveStoragePath(document.storagePath);
    } catch {
      return res.status(500).json({ success: false, message: 'Stored file path is invalid.' });
    }

    let stats = null;
    try {
      stats = await fs.promises.stat(absolutePath);
    } catch {
      stats = null;
    }
    if (!stats || !stats.isFile()) {
      return res.status(404).json({ success: false, message: 'Stored file is missing.' });
    }

    const disposition = req.query.download === '1' || req.query.download === 'true'
      ? 'attachment'
      : 'inline';
    const asciiName = document.originalFilename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');

    res.setHeader('Content-Type', document.mimeType);
    res.setHeader('Content-Length', stats.size);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(document.originalFilename)}`
    );

    return res.sendFile(absolutePath);
  } catch (err) {
    return handleError(res, err, 'getDocumentContent');
  }
};

/** PATCH /api/documents/:id */
const updateDocument = async (req, res) => {
  if (!checkDB(res)) return;

  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid document id.' });
    }
    const document = await Document.findOne({ _id: req.params.id, owner: req.user._id });
    if (!document) return res.status(404).json({ success: false, message: 'Document not found.' });

    const body = req.body || {};

    if (body.description !== undefined) {
      document.description = String(body.description).slice(0, 500).trim();
    }
    if (body.documentType !== undefined) {
      if (!DOCUMENT_TYPES.includes(body.documentType)) {
        return res.status(400).json({ success: false, message: 'Invalid document type.' });
      }
      document.documentType = body.documentType;
    }
    if (body.paymentProvider !== undefined) {
      if (body.paymentProvider && !PAYMENT_PROVIDERS.includes(body.paymentProvider)) {
        return res.status(400).json({ success: false, message: 'Invalid payment provider.' });
      }
      document.paymentProvider = body.paymentProvider || '';
    }

    // Re-association (e.g. attaching an existing bill scan to a reminder).
    if (['customer', 'transaction', 'bill', 'reminder'].some((k) => body[k] !== undefined)) {
      const links = await resolveAssociations(req.user._id, {
        customer: body.customer !== undefined ? body.customer : document.customer,
        transaction: body.transaction !== undefined ? body.transaction : document.transaction,
        bill: body.bill !== undefined ? body.bill : document.bill,
        reminder: body.reminder !== undefined ? body.reminder : document.reminder,
      });
      document.customer = links.customer;
      document.transaction = links.transaction;
      document.bill = links.bill;
      document.reminder = links.reminder;
      if (links.business) document.business = links.business;
    }

    if (body.extracted !== undefined) {
      const extracted = parseExtracted(body.extracted);
      const current = document.extracted ? document.extracted.toObject() : {};
      document.extracted = { ...current, ...extracted };
    }

    if (body.verified !== undefined) {
      const verified = Boolean(body.verified);
      document.verified = verified;
      document.verifiedAt = verified ? new Date() : null;
    }

    await document.save();
    return res.status(200).json({ success: true, document: sanitize(document) });
  } catch (err) {
    return handleError(res, err, 'updateDocument');
  }
};

/** DELETE /api/documents/:id */
const deleteDocument = async (req, res) => {
  if (!checkDB(res)) return;

  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid document id.' });
    }
    const document = await Document.findOne({ _id: req.params.id, owner: req.user._id })
      .select('+storagePath');
    if (!document) return res.status(404).json({ success: false, message: 'Document not found.' });

    await storage.removeStoredFile(document.storagePath);
    await Document.deleteOne({ _id: document._id, owner: req.user._id });

    return res.status(200).json({ success: true, message: 'Document deleted.' });
  } catch (err) {
    return handleError(res, err, 'deleteDocument');
  }
};

module.exports = {
  DOCUMENT_TYPES,
  PAYMENT_PROVIDERS,
  createDocument,
  getDocuments,
  getDocumentById,
  getDocumentContent,
  updateDocument,
  deleteDocument,
};
