/**
 * UpiPaymentCard — client-side UPI payment share card (no paid account).
 *
 * Shows:
 *  - UPI deep link (upi://pay) — opens customer's UPI app directly
 *  - WhatsApp share link (wa.me) — pre-filled reminder message
 *  - Copy link button
 *  - QR code image
 *
 * Designed for low-end Android phones with weak internet — all logic
 * runs in the browser, no backend API calls.
 */
import { ArrowDownLeft, Copy, ExternalLink, Phone, QrCode, Share2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import {
  buildQrCodeUrl,
  buildReminderMessage,
  buildUpiDeepLink,
  buildWhatsAppShareUrl,
  validateUpiId,
} from '../../utils/upi';
import { formatINR } from '../../utils/transactions';

export default function UpiPaymentCard({
  customer,
  amount,
  language = 'en',
  onPaymentMarked,
  upiId,
  merchantName,
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [qrError, setQrError] = useState(null);

  const customerPhone = customer?.phone || '';
  const customerName = customer?.name || t('reminders.customerFallback') || 'Customer';
  const receiverUpiId = upiId || '';
  const receiverName = merchantName || customerName;

  const upiLink = validateUpiId(receiverUpiId)
    ? buildUpiDeepLink({
        upiId: receiverUpiId,
        name: receiverName,
        amount,
        note: `KhataAI payment for ${customerName}`,
      })
    : null;

  const waUrl = buildWhatsAppShareUrl(
    customerPhone,
    buildReminderMessage({ customerName, amount, upiLink, language })
  );

  const handleCopyLink = () => {
    if (!upiLink) return;
    navigator.clipboard
      .writeText(upiLink)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {
        // Fallback for older browsers: select hidden input
        const ta = document.createElement('textarea');
        ta.value = upiLink;
        ta.setAttribute('readonly', '');
        ta.style.position = 'absolute';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* clipboard not available */
        } finally {
          document.body.removeChild(ta);
        }
      });
  };

  const handleOpenWhatsApp = () => {
    if (!waUrl) return;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleMarkReceived = () => {
    if (onPaymentMarked) onPaymentMarked({ customer, amount });
  };

  const hasUpi = validateUpiId(receiverUpiId);
  const hasPhone = /^[6-9]\d{9}$/.test(String(customerPhone || '').replace(/\s/g, '').replace(/^(\+91|91)/, ''));

  return (
    <div
      className="bg-white rounded-2xl p-4 sm:p-5"
      style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}
    >
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[15px] font-bold" style={{ color: '#1A1A1A' }}>
          {t('payments.upiPaymentCard') || 'Collect Payment via UPI'}
        </h3>
        <span
          className={`px-2 py-1 rounded-full text-[11px] font-bold ${
            hasUpi ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]' : 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]'
          }`}
        >
          {hasUpi ? (t('payments.upiReady') || 'UPI Ready') : (t('payments.upiNotSet') || 'Set UPI ID in Settings')}
        </span>
      </div>

      <div className="mb-4">
        <p className="text-[11.5px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: '#A8A29E' }}>
          {t('payments.amount') || 'Amount'}
        </p>
        <p className="text-[22px] font-bold" style={{ color: '#1A1A1A' }}>
          {formatINR(amount)}
        </p>
      </div>

      {/* Action buttons row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-4">
        {hasUpi && (
          <button
            type="button"
            onClick={() => {
              if (upiLink) window.location.href = upiLink;
            }}
            disabled={!upiLink}
            className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-[12.5px] font-semibold transition"
            style={{
              background: 'linear-gradient(135deg, #065F46, #047857)',
              color: 'white',
              opacity: upiLink ? 1 : 0.5,
            }}
          >
            <Phone size={13} />
            {t('payments.openUpiApp') || 'Open UPI App'}
          </button>
        )}
        {hasPhone && waUrl ? (
          <button
            type="button"
            onClick={handleOpenWhatsApp}
            className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-[12.5px] font-semibold transition"
            style={{ background: '#ECFDF5', color: '#047857', border: '1px solid #A7F3D0' }}
          >
            <Share2 size={13} />
            {t('payments.shareWhatsApp') || 'Share on WhatsApp'}
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-[12.5px] font-semibold cursor-not-allowed opacity-50"
            style={{ background: '#F5F5F4', color: '#A8A29E', border: '1px solid #E7E5E4' }}
            title={!hasPhone ? (t('payments.phoneMissing') || 'Customer phone missing') : (t('payments.upiMissing') || 'UPI ID not set')}
          >
            <Share2 size={13} />
            {t('payments.shareWhatsApp') || 'Share on WhatsApp'}
          </button>
        )}
        <button
          type="button"
          onClick={handleCopyLink}
          disabled={!upiLink}
          className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-[12.5px] font-semibold transition"
          style={{
            background: '#FAFAF8',
            color: '#1A1A1A',
            border: '1px solid #E7E5E4',
            opacity: upiLink ? 1 : 0.5,
          }}
        >
          <Copy size={13} />
          {copied ? (t('payments.copied') || 'Copied!') : (t('payments.copyLink') || 'Copy Link')}
        </button>
      </div>

      {/* QR Code */}
      <div className="flex flex-col items-center justify-center gap-2 pt-3">
        <p className="text-[11.5px] font-semibold uppercase tracking-wider mb-1" style={{ color: '#A8A29E' }}>
          {t('payments.scanQr') || 'Scan to Pay'}
        </p>
        {hasUpi && upiLink ? (
          <div
            className="rounded-xl overflow-hidden border border-[#E7E5E4] bg-white"
            style={{ width: 120, height: 120 }}
          >
            <img
              alt="UPI QR"
              src={buildQrCodeUrl(upiLink, 240)}
              className="w-full h-full object-cover"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                setQrError(t('payments.qrUnavailable') || 'QR temporarily unavailable');
              }}
            />
          </div>
        ) : (
          <div className="w-24 h-24 rounded-xl flex items-center justify-center border border-dashed border-[#E7E5E4] text-[#A8A29E] text-[11px]">
            {t('payments.qrUnavailable') || 'QR n/a'}
          </div>
        )}
        {qrError && <p className="text-[11px] text-[#DC2626]">{qrError}</p>}
      </div>

      {/* Mark as received */}
      <div className="mt-4 pt-3 border-t border-[#F5F5F3]">
        <button
          type="button"
          onClick={handleMarkReceived}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold transition"
          style={{ background: '#FFF7ED', color: '#C2410C', border: '1px solid #FED7AA' }}
        >
          <ArrowDownLeft size={13} />
          {t('payments.markReceived') || 'Mark as Received'}
        </button>
      </div>
    </div>
  );
}
