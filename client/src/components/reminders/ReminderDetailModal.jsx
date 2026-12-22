import {
  AlertCircle,
  ArrowDownLeft,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import reminderService from '../../services/reminderService';
import transactionService from '../../services/transactionService';
import { useAuth } from '../../context/auth-context';
import DocumentsPanel from '../documents/DocumentsPanel';
import UpiPaymentCard from '../payments/UpiPaymentCard';
import ReceivePaymentModal from '../transactions/ReceivePaymentModal';
import {
  REMINDER_CHANNEL_MAP,
  REMINDER_STATUS_META,
  REMINDER_TYPE_MAP,
  buildSafeWhatsAppUrl,
  formatISTDate,
  formatISTDateTime,
} from '../../utils/reminders';
import { formatINR } from '../../utils/transactions';

export default function ReminderDetailModal({
  reminder,
  onClose,
  onEdit,
  onUpdated,
  onDelete,
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [messageText, setMessageText] = useState(reminder?.message || '');
  const [busyAction, setBusyAction] = useState('');
  const [infoNotice, setInfoNotice] = useState('');
  const [txState, setTxState] = useState({ id: '', tx: null });
  const [sendLanguage, setSendLanguage] = useState('en');
  const [aiState, setAiState] = useState({ loading: false, error: '', permission: null });
  const [sendState, setSendState] = useState({ loading: false, notice: '', ok: null });

  const [showPayModal, setShowPayModal] = useState(false);
  const [payModalPayload, setPayModalPayload] = useState(null);

  const handleMarkReceived = () => {
    setPayModalPayload({ customer: cust, amount: reminder.remainingBalance });
    setShowPayModal(true);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !busyAction) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busyAction, onClose]);

  const linkedTxId =
    typeof reminder?.transaction === 'object' ? reminder?.transaction?._id : reminder?.transaction;
  const linkedTx = txState.id === linkedTxId ? txState.tx : null;

  useEffect(() => {
    if (!linkedTxId) return undefined;
    let cancelled = false;
    transactionService
      .getById(linkedTxId)
      .then((res) => {
        if (!cancelled) setTxState({ id: linkedTxId, tx: res.data?.transaction || null });
      })
      .catch(() => {
        if (!cancelled) setTxState({ id: linkedTxId, tx: null });
      });
    return () => {
      cancelled = true;
    };
  }, [linkedTxId]);

  if (!reminder) return null;

  const cust = typeof reminder.customer === 'object' ? reminder.customer : {};
  const custId = typeof reminder.customer === 'object' ? reminder.customer?._id : reminder.customer;
  const statusMeta = REMINDER_STATUS_META[reminder.status] || REMINDER_STATUS_META.scheduled;
  const isActive = ['pending', 'scheduled', 'sent'].includes(reminder.status);
  const waUrl = reminder.contactAvailability?.hasPhone
    ? buildSafeWhatsAppUrl(reminder.contactAvailability.phone, messageText)
    : null;

  const statusLabel = {
    scheduled: t('reminders.statusScheduled'),
    pending: t('reminders.statusPending'),
    sent: t('reminders.statusSent'),
    completed: t('reminders.statusCompleted'),
    cancelled: t('reminders.statusCancelled'),
    failed: t('reminders.statusFailed'),
  };
  const typeLabel = {
    payment_reminder: t('reminders.typePaymentReminder'),
    overdue_reminder: t('reminders.typeOverdueReminder'),
    follow_up: t('reminders.typeFollowUp'),
  };
  const channelLabel = {
    in_app: t('reminders.channelInAppFull'),
    whatsapp: t('reminders.channelWhatsApp'),
    sms: t('reminders.channelSmsFull'),
    email: t('reminders.channelEmailFull'),
  };

  const handleComplete = async () => {
    setBusyAction('complete');
    try {
      const res = await reminderService.complete(reminder._id);
      onUpdated(res.data.reminder, t('reminders.toastCompleted'));
    } catch (err) {
      setInfoNotice(err.response?.data?.message || t('reminders.errorComplete'));
    } finally {
      setBusyAction('');
    }
  };

  const handleCancel = async () => {
    setBusyAction('cancel');
    try {
      const res = await reminderService.cancel(reminder._id);
      onUpdated(res.data.reminder, t('reminders.toastCancelled'));
    } catch (err) {
      setInfoNotice(err.response?.data?.message || t('reminders.errorCancel'));
    } finally {
      setBusyAction('');
    }
  };

  const handlePrepareSend = async (channel) => {
    setBusyAction('send');
    setInfoNotice('');
    try {
      const res = await reminderService.prepareSend(reminder._id, {
        channel,
        message: messageText,
      });
      const delivery = res.data.delivery;
      if (channel === 'whatsapp' && delivery.whatsappUrl) {
        window.open(delivery.whatsappUrl, '_blank', 'noopener,noreferrer');
        onUpdated(
          { ...reminder, deliveryStatus: res.data.deliveryStatus, message: messageText },
          t('reminders.toastWhatsAppOpened')
        );
      } else {
        setInfoNotice(delivery.reason || t('reminders.templatePrepared'));
      }
    } catch (err) {
      setInfoNotice(err.response?.data?.message || t('reminders.errorPrepare'));
    } finally {
      setBusyAction('');
    }
  };

  const handleGenerateDraft = async () => {
    setAiState({ loading: true, error: '', permission: null });
    setSendState({ loading: false, notice: '', ok: null });
    try {
      const res = await reminderService.generateMessage({
        reminderId: reminder._id,
        language: sendLanguage,
      });
      setMessageText(res.data.draft?.message || '');
      setAiState({ loading: false, error: '', permission: res.data.permission || null });
    } catch (err) {
      setAiState({
        loading: false,
        error: err.response?.data?.message || t('reminders.aiGenerateError'),
        permission: null,
      });
    }
  };

  const handleSendNow = async () => {
    setSendState({ loading: true, notice: '', ok: null });
    try {
      const res = await reminderService.send(reminder._id, {
        channel: reminder.channel,
        message: messageText,
        language: sendLanguage,
      });
      setSendState({ loading: false, notice: res.data.message || t('reminders.sendSuccess'), ok: true });
      onUpdated(res.data.reminder, t('reminders.sendSuccess'));
    } catch (err) {
      setSendState({
        loading: false,
        notice: err.response?.data?.message || t('reminders.sendFailed'),
        ok: false,
      });
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reminder-detail-title"
        onClick={() => {
          if (!busyAction) onClose();
        }}
      >
        <div
          className="bg-white rounded-2xl w-full max-w-lg overflow-hidden border border-[#EDEBE8] shadow-2xl max-h-[92vh] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#F5F5F3]">
            <div>
              <div className="flex items-center gap-2">
                <h3 id="reminder-detail-title" className="text-[17px] font-bold text-[#1A1A1A]">
                  {cust.name || t('reminders.detailTitleFallback')}
                </h3>
                <span
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                  style={{
                    background: statusMeta.bg,
                    color: statusMeta.color,
                    borderColor: statusMeta.border,
                  }}
                >
                  {statusLabel[reminder.status] || statusMeta.label}
                </span>
              </div>
              <p className="text-[12px] text-[#78716C] mt-0.5">
                {typeLabel[reminder.reminderType] || REMINDER_TYPE_MAP[reminder.reminderType]} · {channelLabel[reminder.channel] || REMINDER_CHANNEL_MAP[reminder.channel]}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('reminders.closeDetailsAria')}
              className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#F5F5F3] text-[#78716C] hover:bg-[#E7E5E4]"
            >
              <X size={16} />
            </button>
          </div>

          {/* Body */}
          <div className="px-6 py-5 space-y-4 overflow-y-auto">
            {reminder.isOverdue && (
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-[12.5px] font-semibold text-red-700">
                <AlertCircle size={15} />
                <span>
                  {reminder.overdueDays === 1
                    ? t('reminders.overdueByOne', { count: reminder.overdueDays })
                    : t('reminders.overdueByMany', { count: reminder.overdueDays })}
                </span>
              </div>
            )}

            {infoNotice && (
              <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[12.5px] text-amber-800">
                {infoNotice}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#FAFAF9] border border-[#EDEBE8] p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                  {t('reminders.reminderAmount')}
                </p>
                <p className="text-[18px] font-bold text-[#1A1A1A] mt-0.5">{formatINR(reminder.amount)}</p>
              </div>
              <div className="rounded-xl bg-[#FAFAF9] border border-[#EDEBE8] p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                  {t('reminders.remainingBalance')}
                </p>
                <p className="text-[18px] font-bold text-[#C2410C] mt-0.5">
                  {formatINR(reminder.remainingBalance)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-[12.5px] text-[#57534E]">
              <div className="flex items-center gap-2">
                <Calendar size={14} className="text-[#047857]" />
                <span>{t('reminders.dueLabel')} <strong>{formatISTDate(reminder.dueDate)}</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <Clock size={14} className="text-[#312E81]" />
                <span>{t('reminders.scheduledLabel')} <strong>{formatISTDateTime(reminder.scheduledAt)}</strong></span>
              </div>
            </div>

            {/* Contact availability */}
            <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-[#57534E] pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Phone size={13} className={reminder.contactAvailability?.hasPhone ? 'text-[#047857]' : 'text-[#A8A29E]'} />
                {reminder.contactAvailability?.hasPhone
                  ? `+91 ${reminder.contactAvailability.phone}`
                  : t('reminders.phoneNumberNotAvailableTitle')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail size={13} className={reminder.contactAvailability?.hasEmail ? 'text-[#047857]' : 'text-[#A8A29E]'} />
                {reminder.contactAvailability?.hasEmail
                  ? reminder.contactAvailability.email
                  : t('reminders.emailNotAvailable')}
              </span>
            </div>

            {/* Linked transaction */}
            {linkedTxId && (
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[12.5px] text-[#065F46]">
                <Link2 size={14} className="flex-shrink-0" />
                <span className="font-semibold">{t('reminders.linkedTransactionLabel')}:</span>
                <span className="truncate">
                  {linkedTx
                    ? `${formatISTDate(linkedTx.transactionDate)} · ${formatINR(linkedTx.amount)} · ${linkedTx.type}`
                    : '…'}
                </span>
              </div>
            )}

            {/* Editable message preview before sending */}
            <div>
              <label htmlFor="detail-msg" className="block text-[12px] font-semibold text-[#57534E] mb-1.5">
                {t('reminders.messagePreviewLabel')}
              </label>
              <textarea
                id="detail-msg"
                rows={3}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                className="w-full px-3.5 py-2.5 text-[13px] rounded-xl border border-[#E7E5E4] bg-white text-[#1A1A1A] outline-none focus:border-[#047857] resize-none"
              />
              <p className="text-[11px] text-[#78716C] mt-1">
                {t('reminders.deliveryStatusLabel')} <strong className="capitalize">{reminder.deliveryStatus?.replace('_', ' ')}</strong>
              </p>
            </div>

            {/* AI reminder assistant + real (consent-gated) send */}
            <div className="rounded-xl border border-[#EDEBE8] bg-[#FAFAF9] p-3 space-y-2.5">
              <div className="flex flex-wrap items-end gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-[#78716C]">
                    {t('reminders.languageLabel')}
                  </span>
                  <select
                    value={sendLanguage}
                    onChange={(e) => setSendLanguage(e.target.value)}
                    className="px-2.5 py-1.5 text-[12.5px] rounded-lg border border-[#E7E5E4] bg-white text-[#1A1A1A] outline-none focus:border-[#047857]"
                  >
                    <option value="en">English</option>
                    <option value="hi">हिंदी</option>
                    <option value="hinglish">Hinglish</option>
                    <option value="mr">मराठी</option>
                    <option value="gu">ગુજરાતી</option>
                  </select>
                </label>
                <button
                  type="button"
                  disabled={Boolean(busyAction) || aiState.loading || sendState.loading}
                  onClick={handleGenerateDraft}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-white border border-[#C7D2FE] text-[#312E81] hover:bg-[#EEF2FF] disabled:opacity-50 transition"
                >
                  {aiState.loading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  {aiState.loading ? t('reminders.aiGenerating') : t('reminders.aiGenerate')}
                </button>
                {isActive && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction) || aiState.loading || sendState.loading}
                    onClick={handleSendNow}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold text-white bg-[#047857] hover:bg-[#065F46] disabled:opacity-50 transition"
                  >
                    {sendState.loading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                    {sendState.loading ? t('reminders.sending') : t('reminders.sendNow')}
                  </button>
                )}
              </div>

              {aiState.error && <p className="text-[11.5px] text-red-600">{aiState.error}</p>}
              {aiState.permission && (
                <p className="text-[11.5px] text-[#57534E]">
                  {t('reminders.permissionLabel')}{' '}
                  <strong className={aiState.permission.allowed ? 'text-[#047857]' : 'text-red-600'}>
                    {aiState.permission.allowed
                      ? t('reminders.permissionAllowed')
                      : t('reminders.permissionBlocked')}
                  </strong>
                  {!aiState.permission.allowed && aiState.permission.reason
                    ? ` — ${aiState.permission.reason}`
                    : ''}
                </p>
              )}
              {sendState.notice && (
                <p className={`text-[11.5px] ${sendState.ok ? 'text-[#047857]' : 'text-red-600'}`}>
                  {sendState.notice}
                </p>
              )}
            </div>

            {/* Channel / Action buttons */}
            <div className="flex flex-wrap gap-2 pt-1">
              {waUrl ? (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handlePrepareSend('whatsapp')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] hover:bg-[#D1FAE5] transition"
                >
                  <MessageCircle size={14} />
                  {t('reminders.reviewOpenWhatsApp')}
                  <ExternalLink size={12} />
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  title={t('reminders.phoneNumberNotAvailableTitle')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-[#F5F5F4] text-[#A8A29E] cursor-not-allowed"
                >
                  <MessageCircle size={14} />
                  {t('reminders.whatsappUnavailable')}
                </button>
              )}

              {isActive && (
                <>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={handleMarkReceived}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] hover:bg-[#FEE8D4] transition"
                  >
                    <ArrowDownLeft size={14} />
                    {t('reminders.markReceived')}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={handleComplete}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold text-white bg-[#047857] hover:bg-[#065F46] transition"
                  >
                    {busyAction === 'complete' ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={14} />
                    )}
                    {t('reminders.markCompleted')}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={handleCancel}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border border-[#E7E5E4] text-[#57534E] hover:bg-[#F5F5F3] transition"
                  >
                    <Ban size={14} />
                    {t('common.cancel')}
                  </button>
                </>
              )}
            </div>

            {/* Payment proof & bills attached to this reminder */}
            <div className="pt-3 border-t border-[#F5F5F3]">
              <DocumentsPanel
                context={{ reminder: reminder._id, customer: custId, transaction: linkedTxId || undefined }}
                title={t('documents.reminderDocuments')}
                uploadDefaultType="payment_screenshot"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-6 py-3.5 border-t border-[#F5F5F3] bg-[#FAFAF9]">
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => onDelete(reminder)}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-red-600 hover:underline"
            >
              <Trash2 size={14} /> {t('common.delete')}
            </button>
            <div className="flex items-center gap-2">
              {isActive && (
                <button
                  type="button"
                  onClick={() => onEdit(reminder)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12.5px] font-semibold bg-white border border-[#E7E5E4] text-[#1A1A1A] hover:bg-[#F5F5F3]"
                >
                  <Pencil size={13} /> {t('common.edit')}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#1A1A1A] text-white"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {showPayModal && (
        <ReceivePaymentModal
          customer={payModalPayload.customer}
          outstandingBalance={payModalPayload.amount}
          onClose={() => setShowPayModal(false)}
          onSaved={(_tx, msg) => {
            setShowPayModal(false);
            setPayModalPayload(null);
            onClose();
            onUpdated(null, msg || t('reminders.toastCompleted'));
          }}
        />
      )}
    </>
  );
}
