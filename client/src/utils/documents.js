/**
 * Shared helpers for the Smart Document Management UI (Phase 3).
 * Keeps validation rules in one place so client and server agree.
 */
import documentService from '../services/documentService';

export const MAX_UPLOAD_MB = 10;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];

export const DOCUMENT_TYPES = ['bill_photo', 'bill_pdf', 'payment_screenshot', 'invoice', 'other'];
export const PAYMENT_PROVIDERS = ['upi', 'google_pay', 'phonepe', 'paytm', 'bank', 'whatsapp', 'other'];
export const EXTRACTION_STATUSES = ['unknown', 'success', 'pending', 'failed'];

// Types that show the payment-details section.
export const PAYMENT_TYPES = ['payment_screenshot', 'other'];

export const DOCUMENT_TYPE_LABEL_KEY = {
  bill_photo: 'typeBillPhoto',
  bill_pdf: 'typeBillPdf',
  payment_screenshot: 'typePaymentScreenshot',
  invoice: 'typeInvoice',
  other: 'typeOther',
};

export const PROVIDER_LABEL_KEY = {
  upi: 'providerUpi',
  google_pay: 'providerGooglePay',
  phonepe: 'providerPhonePe',
  paytm: 'providerPaytm',
  bank: 'providerBank',
  whatsapp: 'providerWhatsapp',
  other: 'providerOther',
};

export const STATUS_LABEL_KEY = {
  unknown: 'statusUnknown',
  success: 'statusSuccess',
  pending: 'statusPending',
  failed: 'statusFailed',
};

const EXTENSION_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

export const formatBytes = (bytes) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

export const fileExtension = (name = '') => {
  const parts = String(name).toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : '';
};

/**
 * Client-side pre-validation of a picked file.
 * @returns {{ ok: true, mimeType: string } | { ok: false, errorKey: string, size?: number }}
 */
export const validateFile = (file) => {
  if (!file) return { ok: false, errorKey: 'validateNoFile' };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, errorKey: 'validateSize', size: MAX_UPLOAD_MB };
  }
  const ext = fileExtension(file.name);
  const mime = file.type || EXTENSION_MIME[ext] || '';
  if (!ALLOWED_MIME_TYPES.includes(mime) || !ALLOWED_EXTENSIONS.includes(ext)) {
    return { ok: false, errorKey: 'validateType' };
  }
  return { ok: true, mimeType: mime };
};

/** Read a File/Blob as a data URL. */
export const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('read_error'));
    reader.readAsDataURL(file);
  });

/** Camera captures arrive as data URLs — estimate the decoded byte size. */
export const estimateDataUrlBytes = (dataUrl = '') => {
  const base64 = dataUrl.split(',')[1] || '';
  return Math.max(0, Math.round((base64.length * 3) / 4));
};

export const isImageDoc = (doc) => doc?.kind === 'image';
export const isPdfDoc = (doc) => doc?.kind === 'pdf';
export const docTypeLabelKey = (type) => DOCUMENT_TYPE_LABEL_KEY[type] || 'typeOther';
export const providerLabelKey = (provider) => PROVIDER_LABEL_KEY[provider] || 'providerOther';
export const statusLabelKey = (status) => STATUS_LABEL_KEY[status] || 'statusUnknown';

export const docTitle = (doc) => doc?.description || doc?.originalFilename || '';

export const formatDocDate = (value) =>
  value
    ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

/**
 * Download a stored document through the authenticated endpoint (there is no
 * public file URL). Triggers a browser save using the original filename.
 */
export const downloadStoredDocument = async (doc) => {
  const id = doc?.id || doc?._id;
  if (!id) throw new Error('missing_document_id');
  const res = await documentService.getDownloadBlob(id);
  const blobUrl = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = doc.originalFilename || 'document';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
};
