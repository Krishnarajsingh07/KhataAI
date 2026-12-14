import api from './api';

/**
 * Phase 4 — Document text-recognition (OCR) service.
 *
 * Recognition is read-only: extracting or reviewing a document NEVER creates a
 * bill or payment. Only `confirmBill` writes money, and it never runs for a
 * payment screenshot (the server rejects that).
 */
const ocrService = {
  /** Provider status + safety guarantees. */
  getMeta: () => api.get('/ocr/meta'),

  /** Extract from an uploaded document (by id). */
  extractDocument: (id, data = {}) => api.post(`/ocr/documents/${id}/extract`, data),

  /** Stored recognition result + fresh customer/product matches for review. */
  reviewDocument: (id) => api.get(`/ocr/documents/${id}/review`),

  /** Extract from a raw payload: { documentId } | { data: dataUrl } | { text }. */
  extractBill: (data) => api.post('/ocr/bills/extract', data),
  extractPayment: (data) => api.post('/ocr/payments/extract', data),

  /** Match a recognised customer (name/phone) against saved customers. */
  matchCustomer: (data) => api.post('/ocr/match/customer', data),

  /** Suggest catalogue products for recognised line items. */
  matchProducts: (data) => api.post('/ocr/match/products', data),

  /** Confirm a reviewed bill — the only OCR call that creates money. */
  confirmBill: (data) => api.post('/ocr/bills/confirm', data),
};

export default ocrService;
