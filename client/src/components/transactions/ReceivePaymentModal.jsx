/**
 * ReceivePaymentModal — dedicated modal for recording a payment received.
 * Transaction type is locked to 'payment'. No type selector is shown.
 * Uses the same transactionService.create() as TransactionFormModal.
 */
import { ArrowDownLeft, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import transactionService from '../../services/transactionService';
import { PAYMENT_METHOD_OPTIONS, formatINR, toDateInputValue } from '../../utils/transactions';

export default function ReceivePaymentModal({ customer, outstandingBalance, onClose, onSaved }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    amount: '',
    transactionDate: toDateInputValue(null),
    paymentMethod: 'cash',
    referenceId: '',
    notes: '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const outstanding = Number(outstandingBalance) || 0;

  // Close on Escape
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !loading) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loading, onClose]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    if (serverError) setServerError('');
  };

  const validate = () => {
    const errs = {};
    const amt = Number(form.amount);
    if (!form.amount || isNaN(amt) || amt <= 0) {
      errs.amount = t('transactions.amountRequired') || 'Please enter a valid amount greater than ₹0';
    }
    if (!form.transactionDate) {
      errs.transactionDate = t('transactions.dateRequired') || 'Date is required';
    }
    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitted) return; // prevent double submit
    const errs = validate();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    setSubmitted(true);
    setLoading(true);
    setServerError('');
    try {
      const payload = {
        customerId: customer._id,
        type: 'payment',
        amount: Number(form.amount),
        transactionDate: form.transactionDate,
        paymentMethod: form.paymentMethod,
        description: form.referenceId.trim()
          ? `Ref: ${form.referenceId.trim()}`
          : '',
        notes: form.notes.trim(),
      };
      const res = await transactionService.create(payload);
      onSaved(res.data.transaction, false);
    } catch (err) {
      setServerError(err.response?.data?.message || t('transactions.saveError') || 'Failed to save. Please try again.');
      setSubmitted(false);
    } finally {
      setLoading(false);
    }
  };

  const methodLabel = {
    cash: t('transactions.methodCash') || 'Cash',
    upi: t('transactions.methodUpi') || 'UPI',
    bank_transfer: t('transactions.methodBankTransfer') || 'Bank Transfer',
    card: t('transactions.methodCard') || 'Card',
    cheque: t('transactions.methodCheque') || 'Cheque',
    other: t('transactions.methodOther') || 'Other',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receive-payment-modal-title"
      onClick={() => { if (!loading) onClose(); }}
    >
      <div
        className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl overflow-hidden border border-[#EDEBE8] shadow-2xl max-h-[95vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between px-5 pt-5 pb-4"
          style={{ background: '#ECFDF5', borderBottom: '1px solid #A7F3D0' }}
        >
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: '#D1FAE5' }}
            >
              <ArrowDownLeft size={20} style={{ color: '#065F46' }} />
            </div>
            <div>
              <h3
                id="receive-payment-modal-title"
                className="text-[17px] font-bold"
                style={{ color: '#1A1A1A' }}
              >
                {t('customers.receivePayment') || 'Receive Payment'}
              </h3>
              <p className="text-[12.5px] mt-0.5 font-medium" style={{ color: '#78716C' }}>
                {customer.name}
                {customer.phone ? ` · +91 ${customer.phone}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label={t('common.close') || 'Close'}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition disabled:opacity-50"
            style={{ background: '#D1FAE5', color: '#065F46' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#A7F3D0'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#D1FAE5'; }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Outstanding balance chip */}
        {outstanding > 0 && (
          <div
            className="mx-5 mt-4 px-4 py-3 rounded-xl flex items-center justify-between"
            style={{ background: '#FFF7ED', border: '1px solid #FED7AA' }}
          >
            <span className="text-[12.5px] font-semibold" style={{ color: '#78716C' }}>
              {t('customers.outstandingBalance') || 'Outstanding Balance'}
            </span>
            <span className="text-[15px] font-bold" style={{ color: '#C2410C' }}>
              {formatINR(outstanding)}
            </span>
          </div>
        )}

        {/* Info banner */}
        <div
          className="mx-5 mt-3 px-4 py-3 rounded-xl text-[13px] font-medium flex items-start gap-2"
          style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46' }}
        >
          <ArrowDownLeft size={15} className="flex-shrink-0 mt-0.5" />
          <span>
            {t('transactions.helperPayment') ||
              'This payment will reduce the customer\'s outstanding balance.'}
          </span>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="px-5 py-4 space-y-4 overflow-y-auto flex-1">
          {serverError && (
            <div
              role="alert"
              className="px-4 py-3 rounded-xl text-[13px] font-medium"
              style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626' }}
            >
              {serverError}
            </div>
          )}

          {/* Amount */}
          <div>
            <label
              htmlFor="pay-amount"
              className="block text-[12.5px] font-semibold mb-1.5"
              style={{ color: '#57534E' }}
            >
              {t('transactions.amountLabel') || 'Amount'} *
            </label>
            <div className="relative">
              <span
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[20px] font-bold select-none"
                style={{ color: '#78716C' }}
              >
                ₹
              </span>
              <input
                id="pay-amount"
                name="amount"
                type="number"
                step="0.01"
                min="0.01"
                value={form.amount}
                onChange={handleChange}
                placeholder="0.00"
                autoFocus
                className="w-full pl-10 pr-4 py-3.5 text-[22px] font-bold rounded-xl border outline-none transition-all"
                style={{
                  borderColor: errors.amount ? '#FCA5A5' : '#E7E5E4',
                  background: errors.amount ? '#FEF2F2' : 'white',
                  color: '#1A1A1A',
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#047857';
                  e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = errors.amount ? '#FCA5A5' : '#E7E5E4';
                  e.target.style.boxShadow = 'none';
                }}
              />
            </div>
            {errors.amount && (
              <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.amount}</p>
            )}
          </div>

          {/* Date + Payment Method */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="pay-date"
                className="block text-[12.5px] font-semibold mb-1.5"
                style={{ color: '#57534E' }}
              >
                {t('transactions.dateLabel') || 'Date'} *
              </label>
              <input
                id="pay-date"
                name="transactionDate"
                type="date"
                value={form.transactionDate}
                onChange={handleChange}
                max={new Date().toISOString().slice(0, 10)}
                className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                style={{
                  borderColor: errors.transactionDate ? '#FCA5A5' : '#E7E5E4',
                  background: errors.transactionDate ? '#FEF2F2' : 'white',
                  color: '#1A1A1A',
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#047857';
                  e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = errors.transactionDate ? '#FCA5A5' : '#E7E5E4';
                  e.target.style.boxShadow = 'none';
                }}
              />
              {errors.transactionDate && (
                <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.transactionDate}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="pay-method"
                className="block text-[12.5px] font-semibold mb-1.5"
                style={{ color: '#57534E' }}
              >
                {t('transactions.paymentMethodLabel') || 'Payment Method'}
              </label>
              <select
                id="pay-method"
                name="paymentMethod"
                value={form.paymentMethod}
                onChange={handleChange}
                className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all bg-white"
                style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#047857';
                  e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = '#E7E5E4';
                  e.target.style.boxShadow = 'none';
                }}
              >
                {PAYMENT_METHOD_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {methodLabel[m.value] || m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Reference ID */}
          <div>
            <label
              htmlFor="pay-ref"
              className="block text-[12.5px] font-semibold mb-1.5"
              style={{ color: '#57534E' }}
            >
              {t('transactions.referenceId') || 'Transaction / Reference ID'}{' '}
              <span style={{ color: '#A8A29E', fontWeight: 400 }}>
                ({t('common.optional') || 'optional'})
              </span>
            </label>
            <input
              id="pay-ref"
              name="referenceId"
              type="text"
              maxLength={100}
              value={form.referenceId}
              onChange={handleChange}
              placeholder={t('transactions.referencePlaceholder') || 'UPI ref, cheque no…'}
              className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
              style={{ borderColor: '#E7E5E4', background: 'white', color: '#1A1A1A' }}
              onFocus={(e) => {
                e.target.style.borderColor = '#047857';
                e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)';
              }}
              onBlur={(e) => {
                e.target.style.borderColor = '#E7E5E4';
                e.target.style.boxShadow = 'none';
              }}
            />
          </div>

          {/* Notes */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="pay-notes"
                className="text-[12.5px] font-semibold"
                style={{ color: '#57534E' }}
              >
                {t('transactions.notesLabel') || 'Notes'}{' '}
                <span style={{ color: '#A8A29E', fontWeight: 400 }}>
                  ({t('common.optional') || 'optional'})
                </span>
              </label>
              <span className="text-[11px]" style={{ color: '#A8A29E' }}>{form.notes.length}/500</span>
            </div>
            <textarea
              id="pay-notes"
              name="notes"
              rows={2}
              maxLength={500}
              value={form.notes}
              onChange={handleChange}
              placeholder={t('transactions.notesPlaceholder') || 'Internal notes…'}
              className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all resize-none"
              style={{ borderColor: '#E7E5E4', background: 'white', color: '#1A1A1A' }}
              onFocus={(e) => {
                e.target.style.borderColor = '#047857';
                e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)';
              }}
              onBlur={(e) => {
                e.target.style.borderColor = '#E7E5E4';
                e.target.style.boxShadow = 'none';
              }}
            />
          </div>

          {/* Footer */}
          <div className="flex gap-3 pt-2 pb-1">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 py-3 text-[13.5px] font-semibold rounded-xl border transition disabled:opacity-50"
              style={{ borderColor: '#E7E5E4', color: '#57534E', background: 'white' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}
            >
              {t('common.cancel') || 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={loading || submitted}
              className="flex-1 flex items-center justify-center gap-2 py-3 text-white font-bold text-[13.5px] rounded-xl transition disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
              onMouseEnter={(e) => { if (!loading) e.currentTarget.style.opacity = '0.9'; }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
            >
              {loading ? <Loader2 size={15} className="animate-spin" /> : <ArrowDownLeft size={15} />}
              {loading ? (t('transactions.saving') || 'Saving…') : (t('transactions.confirmPaymentButton') || 'Confirm Payment')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
