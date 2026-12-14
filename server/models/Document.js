const mongoose = require('mongoose');

/**
 * One recognised bill line, kept exactly as detected (never invented).
 * `derived` marks a total computed from quantity × rate; `mismatched` marks a
 * declared total that disagrees with quantity × rate.
 */
const ocrLineSchema = new mongoose.Schema(
  {
    name: { type: String, default: '', maxlength: 120, trim: true },
    quantity: { type: Number, default: null },
    rate: { type: Number, default: null },
    total: { type: Number, default: null },
    derived: { type: Boolean, default: false },
    mismatched: { type: Boolean, default: false },
    // Optional link to an existing catalogue product once the user confirms it.
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', default: null },
  },
  { _id: false }
);

/**
 * OCR review block (Phase 4). Stores the LATEST recognition result for the
 * document plus the human review outcome. This record is inert: it never
 * creates a bill, a transaction or a payment by itself. A bill is only created
 * when the owner explicitly confirms the review (and only for bill documents),
 * and `confirmedBill` is the guard that a document can never be billed twice.
 */
const ocrSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['none', 'processed', 'unavailable', 'failed'],
      default: 'none',
    },
    engine: { type: String, default: '' },
    providerLabel: { type: String, default: '', maxlength: 200 },
    language: { type: String, default: '', maxlength: 12 },
    documentKind: { type: String, enum: ['bill', 'payment'], default: 'bill' },
    confidence: { type: Number, default: null },
    warnings: { type: [String], default: [] },
    // Recognised values exactly as extracted (bill or payment field set).
    fields: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    lineItems: { type: [ocrLineSchema], default: [] },
    // Customer chosen during review (matched or manually picked).
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    processedAt: { type: Date, default: null },
    // Content fingerprint used to block duplicate bill processing.
    dedupeKey: { type: String, default: '', maxlength: 220 },
    confirmedBill: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', default: null },
    confirmedAt: { type: Date, default: null },
  },
  { _id: false }
);

/**
 * Document — Smart Document Management (Phase 3).
 *
 * Stores METADATA only. The binary file lives on disk outside MongoDB
 * (see utils/documentStorage.js) and is served exclusively through the
 * authenticated endpoint GET /api/documents/:id/content.
 *
 * A document can be associated with any combination of customer /
 * transaction / bill / reminder. Associations are always owner-scoped.
 */
const documentSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      default: null,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
      index: true,
    },
    transaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
      index: true,
    },
    bill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bill',
      default: null,
      index: true,
    },
    reminder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reminder',
      default: null,
      index: true,
    },

    documentType: {
      type: String,
      enum: ['bill_photo', 'bill_pdf', 'payment_screenshot', 'invoice', 'other'],
      default: 'bill_photo',
      index: true,
    },
    // Only meaningful for payment screenshots.
    paymentProvider: {
      type: String,
      enum: ['upi', 'google_pay', 'phonepe', 'paytm', 'bank', 'whatsapp', 'other', ''],
      default: '',
    },

    description: {
      type: String,
      default: '',
      maxlength: 500,
      trim: true,
    },

    // ── Stored file metadata ──────────────────────────────────────────────
    originalFilename: {
      type: String,
      required: true,
      maxlength: 260,
      trim: true,
    },
    storedFilename: { type: String, required: true },
    // Relative path (ownerId/yyyy-mm/random.ext) — never exposed to clients.
    storagePath: { type: String, required: true, select: false },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    kind: { type: String, enum: ['image', 'pdf'], required: true },
    checksum: { type: String, default: '' },

    // ── User-reviewed extracted information (no OCR in this phase) ────────
    extracted: {
      amount: { type: Number, default: null, min: 0 },
      transactionDate: { type: Date, default: null },
      referenceId: { type: String, default: '', maxlength: 120, trim: true },
      senderName: { type: String, default: '', maxlength: 120, trim: true },
      status: {
        type: String,
        enum: ['unknown', 'success', 'pending', 'failed'],
        default: 'unknown',
      },
    },
    // True only after the user explicitly confirms the payment manually.
    // This flag NEVER mutates a Transaction on its own.
    verified: { type: Boolean, default: false },
    verifiedAt: { type: Date, default: null },

    // ── Phase 4 — text recognition review (see ocrSchema above) ───────────
    ocr: { type: ocrSchema, default: () => ({}) },
  },
  { timestamps: true }
);

documentSchema.index({ owner: 1, customer: 1, createdAt: -1 });
documentSchema.index({ owner: 1, transaction: 1, createdAt: -1 });
documentSchema.index({ owner: 1, bill: 1, createdAt: -1 });
documentSchema.index({ owner: 1, reminder: 1, createdAt: -1 });
documentSchema.index({ owner: 1, documentType: 1, createdAt: -1 });
// Duplicate-bill guard: one content fingerprint can only be confirmed once.
documentSchema.index({ owner: 1, 'ocr.dedupeKey': 1 });

module.exports = mongoose.model('Document', documentSchema);
