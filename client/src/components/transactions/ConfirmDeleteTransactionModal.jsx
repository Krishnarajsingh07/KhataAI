import { Loader2, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from '../../i18n/language-context';
import { TRANSACTION_TYPE_MAP, formatINR } from '../../utils/transactions';

export default function ConfirmDeleteTransactionModal({ transaction, onConfirm, onCancel, loading }) {
  const { t } = useTranslation();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [loading, onCancel]);

  if (!transaction) return null;

  const typeMeta = TRANSACTION_TYPE_MAP[transaction.type] || { shortLabel: transaction.type };
  const typeLabel = {
    credit: t('transactions.typeCredit'),
    payment: t('transactions.typePayment'),
    purchase: t('transactions.typePurchase'),
    adjustment: t('transactions.typeAdjustment'),
  };
  const customerName =
    typeof transaction.customer === 'object'
      ? transaction.customer?.name
      : t('transactions.deleteCustomerFallback');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-tx-title"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-sm p-7 border border-[#EDEBE8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-13 h-13 rounded-2xl flex items-center justify-center mx-auto mb-4 bg-red-50">
          <Trash2 size={22} className="text-red-600" />
        </div>
        <h3 id="delete-tx-title" className="text-[18px] font-bold text-center mb-2 text-[#1A1A1A]">
          {t('transactions.deleteTitle')}
        </h3>
        <p className="text-[13.5px] text-center leading-relaxed mb-6 text-[#78716C]">
          {t('transactions.deleteBodyPrefix')}{' '}
          <strong className="text-[#1A1A1A]">{typeLabel[transaction.type] || typeMeta.shortLabel}</strong>{' '}
          {t('transactions.deleteBodyMid')}{' '}
          <strong className="text-[#1A1A1A]">{formatINR(transaction.amount)}</strong>{' '}
          {t('transactions.deleteBodyFor')}{' '}
          <strong className="text-[#1A1A1A]">{customerName}</strong>
          {t('transactions.deleteBodySuffix')}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex-1 py-3 text-[13.5px] font-semibold rounded-xl border border-[#E7E5E4] text-[#57534E] bg-white hover:bg-[#F5F5F3] transition disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="flex-1 flex items-center justify-center gap-2 py-3 text-white text-[13.5px] font-semibold rounded-xl bg-red-600 hover:bg-red-700 transition disabled:opacity-60"
          >
            {loading && <Loader2 size={14} className="animate-spin" />}
            {loading ? t('transactions.deleting') : t('common.delete')}
          </button>
        </div>
      </div>
    </div>
  );
}
