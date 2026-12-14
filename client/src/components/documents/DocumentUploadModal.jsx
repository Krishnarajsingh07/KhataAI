import { AlertCircle, Camera, FileText, Loader2, RefreshCw, ShieldCheck, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import documentService from '../../services/documentService';
import {
  DOCUMENT_TYPES,
  DOCUMENT_TYPE_LABEL_KEY,
  EXTRACTION_STATUSES,
  MAX_UPLOAD_MB,
  PAYMENT_PROVIDERS,
  PAYMENT_TYPES,
  PROVIDER_LABEL_KEY,
  STATUS_LABEL_KEY,
  estimateDataUrlBytes,
  formatBytes,
  readAsDataUrl,
  validateFile,
} from '../../utils/documents';

const inputClass =
  'w-full px-3.5 py-2.5 text-[13px] rounded-xl border border-[#E7E5E4] bg-white text-[#1A1A1A] outline-none focus:border-[#047857]';
const labelClass = 'block text-[12px] font-semibold text-[#57534E] mb-1.5';

const requestCameraStream = () =>
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });

/**
 * Upload modal — file picker, mobile/desktop camera capture, image preview,
 * upload progress. Payment screenshots get an extra review form; uploading a
 * screenshot never marks anything paid.
 */
export default function DocumentUploadModal({
  context = {},
  defaultType,
  autoOpenCamera = false,
  onClose,
  onUploaded,
}) {
  const { t } = useTranslation();
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [file, setFile] = useState(null);
  const [documentType, setDocumentType] = useState(defaultType || 'bill_photo');
  const [paymentProvider, setPaymentProvider] = useState('');
  const [description, setDescription] = useState('');
  const [extractedAmount, setExtractedAmount] = useState('');
  const [extractedDate, setExtractedDate] = useState('');
  const [extractedReference, setExtractedReference] = useState('');
  const [extractedSender, setExtractedSender] = useState('');
  const [extractedStatus, setExtractedStatus] = useState('unknown');
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const isPayment = PAYMENT_TYPES.includes(documentType);

  // Release the camera when the modal unmounts.
  useEffect(() => () => {
    streamRef.current?.getTracks?.().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  // Attach the stream once the <video> element is mounted.
  useEffect(() => {
    if (!cameraOn) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    video.srcObject = stream;
    video.play().catch(() => {});
  }, [cameraOn]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks?.().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOn(false);
  }, []);

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(t('documents.cameraUnsupported'));
      return;
    }
    try {
      streamRef.current = await requestCameraStream();
      setCameraOn(true);
    } catch (err) {
      setCameraError(
        err?.name === 'NotAllowedError' ? t('documents.cameraDenied') : t('documents.cameraError')
      );
    }
  };

  // Opening straight from the "Camera Capture" button starts the stream.
  useEffect(() => {
    if (!autoOpenCamera) return undefined;
    let cancelled = false;
    const openPromise = navigator.mediaDevices?.getUserMedia
      ? requestCameraStream()
      : Promise.reject(new Error('camera-unsupported'));
    openPromise
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        setCameraOn(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setCameraError(
          err?.message === 'camera-unsupported'
            ? t('documents.cameraUnsupported')
            : err?.name === 'NotAllowedError'
              ? t('documents.cameraDenied')
              : t('documents.cameraError')
        );
      });
    return () => { cancelled = true; };
  }, [autoOpenCamera, t]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setFile({
      name: `camera-${Date.now()}.jpg`,
      mimeType: 'image/jpeg',
      dataUrl,
      sizeBytes: estimateDataUrlBytes(dataUrl),
    });
    setDocumentType((current) => (current === 'bill_pdf' ? 'bill_photo' : current));
    setError('');
    stopCamera();
  };

  const handleFilePicked = async (event) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;

    setError('');
    const check = validateFile(picked);
    if (!check.ok) {
      setError(t(`documents.${check.errorKey}`, check.size ? { size: check.size } : undefined));
      return;
    }

    try {
      const dataUrl = await readAsDataUrl(picked);
      setFile({
        name: picked.name,
        mimeType: check.mimeType,
        dataUrl,
        sizeBytes: picked.size,
      });
      setDocumentType((current) => {
        if (check.mimeType === 'application/pdf') return current === 'bill_photo' ? 'bill_pdf' : current;
        return current === 'bill_pdf' ? 'bill_photo' : current;
      });
    } catch {
      setError(t('documents.readError'));
    }
  };

  const handleSubmit = async () => {
    if (!file) {
      setError(t('documents.validateNoFile'));
      return;
    }
    setUploading(true);
    setProgress(0);
    setError('');

    try {
      const payload = {
        data: file.dataUrl,
        originalFilename: file.name,
        mimeType: file.mimeType,
        documentType,
        paymentProvider: isPayment ? paymentProvider : '',
        description: description.trim(),
      };
      for (const key of ['customer', 'transaction', 'bill', 'reminder']) {
        const value = context[key];
        const id = typeof value === 'object' ? value?._id : value;
        if (id) payload[key] = id;
      }
      if (isPayment) {
        payload.extracted = {
          amount: extractedAmount === '' ? null : Number(extractedAmount),
          transactionDate: extractedDate || null,
          referenceId: extractedReference.trim(),
          senderName: extractedSender.trim(),
          status: extractedStatus,
        };
      }

      const res = await documentService.upload(payload, setProgress);
      onUploaded?.(res.data.document);
    } catch (err) {
      setError(err.response?.data?.message || t('documents.errorUpload'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={() => { if (!uploading) onClose(); }}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-lg border border-[#EDEBE8] shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#F5F5F3]">
          <h3 className="text-[17px] font-bold text-[#1A1A1A]">{t('documents.uploadDocument')}</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            aria-label={t('documents.close')}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#F5F5F3] text-[#78716C] hover:bg-[#E7E5E4] disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4 overflow-y-auto">
          {/* Document type */}
          <div>
            <label className={labelClass} htmlFor="doc-type">{t('documents.documentType')}</label>
            <select
              id="doc-type"
              value={documentType}
              onChange={(event) => setDocumentType(event.target.value)}
              className={inputClass}
            >
              {DOCUMENT_TYPES.map((type) => (
                <option key={type} value={type}>{t(`documents.${DOCUMENT_TYPE_LABEL_KEY[type]}`)}</option>
              ))}
            </select>
          </div>

          {isPayment && (
            <div>
              <label className={labelClass} htmlFor="doc-provider">{t('documents.paymentApp')}</label>
              <select
                id="doc-provider"
                value={paymentProvider}
                onChange={(event) => setPaymentProvider(event.target.value)}
                className={inputClass}
              >
                <option value="">—</option>
                {PAYMENT_PROVIDERS.map((provider) => (
                  <option key={provider} value={provider}>{t(`documents.${PROVIDER_LABEL_KEY[provider]}`)}</option>
                ))}
              </select>
            </div>
          )}

          {/* Source: picker + camera */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="hidden"
              onChange={handleFilePicked}
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-[12.5px] font-semibold border border-[#E7E5E4] bg-white text-[#1A1A1A] hover:bg-[#F5F5F3] disabled:opacity-50"
              >
                <Upload size={14} /> {t('documents.chooseFile')}
              </button>
              <button
                type="button"
                onClick={cameraOn ? stopCamera : startCamera}
                disabled={uploading}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-[12.5px] font-semibold border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] disabled:opacity-50"
              >
                <Camera size={14} /> {cameraOn ? t('documents.stopCamera') : t('documents.cameraCapture')}
              </button>
            </div>
            <p className="text-[11px] text-[#A8A29E] mt-1.5">
              JPG · PNG · WEBP · PDF · ≤ {MAX_UPLOAD_MB} MB
            </p>
          </div>

          {cameraError && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[12.5px] text-amber-800">
              <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
              <span>{cameraError}</span>
            </div>
          )}

          {cameraOn && (
            <div className="rounded-xl overflow-hidden border border-[#E7E5E4] bg-black">
              <video ref={videoRef} playsInline muted className="w-full max-h-64 object-contain" />
              <div className="flex items-center justify-between gap-2 p-2 bg-[#FAFAF9]">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-1.5 rounded-lg text-[12px] font-semibold border border-[#E7E5E4] bg-white text-[#57534E]"
                >
                  {t('documents.stopCamera')}
                </button>
                <button
                  type="button"
                  onClick={handleCapture}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-semibold bg-[#047857] text-white hover:bg-[#065F46]"
                >
                  <Camera size={13} /> {t('documents.capture')}
                </button>
              </div>
            </div>
          )}

          {file && (
            <div className="rounded-xl border border-[#E7E5E4] overflow-hidden">
              <div className="flex items-center gap-3 px-3.5 py-2.5 bg-[#FAFAF9] border-b border-[#F5F5F3]">
                <FileText size={15} className="text-[#047857] flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-[#1A1A1A] truncate">{file.name}</p>
                  <p className="text-[11px] text-[#78716C]">{formatBytes(file.sizeBytes)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  disabled={uploading}
                  className="text-[11.5px] font-semibold text-red-600 hover:underline disabled:opacity-50"
                >
                  {t('documents.deleteAction')}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="text-[11.5px] font-semibold text-[#047857] hover:underline disabled:opacity-50"
                >
                  <RefreshCw size={12} className="inline" /> {t('documents.retake')}
                </button>
              </div>
              {file.mimeType === 'application/pdf' ? (
                <div className="px-3.5 py-3 text-[12px] text-[#78716C]">{t('documents.fileTypePdf')}</div>
              ) : (
                <img src={file.dataUrl} alt={file.name} className="w-full max-h-64 object-contain bg-white" />
              )}
            </div>
          )}

          {/* Payment review form (no OCR — the user enters what the screenshot shows) */}
          {isPayment && (
            <div className="rounded-xl border border-[#EDEBE8] bg-[#FAFAF9] p-4 space-y-3">
              <div>
                <p className="text-[12.5px] font-bold text-[#1A1A1A]">{t('documents.paymentDetailsTitle')}</p>
                <p className="text-[11.5px] text-[#78716C] mt-0.5">{t('documents.paymentDetailsHint')}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass} htmlFor="doc-amount">{t('documents.extractedAmount')}</label>
                  <input
                    id="doc-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={extractedAmount}
                    onChange={(event) => setExtractedAmount(event.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="doc-date">{t('documents.extractedDate')}</label>
                  <input
                    id="doc-date"
                    type="date"
                    value={extractedDate}
                    onChange={(event) => setExtractedDate(event.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass} htmlFor="doc-ref">{t('documents.extractedReference')}</label>
                <input
                  id="doc-ref"
                  type="text"
                  value={extractedReference}
                  onChange={(event) => setExtractedReference(event.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass} htmlFor="doc-sender">{t('documents.extractedSender')}</label>
                  <input
                    id="doc-sender"
                    type="text"
                    value={extractedSender}
                    onChange={(event) => setExtractedSender(event.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="doc-status">{t('documents.extractedStatus')}</label>
                  <select
                    id="doc-status"
                    value={extractedStatus}
                    onChange={(event) => setExtractedStatus(event.target.value)}
                    className={inputClass}
                  >
                    {EXTRACTION_STATUSES.map((status) => (
                      <option key={status} value={status}>{t(`documents.${STATUS_LABEL_KEY[status]}`)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-white border border-[#A7F3D0] text-[11.5px] text-[#065F46]">
                <ShieldCheck size={14} className="mt-0.5 flex-shrink-0" />
                <span>{t('documents.safetyNote')}</span>
              </div>
            </div>
          )}

          {/* Description */}
          <div>
            <label className={labelClass} htmlFor="doc-desc">{t('documents.description')}</label>
            <textarea
              id="doc-desc"
              rows={2}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('documents.descriptionPlaceholder')}
              className={`${inputClass} resize-none`}
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-[12.5px] text-red-700">
              <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {uploading && (
            <div>
              <p className="text-[11.5px] font-semibold text-[#57534E] mb-1">
                {t('documents.uploadProgress', { percent: progress })}
              </p>
              <div className="h-1.5 w-full rounded-full bg-[#F5F5F3] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#047857] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-[#F5F5F3] bg-[#FAFAF9]">
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="px-4 py-2 rounded-xl text-[12.5px] font-semibold border border-[#E7E5E4] bg-white text-[#57534E] hover:bg-[#F5F5F3] disabled:opacity-50"
          >
            {t('documents.cancel')}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={uploading || !file}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[12.5px] font-semibold bg-[#047857] text-white hover:bg-[#065F46] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            {uploading ? t('documents.uploading') : t('documents.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
