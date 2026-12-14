import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from '../../i18n/language-context';
import DocumentsPanel from './DocumentsPanel';

/**
 * Modal wrapper around DocumentsPanel. Opened from transaction / payment rows
 * so every record gets its own Documents section without leaving the page.
 * Nested document modals (upload / preview / delete) mount above this one.
 */
export default function DocumentSectionModal({
  context = {},
  title,
  description,
  uploadDefaultType,
  onClose,
  onChanged,
}) {
  const { t } = useTranslation();

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-2xl border border-[#EDEBE8] shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-end px-4 pt-3">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('documents.close')}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#F5F5F3] text-[#78716C] hover:bg-[#E7E5E4]"
          >
            <X size={16} />
          </button>
        </div>
        <div className="px-6 pb-6 overflow-y-auto">
          <DocumentsPanel
            context={context}
            title={title}
            description={description}
            uploadDefaultType={uploadDefaultType}
            onChanged={onChanged}
          />
        </div>
      </div>
    </div>
  );
}
