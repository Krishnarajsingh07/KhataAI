import {
  AlertCircle,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import reminderService from '../../services/reminderService';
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
  const [messageText, setMessageText] = useState(reminder?.message || '');
  const [busyAction, setBusyAction] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !busyAction) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busyAction, onClose]);

  if (!reminder) return null;

  const cust = typeof reminder.customer === 'object' ? reminder.customer : {};
  const statusMeta = REMINDER_STATUS_META[reminder.status] || REMINDER_STATUS_META.scheduled;
  const isActive = ['pending', 'scheduled', 'sent'].includes(reminder.status);
  const waUrl = reminder.contactAvailability?.hasPhone
    ? buildSafeWhatsAppUrl(reminder.contactAvailability.phone, messageText)
    : null;

  const handleComplete = async () => {
    setBusyAction('complete');
    try {
      const res = await reminderService.complete(reminder._id);
      onUpdated(res.data.reminder, 'Reminder marked as completed.');
    } catch (err) {
      setInfoNotice(err.response?.data?.message || 'Could not complete reminder.');
    } finally {
      setBusyAction('');
    }
  };

  const handleCancel = async () => {
    setBusyAction('cancel');
    try {
      const res = await reminderService.cancel(reminder._id);
      onUpdated(res.data.reminder, 'Reminder cancelled.');
    } catch (err) {
      setInfoNotice(err.response?.data?.message || 'Could not cancel reminder.');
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
          'WhatsApp message opened for your review.'
        );
      } else {
        setInfoNotice(delivery.reason || 'Template prepared.');
      }
    } catch (err) {
      setInfoNotice(err.response?.data?.message || 'Failed to prepare message.');
    } finally {
      setBusyAction('');
    }
  };

  return (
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
                {cust.name || 'Customer Reminder'}
              </h3>
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                style={{
                  background: statusMeta.bg,
                  color: statusMeta.color,
                  borderColor: statusMeta.border,
                }}
              >
                {statusMeta.label}
              </span>
            </div>
            <p className="text-[12px] text-[#78716C] mt-0.5">
              {REMINDER_TYPE_MAP[reminder.reminderType]} · {REMINDER_CHANNEL_MAP[reminder.channel]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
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
              <span>Overdue by {reminder.overdueDays} day{reminder.overdueDays === 1 ? '' : 's'}</span>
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
                Reminder Amount
              </p>
              <p className="text-[18px] font-bold text-[#1A1A1A] mt-0.5">{formatINR(reminder.amount)}</p>
            </div>
            <div className="rounded-xl bg-[#FAFAF9] border border-[#EDEBE8] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                Remaining Balance
              </p>
              <p className="text-[18px] font-bold text-[#C2410C] mt-0.5">
                {formatINR(reminder.remainingBalance)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-[12.5px] text-[#57534E]">
            <div className="flex items-center gap-2">
              <Calendar size={14} className="text-[#047857]" />
              <span>Due: <strong>{formatISTDate(reminder.dueDate)}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <Clock size={14} className="text-[#312E81]" />
              <span>Scheduled: <strong>{formatISTDateTime(reminder.scheduledAt)}</strong></span>
            </div>
          </div>

          {/* Contact availability */}
          <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-[#57534E] pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Phone size={13} className={reminder.contactAvailability?.hasPhone ? 'text-[#047857]' : 'text-[#A8A29E]'} />
              {reminder.contactAvailability?.hasPhone
                ? `+91 ${reminder.contactAvailability.phone}`
                : 'Phone number not available'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail size={13} className={reminder.contactAvailability?.hasEmail ? 'text-[#047857]' : 'text-[#A8A29E]'} />
              {reminder.contactAvailability?.hasEmail
                ? reminder.contactAvailability.email
                : 'Email not available'}
            </span>
          </div>

          {/* Editable message preview before sending */}
          <div>
            <label htmlFor="detail-msg" className="block text-[12px] font-semibold text-[#57534E] mb-1.5">
              Message Preview (editable before sending)
            </label>
            <textarea
              id="detail-msg"
              rows={3}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              className="w-full px-3.5 py-2.5 text-[13px] rounded-xl border border-[#E7E5E4] bg-white text-[#1A1A1A] outline-none focus:border-[#047857] resize-none"
            />
            <p className="text-[11px] text-[#78716C] mt-1">
              Delivery status: <strong className="capitalize">{reminder.deliveryStatus?.replace('_', ' ')}</strong>
            </p>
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
                Review &amp; Open WhatsApp
                <ExternalLink size={12} />
              </button>
            ) : (
              <button
                type="button"
                disabled
                title="Phone number not available"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-[#F5F5F4] text-[#A8A29E] cursor-not-allowed"
              >
                <MessageCircle size={14} />
                WhatsApp Unavailable
              </button>
            )}

            {isActive && (
              <>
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
                  Mark Completed
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handleCancel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border border-[#E7E5E4] text-[#57534E] hover:bg-[#F5F5F3] transition"
                >
                  <Ban size={14} />
                  Cancel
                </button>
              </>
            )}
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
            <Trash2 size={14} /> Delete
          </button>
          <div className="flex items-center gap-2">
            {isActive && (
              <button
                type="button"
                onClick={() => onEdit(reminder)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12.5px] font-semibold bg-white border border-[#E7E5E4] text-[#1A1A1A] hover:bg-[#F5F5F3]"
              >
                <Pencil size={13} /> Edit
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#1A1A1A] text-white"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
