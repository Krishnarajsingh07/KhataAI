import {
  AlertCircle,
  Camera,
  Download,
  Eye,
  FileText,
  ImageIcon,
  Loader2,
  RotateCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useTranslation } from '../../i18n/language-context';
import {
  DOCUMENT_TYPES,
  DOCUMENT_TYPE_LABEL_KEY,
  PAYMENT_TYPES,
  PROVIDER_LABEL_KEY,
  docTitle,
  formatBytes,
  formatDocDate,
} from '../../utils/documents';
import { useDocumentObjectUrl } from './useDocuments';

/** Thumbnail — images are fetched as authenticated blobs; PDFs get an icon. */
function DocumentThumb({ doc }) {
  const isPdf = doc.kind === 'pdf';
  const { url, failed } = useDocumentObjectUrl(doc.id || doc._id, !isPdf);

  if (isPdf) {
    return (
      <div className="w-full h-28 flex items-center justify-center bg-[#FEF9EE]">
        <FileText size={26} className="text-[#B4832E]" />
      </div>
    );
  }
  if (failed) {
    return (
      <div className="w-full h-28 flex items-center justify-center bg-[#FAFAF9]">
        <ImageIcon size={24} className="text-[#C7C2BE]" />
      </div>
    );
  }
  if (!url) {
    return (
      <div className="w-full h-28 flex items-center justify-center bg-[#FAFAF9]">
        <Loader2 size={18} className="animate-spin text-[#C7C2BE]" />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={doc.originalFilename}
      className="w-full h-28 object-cover bg-white"
      loading="lazy"
    />
  );
}

function DocumentCard({ doc, onPreview, onDownload, onDelete }) {
  const { t } = useTranslation();
  const isPayment = PAYMENT_TYPES.includes(doc.documentType);
  const providerLabel = doc.paymentProvider
    ? t(`documents.${PROVIDER_LABEL_KEY[doc.paymentProvider] || 'providerOther'}`)
    : '';
  const typeLabel = t(`documents.${DOCUMENT_TYPE_LABEL_KEY[doc.documentType] || 'typeOther'}`);

  return (
    <div className="bg-white rounded-2xl border border-[#EDEBE8] overflow-hidden flex flex-col">
      <button
        type="button"
        onClick={() => onPreview(doc)}
        className="relative block w-full text-left"
        title={t('documents.preview')}
      >
        <DocumentThumb doc={doc} />
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-white/90 border border-[#E7E5E4] text-[#57534E]">
          {t(`documents.${doc.kind === 'pdf' ? 'fileTypePdf' : 'fileTypeImage'}`)}
        </span>
        {isPayment && doc.verified && (
          <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center">
            <ShieldCheck size={13} className="text-[#047857]" />
          </span>
        )}
      </button>

      <div className="px-3.5 py-3 flex-1 flex flex-col gap-1">
        <p className="text-[12.5px] font-semibold text-[#1A1A1A] truncate">{docTitle(doc) || typeLabel}</p>
        <p className="text-[11px] text-[#78716C] truncate">{doc.originalFilename}</p>
        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#F5F5F3] text-[#57534E]">
            {typeLabel}
          </span>
          {providerLabel && (
            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#ECFDF5] text-[#047857]">
              {providerLabel}
            </span>
          )}
        </div>
        <p className="text-[11px] text-[#A8A29E] mt-0.5">
          {formatDocDate(doc.uploadedAt)} · {formatBytes(doc.sizeBytes)}
        </p>
      </div>

      <div className="flex items-center justify-between px-2.5 py-2 border-t border-[#F5F5F3] bg-[#FAFAF9]">
        <button
          type="button"
          onClick={() => onPreview(doc)}
          title={t('documents.preview')}
          aria-label={t('documents.preview')}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#57534E] hover:bg-[#F0EFED]"
        >
          <Eye size={15} />
        </button>
        <button
          type="button"
          onClick={() => onDownload(doc)}
          title={t('documents.download')}
          aria-label={t('documents.download')}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#047857] hover:bg-[#ECFDF5]"
        >
          <Download size={15} />
        </button>
        <button
          type="button"
          onClick={() => onDelete(doc)}
          title={t('documents.deleteAction')}
          aria-label={t('documents.deleteAction')}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-red-600 hover:bg-red-50"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
}

/**
 * Document gallery with file-type indicators, type filter chips, empty states
 * and error handling.
 */
export default function DocumentGallery({
  documents = [],
  loading,
  loadingMore,
  hasMore,
  error,
  typeFilter,
  onTypeFilterChange,
  onPreview,
  onDownload,
  onDelete,
  onLoadMore,
  onRetry,
  onUpload,
  onCamera,
}) {
  const { t } = useTranslation();

  const filterChips = [{ value: '', label: t('documents.filterAll') }].concat(
    DOCUMENT_TYPES.map((type) => ({ value: type, label: t(`documents.${DOCUMENT_TYPE_LABEL_KEY[type]}`) }))
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {filterChips.map((chip) => (
          <button
            key={chip.value || 'all'}
            type="button"
            onClick={() => onTypeFilterChange(chip.value)}
            className={`px-3 py-1 rounded-full text-[11.5px] font-semibold border transition ${
              typeFilter === chip.value
                ? 'bg-[#047857] text-white border-[#047857]'
                : 'bg-white text-[#57534E] border-[#E7E5E4] hover:bg-[#F5F5F3]'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[0, 1, 2].map((key) => (
            <div key={key} className="rounded-2xl border border-[#EDEBE8] overflow-hidden animate-pulse">
              <div className="h-28 bg-[#F5F5F3]" />
              <div className="p-3.5 space-y-2">
                <div className="h-3 w-3/4 bg-[#F5F5F3] rounded" />
                <div className="h-2.5 w-1/2 bg-[#F5F5F3] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-12 text-center rounded-2xl border border-[#EDEBE8] bg-[#FAFAF9]">
          <AlertCircle size={22} className="text-red-500 mb-2" />
          <p className="text-[13px] font-semibold text-[#57534E]">{t('documents.errorTitle')}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border border-[#E7E5E4] bg-white text-[#57534E] hover:bg-[#F5F5F3]"
          >
            <RotateCw size={13} /> {t('documents.retry')}
          </button>
        </div>
      ) : documents.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 px-4 text-center rounded-2xl border border-dashed border-[#E7E5E4] bg-[#FAFAF9]">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3 bg-[#ECFDF5]">
            <FileText size={22} className="text-[#047857]" />
          </div>
          <p className="text-[14px] font-semibold text-[#57534E] mb-1">{t('documents.emptyTitle')}</p>
          <p className="text-[12.5px] text-[#A8A29E] max-w-sm">{t('documents.emptyBody')}</p>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
            <button
              type="button"
              onClick={onUpload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-[#047857] text-white hover:bg-[#065F46]"
            >
              <Upload size={14} /> {t('documents.uploadDocument')}
            </button>
            <button
              type="button"
              onClick={onCamera}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]"
            >
              <Camera size={14} /> {t('documents.cameraCapture')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {documents.map((doc) => (
              <DocumentCard
                key={doc.id || doc._id}
                doc={doc}
                onPreview={onPreview}
                onDownload={onDownload}
                onDelete={onDelete}
              />
            ))}
          </div>
          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={onLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold border border-[#E7E5E4] bg-white text-[#57534E] hover:bg-[#F5F5F3] disabled:opacity-50"
              >
                {loadingMore && <Loader2 size={13} className="animate-spin" />}
                {t('documents.loadMore')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
