import {
  AlertCircle,
  Download,
  ExternalLink,
  Loader2,
  ScanLine,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import documentService from '../../services/documentService';
import {
  DOCUMENT_TYPE_LABEL_KEY,
  PAYMENT_TYPES,
  PROVIDER_LABEL_KEY,
  STATUS_LABEL_KEY,
  docTitle,
  downloadStoredDocument,
  formatBytes,
  formatDocDate,
} from '../../utils/documents';
import { formatINR } from '../../utils/transactions';

const Meta = ({ label, value }) => (
  <div className="min-w-0">
    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#A8A29E]">{label}</p>
    <p className="text-[12.5px] text-[#1A1A1A] truncate">{value || '—'}</p>
  </div>
);

/**
 * Authenticated preview modal. Documents are streamed as blobs through the
 * API — there is no public document URL to leak.
 */
export default function DocumentPreviewModal({ doc, onClose, onDelete, onReview }) {
  const { t } = useTranslation();
  const docId = doc?.id || doc?._id;

  const [url, setUrl] = useState('');
  const [fetchedId, setFetchedId] = useState(null);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  const loading = Boolean(docId) && fetchedId !== docId;

  useEffect(() => {
    if (!docId) return undefined;
    let cancelled = false;
    let objectUrl = '';

    documentService
      .getBlob(docId)
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setError(t('documents.previewError'));
      })
      .finally(() => {
        if (!cancelled) setFetchedId(docId);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [docId, t]);

  if (!doc) return null;

  const isPdf = doc.kind === 'pdf';
  const typeLabel = t(`documents.${DOCUMENT_TYPE_LABEL_KEY[doc.documentType] || 'typeOther'}`);
  const providerLabel = doc.paymentProvider
    ? t(`documents.${PROVIDER_LABEL_KEY[doc.paymentProvider] || 'providerOther'}`)
    : '';
  const isPayment = PAYMENT_TYPES.includes(doc.documentType);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadStoredDocument(doc);
    } catch {
      setError(t('documents.previewError'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-2xl border border-[#EDEBE8] shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[#F5F5F3]">
          <div className="min-w-0">
            <h3 className="text-[15.5px] font-bold text-[#1A1A1A] truncate">{docTitle(doc)}</h3>
            <p className="text-[11.5px] text-[#78716C] truncate">
              {typeLabel}{providerLabel ? ` · ${providerLabel}` : ''} · {t(`documents.${isPdf ? 'fileTypePdf' : 'fileTypeImage'}`)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('documents.close')}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#F5F5F3] text-[#78716C] hover:bg-[#E7E5E4] flex-shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-6 py-5 overflow-y-auto space-y-4">
          <div className="rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] flex items-center justify-center min-h-[180px] overflow-hidden">
            {loading ? (
              <Loader2 size={22} className="animate-spin text-[#047857]" />
            ) : error && !url ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center px-4">
                <AlertCircle size={20} className="text-red-500" />
                <p className="text-[12.5px] text-[#78716C]">{error}</p>
              </div>
            ) : isPdf ? (
              <iframe src={url} title={doc.originalFilename} className="w-full h-[55vh] bg-white" />
            ) : (
              <img src={url} alt={doc.originalFilename} className="max-h-[55vh] w-auto object-contain" />
            )}
          </div>

          {isPayment && (
            <div
              className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl border text-[12px]"
              style={
                doc.verified
                  ? { background: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46' }
                  : { background: '#FEF9EE', borderColor: 'rgba(212,175,112,0.5)', color: '#92400E' }
              }
            >
              {doc.verified ? (
                <ShieldCheck size={14} className="mt-0.5 flex-shrink-0" />
              ) : (
                <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
              )}
              <span>{t(`documents.${doc.verified ? 'verifiedBadge' : 'notVerifiedBadge'}`)}</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Meta label={t('documents.documentType')} value={typeLabel} />
            <Meta label={t('documents.uploadedOn')} value={formatDocDate(doc.uploadedAt)} />
            <Meta label={t('documents.fileSize')} value={formatBytes(doc.sizeBytes)} />
            {isPayment && <Meta label={t('documents.extractedAmount')} value={doc.extracted?.amount != null ? formatINR(doc.extracted.amount) : ''} />}
            {isPayment && <Meta label={t('documents.extractedDate')} value={doc.extracted?.transactionDate ? formatDocDate(doc.extracted.transactionDate) : ''} />}
            {isPayment && <Meta label={t('documents.extractedReference')} value={doc.extracted?.referenceId} />}
            {isPayment && <Meta label={t('documents.extractedSender')} value={doc.extracted?.senderName} />}
            {isPayment && <Meta label={t('documents.extractedStatus')} value={t(`documents.${STATUS_LABEL_KEY[doc.extracted?.status] || 'statusUnknown'}`)} />}
            <Meta label={t('documents.description')} value={doc.description} />
            <Meta label={t('documents.originalFilename')} value={doc.originalFilename} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 border-t border-[#F5F5F3] bg-[#FAFAF9]">
          <button
            type="button"
            onClick={() => onDelete?.(doc)}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-red-600 hover:underline"
          >
            <Trash2 size={14} /> {t('documents.deleteAction')}
          </button>
          <div className="flex items-center gap-2">
            {onReview && (
              <button
                type="button"
                onClick={() => onReview(doc)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-[#047857] text-white hover:bg-[#065F46]"
              >
                <ScanLine size={13} /> {t('ocr.runScan')}
              </button>
            )}
            <button
              type="button"
              onClick={() => url && window.open(url, '_blank', 'noopener,noreferrer')}
              disabled={!url}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border border-[#E7E5E4] bg-white text-[#57534E] hover:bg-[#F5F5F3] disabled:opacity-50"
            >
              <ExternalLink size={13} /> {t('documents.openInNewTab')}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] disabled:opacity-50"
            >
              {downloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
              {t('documents.download')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-[12.5px] font-semibold bg-[#1A1A1A] text-white"
            >
              {t('documents.close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
