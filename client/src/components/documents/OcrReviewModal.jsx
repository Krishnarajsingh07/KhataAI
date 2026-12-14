import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import billingService from '../../services/billingService';
import customerService from '../../services/customerService';
import ocrService from '../../services/ocrService';
import { formatINR } from '../../utils/transactions';
import { docTitle } from '../../utils/documents';

const inputClass =
  'w-full px-3 py-2 text-[12.5px] rounded-lg border border-[#E7E5E4] bg-white text-[#1A1A1A] outline-none focus:border-[#047857]';
const labelClass = 'block text-[11px] font-semibold text-[#57534E] mb-1';

const PAYMENT_METHODS = ['', 'cash', 'upi', 'bank_transfer', 'cheque', 'credit', 'other'];

const toDateInput = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

const num = (value) => {
  if (value === '' || value === null || value === undefined) return '';
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : '';
};

/** Build the editable form state from an extraction payload. */
const buildForm = (extracted = {}) => ({
  customerName: extracted.customerName || '',
  customerPhone: extracted.customerPhone || '',
  invoiceNumber: extracted.invoiceNumber || '',
  billDate: toDateInput(extracted.billDate),
  dueDate: toDateInput(extracted.dueDate),
  subtotal: num(extracted.subtotal),
  discountAmount: num(extracted.discountAmount),
  taxAmount: num(extracted.taxAmount),
  grandTotal: num(extracted.grandTotal),
  paymentStatus: extracted.paymentStatus || '',
  paymentMethod: extracted.paymentMethod || '',
  paidAmount: '',
  amount: num(extracted.amount),
  transactionDate: toDateInput(extracted.transactionDate),
  referenceId: extracted.referenceId || '',
  senderName: extracted.senderName || '',
  status: extracted.status || 'unknown',
});

let lineKeySeed = 0;
const nextLineKey = () => {
  lineKeySeed += 1;
  return `ocr-line-${lineKeySeed}`;
};

/** Build editable lines, pre-filling the best product suggestion. */
const buildLines = (lineItems = [], productMatches = []) =>
  (Array.isArray(lineItems) ? lineItems : []).map((item, index) => {
    const suggestions = productMatches[index]?.suggestions || [];
    const top = suggestions[0] || null;
    const confident = Boolean(productMatches[index]?.confident);
    return {
      key: nextLineKey(),
      matchIndex: index,
      name: item.name || '',
      quantity: num(item.quantity),
      rate: num(item.rate ?? (confident && top ? top.rate : '')),
      total: num(item.total),
      serviceId: confident && top ? String(top.id) : '',
    };
  });

/**
 * Phase 4 — OCR review & correction modal.
 *
 * Recognition only PROPOSES values; the owner corrects them and, for a bill,
 * explicitly confirms to create the real Bill (through the shared billing +
 * inventory engine). A payment screenshot can never be confirmed here — it is
 * shown for reference only and money is recorded only via Receive Payment.
 */
