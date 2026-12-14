import { Camera, Loader2, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import documentService from '../../services/documentService';
import { downloadStoredDocument } from '../../utils/documents';
import Toast from '../ui/Toast';
import DocumentGallery from './DocumentGallery';
import DocumentPreviewModal from './DocumentPreviewModal';
import DocumentUploadModal from './DocumentUploadModal';
import OcrReviewModal from './OcrReviewModal';
import useDocuments from './useDocuments';

/**
 * Reusable documents panel — gallery + upload/camera + preview + delete.
 * Used inline on the customer profile and inside the document modal that
 * opens from bill / transaction / payment / reminder surfaces.
 */
export default function DocumentsPanel({
  context = {},
  title,
  description,
  uploadDefaultType,
  onChanged,
}) {
  const { t } = useTranslation();

  const [typeFilter, setTypeFilter] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadType, setUploadType] = useState(uploadDefaultType || 'bill_photo');
  const [autoCamera, setAutoCamera] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [ocrDoc, setOcrDoc] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);

  const {
    documents, total, hasMore, loading, loadingMore, error,
    refresh, loadMore, dropLocal, addLocal,
  } = useDocuments(context, true, typeFilter);

  const openUpload = (defaultType, withCamera = false) => {
    setUploadType(defaultType || uploadDefaultType || 'bill_photo');
    setAutoCamera(withCamera);
    setUploadOpen(true);
  };

  const handleUploaded = (doc) => {
    addLocal(doc);
    setUploadOpen(false);
    setToast({ message: t('documents.toastUploaded'), type: 'success' });
    onChanged?.();
  };

  const handleDownload = async (doc) => {
    try {
      await downloadStoredDocument(doc);
    } catch {
      setToast({ message: t('documents.previewError'), type: 'error' });
    }
  };

  const requestDelete = (doc) => {
    setPreviewDoc(null);
    setDeleteTarget(doc);
  };

  const openReview = (doc) => {
    setPreviewDoc(null);
    setOcrDoc(doc);
  };

  const handleOcrConfirmed = () => {
    setToast({ message: t('documents.toastUploaded'), type: 'success' });
    refresh();
    onChanged?.();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id || deleteTarget._id;
    setDeleting(true);
    try {
      await documentService.remove(id);
      dropLocal(id);
      setDeleteTarget(null);
      setToast({ message: t('documents.toastDeleted'), type: 'success' });
      onChanged?.();
    } catch (err) {
      setToast({ message: err.response?.data?.message || t('documents.errorDelete'), type: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold text-[#1A1A1A]">
            {title || t('documents.sectionTitle')}
          </h3>
          <p className="text-[12px] text-[#78716C] mt-0.5">
            {description || t('documents.sectionSubtitle')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-full text-[11.5px] font-semibold bg-[#F5F5F3] text-[#57534E]">
            {t('documents.documentCount', { count: total })}
          </span>
          <button
            type="button"
            onClick={() => openUpload('bill_photo')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-[#047857] text-white hover:bg-[#065F46]"
          >
            <Upload size={14} /> {t('documents.uploadDocument')}
          </button>
          <button
            type="button"
            onClick={() => openUpload('bill_photo', true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]"
          >
            <Camera size={14} /> {t('documents.cameraCapture')}
          </button>
        </div>
      </div>

      <DocumentGallery
        documents={documents}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        error={error}
        typeFilter={typeFilter}
        onTypeFilterChange={setTypeFilter}
        onPreview={setPreviewDoc}
        onDownload={handleDownload}
        onDelete={requestDelete}
        onLoadMore={loadMore}
        onRetry={refresh}
        onUpload={() => openUpload('bill_photo')}
        onCamera={() => openUpload('bill_photo', true)}
      />

      {uploadOpen && (
        <DocumentUploadModal
          context={context}
          defaultType={uploadType}
          autoOpenCamera={autoCamera}
          onClose={() => setUploadOpen(false)}
          onUploaded={handleUploaded}
        />
      )}

      {previewDoc && (
        <DocumentPreviewModal
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onDelete={requestDelete}
          onReview={openReview}
        />
      )}

      {ocrDoc && (
        <OcrReviewModal
          doc={ocrDoc}
          onClose={() => setOcrDoc(null)}
          onConfirmed={handleOcrConfirmed}
        />
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => { if (!deleting) setDeleteTarget(null); }}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-sm p-7 border border-[#EDEBE8] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="w-13 h-13 rounded-2xl flex items-center justify-center mx-auto mb-4 bg-red-50">
              <Trash2 size={22} className="text-red-600" />
            </div>
            <h3 className="text-[17px] font-bold text-center mb-2 text-[#1A1A1A]">
              {t('documents.confirmDeleteTitle')}
            </h3>
            <p className="text-[13px] text-center leading-relaxed mb-6 text-[#78716C]">
              {t('documents.confirmDeleteBody', {
                name: deleteTarget.description || deleteTarget.originalFilename,
              })}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="flex-1 py-3 text-[13.5px] font-semibold rounded-xl border border-[#E7E5E4] text-[#57534E] bg-white hover:bg-[#F5F5F3] transition disabled:opacity-50"
              >
                {t('documents.cancel')}
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="flex-1 flex items-center justify-center gap-2 py-3 text-white text-[13.5px] font-semibold rounded-xl bg-red-600 hover:bg-red-700 transition disabled:opacity-60"
              >
                {deleting && <Loader2 size={14} className="animate-spin" />}
                {t('documents.deleteAction')}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}