export default function OcrReviewModal({ doc, onClose, onConfirmed }) {
  const { t } = useTranslation();
  const docId = doc?.id || doc?._id;

  const [running, setRunning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [review, setReview] = useState(null);
  const [form, setForm] = useState(buildForm({}));
  const [lines, setLines] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]);
  const [done, setDone] = useState(null);
  const [fetchedKey, setFetchedKey] = useState(null);

  const loading = Boolean(docId) && fetchedKey !== docId;

  const extraction = review?.extraction || null;
  const documentKind = extraction?.documentKind || (doc?.documentType === 'payment_screenshot' ? 'payment' : 'bill');
  const isPayment = documentKind === 'payment';
  const processed = extraction?.available === true;
  const customerMatch = review?.matches?.customer || null;

  const applyReview = useCallback((payload) => {
    setReview(payload);
    setForm(buildForm(payload?.extraction?.extracted || {}));
    setLines(buildLines(payload?.extraction?.lineItems || [], payload?.matches?.products || []));
    const matched = payload?.matches?.customer?.customer;
    const matchedId = matched?._id || matched?.id || '';
    setCustomerId((current) => current || String(matchedId || ''));
  }, []);

  useEffect(() => {
    if (!docId) return undefined;
    let cancelled = false;

    ocrService
      .reviewDocument(docId)
      .then((res) => {
        if (cancelled) return;
        applyReview(res.data);
        setError('');
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || t('ocr.errorLoad'));
      })
      .finally(() => {
        if (!cancelled) setFetchedKey(docId);
      });

    return () => { cancelled = true; };
  }, [applyReview, docId, t]);

  // Customers (for manual selection) + catalogue (for product mapping).
  useEffect(() => {
    let cancelled = false;
    customerService
      .getAll({ limit: 200 })
      .then((res) => { if (!cancelled) setCustomers(res.data?.customers || []); })
      .catch(() => { if (!cancelled) setCustomers([]); });
    billingService
      .getServices()
      .then((res) => { if (!cancelled) setServices(res.data?.services || []); })
      .catch(() => { if (!cancelled) setServices([]); });
    return () => { cancelled = true; };
  }, []);

  const runScan = async () => {
    if (!docId) return;
    setRunning(true);
    setError('');
    try {
      const res = await ocrService.extractDocument(docId, {});
      applyReview(res.data);
    } catch (err) {
      setError(err.response?.data?.message || t('ocr.errorScan'));
    } finally {
      setRunning(false);
    }
  };

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const updateLine = (key, patch) =>
    setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  const addLine = () =>
    setLines((prev) => [
      ...prev,
      { key: nextLineKey(), matchIndex: -1, name: '', quantity: '1', rate: '', total: '', serviceId: '' },
    ]);

  const removeLine = (key) => setLines((prev) => prev.filter((line) => line.key !== key));

  const mappedLines = useMemo(
    () => lines.filter((line) => line.serviceId && Number(line.quantity) > 0 && Number(line.rate) > 0),
    [lines]
  );

  const canConfirm = !isPayment && Boolean(customerId) && mappedLines.length > 0;

  const handleConfirm = async () => {
    if (!canConfirm || confirming) return;
    setConfirming(true);
    setError('');
    try {
      const res = await ocrService.confirmBill({
        documentId: docId,
        customerId,
        lines: mappedLines.map((line) => ({
          serviceId: line.serviceId,
          quantity: Number(line.quantity),
          rate: Number(line.rate),
        })),
        billDate: form.billDate || undefined,
        discountAmount: form.discountAmount === '' ? 0 : Number(form.discountAmount),
        paidAmount: form.paidAmount === '' ? 0 : Number(form.paidAmount),
        paymentMethod: WHITELIST_METHOD(form.paymentMethod),
        description: form.invoiceNumber ? `Bill ${form.invoiceNumber}` : docTitle(doc),
      });
      setDone(res.data);
      onConfirmed?.(res.data);
    } catch (err) {
      setError(err.response?.data?.message || t('ocr.errorConfirm'));
    } finally {
      setConfirming(false);
    }
  };

  const customerOptions = useMemo(() => {
    const list = [...customers];
    const matched = customerMatch?.customer;
    if (matched && !list.some((c) => String(c._id || c.id) === String(matched._id || matched.id))) {
      list.unshift(matched);
    }
    return list;
  }, [customers, customerMatch]);

  const warningText = (warning) => {
    if (warning.startsWith('missing:')) {
      return t('ocr.warningMissing', { field: t(`ocr.field_${warning.slice(8)}`) });
    }
    if (warning.startsWith('uncertain:')) {
      return t('ocr.warningUncertain', { field: t(`ocr.field_${warning.slice(10)}`) });
    }
    if (warning === 'line_items_mismatch') return t('ocr.warningLineMismatch');
    if (warning === 'totals_mismatch') return t('ocr.warningTotalsMismatch');
    return warning;
  };

  const unavailableReasonText = () => {
    const reason = extraction?.reason;
    if (reason === 'not_configured') return t('ocr.reasonNotConfigured');
    if (reason === 'no_input') return t('ocr.reasonNoInput');
    if (reason === 'provider_failed') return t('ocr.reasonProviderFailed');
    if (reason === 'not_processed') return t('ocr.reasonNotProcessed');
    return t('ocr.reasonGeneric');
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={() => { if (!confirming && !running) onClose(); }}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-3xl border border-[#EDEBE8] shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[#F5F5F3]">
          <div className="min-w-0">
            <h3 className="text-[16px] font-bold text-[#1A1A1A] truncate flex items-center gap-2">
              <ScanLine size={17} className="text-[#047857]" />
              {isPayment ? t('ocr.titlePayment') : t('ocr.titleBill')}
            </h3>
            <p className="text-[11.5px] text-[#78716C] truncate">{docTitle(doc)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={confirming || running}
            aria-label={t('ocr.close')}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#F5F5F3] text-[#78716C] hover:bg-[#E7E5E4] flex-shrink-0 disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-6 py-5 overflow-y-auto space-y-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-14">
              <Loader2 size={22} className="animate-spin text-[#047857]" />
              <p className="text-[12.5px] text-[#78716C] mt-3">{t('ocr.loading')}</p>
            </div>
          ) : done ? (
            <div className="flex flex-col items-center text-center py-10">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3 bg-[#ECFDF5]">
                <CheckCircle2 size={26} className="text-[#047857]" />
              </div>
              <p className="text-[15px] font-bold text-[#1A1A1A]">{t('ocr.billCreated')}</p>
              <p className="text-[12.5px] text-[#78716C] mt-1">
                {t('ocr.billCreatedBody', { invoice: done.invoiceNumber || '' })}
              </p>
            </div>
          ) : (
            <>
              {error && (
                <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-[12.5px] text-red-700">
                  <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {isPayment && (
                <div className="flex items-start gap-2 px-3.5 py-3 rounded-xl bg-[#FEF9EE] border border-[#E9D8B4] text-[12px] text-[#92400E]">
                  <ShieldCheck size={15} className="mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-bold">{t('ocr.paymentSafetyTitle')}</p>
                    <p className="mt-0.5">{t('ocr.paymentSafetyBody')}</p>
                  </div>
                </div>
              )}

              {!processed && (
                <div className="rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] p-4">
                  <div className="flex items-start gap-2 text-[12.5px] text-[#57534E]">
                    <AlertTriangle size={15} className="mt-0.5 flex-shrink-0 text-[#B4832E]" />
                    <div>
                      <p className="font-semibold text-[#1A1A1A]">
                        {extraction?.status === 'none' ? t('ocr.scanNotRun') : t('ocr.unavailableTitle')}
                      </p>
                      <p className="mt-0.5">{unavailableReasonText()}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={runScan}
                      disabled={running}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-[#047857] text-white hover:bg-[#065F46] disabled:opacity-60"
                    >
                      {running ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                      {running ? t('ocr.running') : t('ocr.runScan')}
                    </button>
                  </div>
                </div>
              )}

              {(processed || extraction?.status === 'unavailable') && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11.5px] text-[#78716C]">
                    {processed
                      ? t('ocr.reviewHint')
                      : t('ocr.manualFallback')}
                  </p>
                  {processed && (
                    <button
                      type="button"
                      onClick={runScan}
                      disabled={running}
                      className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#047857] hover:underline disabled:opacity-60"
                    >
                      {running ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                      {t('ocr.rescan')}
                    </button>
                  )}
                </div>
              )}

              {extraction?.confidence != null && processed && (
                <p className="text-[11px] text-[#A8A29E]">
                  {t('ocr.confidence')}: {Math.round((extraction.confidence || 0) * 100)}% · {extraction.engine}
                </p>
              )}

              {/* Recognised fields — always editable so the owner can correct. */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {isPayment ? (
                  <>
                    <Field label={t('ocr.field_amount')} value={form.amount} onChange={(v) => setField('amount', v)} type="number" />
                    <Field label={t('ocr.field_transactionDate')} value={form.transactionDate} onChange={(v) => setField('transactionDate', v)} type="date" />
                    <Field label={t('ocr.field_referenceId')} value={form.referenceId} onChange={(v) => setField('referenceId', v)} />
                    <Field label={t('ocr.field_senderName')} value={form.senderName} onChange={(v) => setField('senderName', v)} />
                    <div>
                      <label className={labelClass}>{t('ocr.field_status')}</label>
                      <select className={inputClass} value={form.status} onChange={(e) => setField('status', e.target.value)}>
                        {['unknown', 'success', 'pending', 'failed'].map((s) => (
                          <option key={s} value={s}>{t(`ocr.payStatus_${s}`)}</option>
                        ))}
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <Field label={t('ocr.field_customerName')} value={form.customerName} onChange={(v) => setField('customerName', v)} />
                    <Field label={t('ocr.field_customerPhone')} value={form.customerPhone} onChange={(v) => setField('customerPhone', v)} />
                    <Field label={t('ocr.field_invoiceNumber')} value={form.invoiceNumber} onChange={(v) => setField('invoiceNumber', v)} />
                    <Field label={t('ocr.field_billDate')} value={form.billDate} onChange={(v) => setField('billDate', v)} type="date" />
                    <Field label={t('ocr.field_dueDate')} value={form.dueDate} onChange={(v) => setField('dueDate', v)} type="date" />
                    <Field label={t('ocr.field_grandTotal')} value={form.grandTotal} onChange={(v) => setField('grandTotal', v)} type="number" />
                    <Field label={t('ocr.field_subtotal')} value={form.subtotal} onChange={(v) => setField('subtotal', v)} type="number" />
                    <Field label={t('ocr.field_discount')} value={form.discountAmount} onChange={(v) => setField('discountAmount', v)} type="number" />
                    <Field label={t('ocr.field_tax')} value={form.taxAmount} onChange={(v) => setField('taxAmount', v)} type="number" />
                  </>
                )}
              </div>

              {!isPayment && (
                <>
                  {/* Customer match */}
                  <div className="rounded-xl border border-[#EDEBE8] p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12.5px] font-bold text-[#1A1A1A]">{t('ocr.customer')}</p>
                      {customerMatch?.status === 'matched' && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#ECFDF5] text-[#047857]">
                          {t('ocr.matchFound')}
                        </span>
                      )}
                      {customerMatch?.status === 'ambiguous' && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#FEF9EE] text-[#92400E]">
                          {t('ocr.matchAmbiguous')}
                        </span>
                      )}
                      {(!customerMatch || customerMatch.status === 'none') && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#F5F5F3] text-[#57534E]">
                          {t('ocr.matchNone')}
                        </span>
                      )}
                    </div>
                    <select
                      className={inputClass}
                      value={customerId}
                      onChange={(e) => setCustomerId(e.target.value)}
                    >
                      <option value="">{t('ocr.chooseCustomer')}</option>
                      {customerOptions.map((c) => (
                        <option key={c._id || c.id} value={c._id || c.id}>
                          {c.name}{c.phone ? ` · ${c.phone}` : ''}
                        </option>
                      ))}
                    </select>
                    {customerMatch?.status === 'ambiguous' && customerMatch.candidates?.length > 1 && (
                      <p className="text-[11px] text-[#92400E]">
                        {t('ocr.ambiguousHint', { count: customerMatch.candidates.length })}
                      </p>
                    )}
                  </div>

                  {/* Line items */}
                  <div className="rounded-xl border border-[#EDEBE8] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[12.5px] font-bold text-[#1A1A1A]">{t('ocr.lineItems')}</p>
                      <button
                        type="button"
                        onClick={addLine}
                        className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#047857] hover:underline"
                      >
                        <Plus size={12} /> {t('ocr.addLine')}
                      </button>
                    </div>

                    {lines.length === 0 ? (
                      <p className="text-[11.5px] text-[#A8A29E]">{t('ocr.noLines')}</p>
                    ) : (
                      <div className="space-y-2">
                        {lines.map((line) => {
                          const suggestions = review?.matches?.products?.[line.matchIndex]?.suggestions || [];
                          return (
                            <div key={line.key} className="rounded-lg border border-[#F0EFED] bg-[#FAFAF9] p-2.5 space-y-2">
                              <div className="flex items-center gap-2">
                                <input
                                  className={inputClass}
                                  placeholder={t('ocr.lineName')}
                                  value={line.name}
                                  onChange={(e) => updateLine(line.key, { name: e.target.value })}
                                />
                                <button
                                  type="button"
                                  onClick={() => removeLine(line.key)}
                                  aria-label={t('ocr.removeLine')}
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-red-600 hover:bg-red-50 flex-shrink-0"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                              <div className="grid grid-cols-3 gap-2">
                                <input
                                  className={inputClass}
                                  type="number"
                                  min="0"
                                  placeholder={t('ocr.lineQty')}
                                  value={line.quantity}
                                  onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                                />
                                <input
                                  className={inputClass}
                                  type="number"
                                  min="0"
                                  placeholder={t('ocr.lineRate')}
                                  value={line.rate}
                                  onChange={(e) => updateLine(line.key, { rate: e.target.value })}
                                />
                                <input
                                  className={inputClass}
                                  type="number"
                                  min="0"
                                  placeholder={t('ocr.lineTotal')}
                                  value={line.total}
                                  onChange={(e) => updateLine(line.key, { total: e.target.value })}
                                />
                              </div>
                              <select
                                className={inputClass}
                                value={line.serviceId}
                                onChange={(e) => updateLine(line.key, { serviceId: e.target.value })}
                              >
                                <option value="">{t('ocr.chooseProduct')}</option>
                                {services.map((s) => {
                                  const inSuggestions = suggestions.some((sg) => String(sg.id) === String(s._id || s.id));
                                  return (
                                    <option key={s._id || s.id} value={s._id || s.id}>
                                      {s.name}{inSuggestions ? ' ★' : ''}{s.rate ? ` · ${formatINR(s.rate)}` : ''}
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <p className="text-[11px] text-[#A8A29E]">{t('ocr.lineMapHint')}</p>
                  </div>

                  {/* Payment received now (rest becomes credit automatically). */}
                  <div className="rounded-xl border border-[#EDEBE8] p-4 space-y-3">
                    <p className="text-[12.5px] font-bold text-[#1A1A1A]">{t('ocr.paymentNow')}</p>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label={t('ocr.paidAmount')} value={form.paidAmount} onChange={(v) => setField('paidAmount', v)} type="number" />
                      <div>
                        <label className={labelClass}>{t('ocr.paymentMethod')}</label>
                        <select className={inputClass} value={form.paymentMethod} onChange={(e) => setField('paymentMethod', e.target.value)}>
                          <option value="">{t('ocr.methodDefault')}</option>
                          {PAYMENT_METHODS.filter(Boolean).map((m) => (
                            <option key={m} value={m}>{t(`ocr.method_${m}`)}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#A8A29E]">{t('ocr.paymentNowHint')}</p>
                  </div>
                </>
              )}

              {processed && (extraction?.warnings?.length > 0) && (
                <div className="rounded-xl border border-[#E9D8B4] bg-[#FEF9EE] p-3.5">
                  <p className="text-[11.5px] font-bold text-[#92400E] mb-1.5">{t('ocr.warnings')}</p>
                  <ul className="space-y-0.5">
                    {extraction.warnings.map((w) => (
                      <li key={w} className="text-[11.5px] text-[#92400E]">• {warningText(w)}</li>
                    ))}
                  </ul>
                </div>
              )}

              {!isPayment && extraction?.validation?.totalsMatch === false && (
                <p className="text-[11.5px] text-[#92400E]">{t('ocr.warningTotalsMismatch')}</p>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 border-t border-[#F5F5F3] bg-[#FAFAF9]">
          <p className="text-[11px] text-[#A8A29E] max-w-md">
            {isPayment ? t('ocr.footerPayment') : t('ocr.footerBill')}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={confirming}
              className="px-4 py-2 rounded-xl text-[12.5px] font-semibold border border-[#E7E5E4] bg-white text-[#57534E] hover:bg-[#F5F5F3] disabled:opacity-50"
            >
              {t('ocr.close')}
            </button>
            {!isPayment && !done && (
              <button
                type="button"
                onClick={handleConfirm}
                disabled={!canConfirm || confirming || running}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold bg-[#047857] text-white hover:bg-[#065F46] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {confirming ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                {confirming ? t('ocr.confirming') : t('ocr.confirmBill')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Guard the payment method against the server's allowed values. */
function WHITELIST_METHOD(value) {
  return PAYMENT_METHODS.includes(value) && value ? value : 'cash';
}

function Field({ label, value, onChange, type = 'text' }) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <input
        className={inputClass}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
