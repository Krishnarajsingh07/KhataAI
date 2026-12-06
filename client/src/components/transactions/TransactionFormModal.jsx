import { Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import customerService from '../../services/customerService';
import transactionService from '../../services/transactionService';
import {
  PAYMENT_METHOD_OPTIONS,
  TRANSACTION_TYPE_MAP,
  TRANSACTION_TYPE_OPTIONS,
  toDateInputValue,
} from '../../utils/transactions';
import { validateTransactionForm } from '../../utils/validators';

export default function TransactionFormModal({
  transaction,
  customers: passedCustomers,
  defaultCustomer,
  defaultType = 'credit',
  onClose,
  onSaved,
}) {
  const { t } = useTranslation();
  const isEdit = Boolean(transaction);
  const lockedCustomer = !isEdit && defaultCustomer ? defaultCustomer : null;

  const initialCustomerId =
    (typeof transaction?.customer === 'object' ? transaction.customer?._id : transaction?.customer) ||
    lockedCustomer?._id ||
    '';

  const [customers, setCustomers] = useState(passedCustomers || []);
  const [loadingCustomers, setLoadingCustomers] = useState(!passedCustomers && !lockedCustomer);
  const [form, setForm] = useState({
    customerId: initialCustomerId,
    type: transaction?.type || defaultType || 'credit',
    amount: transaction?.amount !== undefined ? String(transaction.amount) : '',
    transactionDate: toDateInputValue(transaction?.transactionDate),
    paymentMethod: transaction?.paymentMethod || 'cash',
    description: transaction?.description || '',
    notes: transaction?.notes || '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    if (passedCustomers || lockedCustomer) return;
    let cancelled = false;

    customerService
      .getAll({ sort: 'name_asc' })
      .then((res) => {
        if (cancelled) return;
        setCustomers(res.data.customers || []);
      })
      .catch(() => {
        if (!cancelled) setServerError(t('transactions.loadCustomersError'));
      })
      .finally(() => {
        if (!cancelled) setLoadingCustomers(false);
      });

    return () => {
      cancelled = true;
    };
  }, [passedCustomers, lockedCustomer, t]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [loading, onClose]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    if (serverError) setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const fieldErrors = validateTransactionForm(form, t);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);
    setServerError('');
    try {
      const payload = {
        customerId: form.customerId,
        type: form.type,
        amount: Number(form.amount),
        transactionDate: form.transactionDate,
        paymentMethod: form.paymentMethod,
        description: form.description.trim(),
        notes: form.notes.trim(),
      };
      const res = isEdit
        ? await transactionService.update(transaction._id, payload)
        : await transactionService.create(payload);
      onSaved(res.data.transaction, isEdit);
    } catch (err) {
      setServerError(err.response?.data?.message || t('transactions.saveError'));
    } finally {
      setLoading(false);
    }
  };

  const activeTypeMeta = TRANSACTION_TYPE_MAP[form.type] || TRANSACTION_TYPE_OPTIONS[0];

  const typeLabel = {
    credit: t('transactions.typeCreditFull'),
    payment: t('transactions.typePaymentFull'),
    purchase: t('transactions.typePurchaseFull'),
    adjustment: t('transactions.typeAdjustmentFull'),
  };
  const typeHelper = {
    credit: t('transactions.helperCredit'),
    payment: t('transactions.helperPayment'),
    purchase: t('transactions.helperPurchase'),
    adjustment: t('transactions.helperAdjustment'),
  };
  const methodLabel = {
    cash: t('transactions.methodCash'),
    upi: t('transactions.methodUpi'),
    bank_transfer: t('transactions.methodBankTransfer'),
    card: t('transactions.methodCard'),
    cheque: t('transactions.methodCheque'),
    other: t('transactions.methodOther'),
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transaction-modal-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-lg overflow-hidden border border-[#EDEBE8] shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#F5F5F3]">
          <div>
            <h3 id="transaction-modal-title" className="text-[17px] font-bold text-[#1A1A1A]">
              {isEdit ? t('transactions.editTitle') : t('transactions.recordTitle')}
            </h3>
            <p className="text-[12px] text-[#78716C] mt-0.5">
              {lockedCustomer
                ? t('transactions.forCustomer', {
                    name: lockedCustomer.phone
                      ? `${lockedCustomer.name} (+91 ${lockedCustomer.phone})`
                      : lockedCustomer.name,
                  })
                : t('transactions.formSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label={t('common.close')}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#F5F5F3] text-[#78716C] hover:bg-[#E7E5E4] transition disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="px-6 py-5 space-y-4 overflow-y-auto">
          {serverError && (
            <div
              role="alert"
              className="px-4 py-3 rounded-xl text-[13px] font-medium bg-red-50 border border-red-200 text-red-600"
            >
              {serverError}
            </div>
          )}

          {/* Customer */}
          {lockedCustomer ? (
            <div className="px-4 py-3 rounded-xl bg-[#FAFAF9] border border-[#E7E5E4] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A8A29E]">{t('transactions.customerLabel')}</p>
                <p className="text-[14px] font-semibold text-[#1A1A1A]">{lockedCustomer.name}</p>
              </div>
              <span className="text-[12.5px] font-medium text-[#57534E]">
                {lockedCustomer.phone ? `+91 ${lockedCustomer.phone}` : t('transactions.noPhone')}
              </span>
            </div>
          ) : (
            <div>
              <label htmlFor="tx-customer" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('transactions.customerRequired')}
              </label>
              <select
                id="tx-customer"
                name="customerId"
                value={form.customerId}
                onChange={handleChange}
                disabled={loadingCustomers}
                className={`w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all ${
                  errors.customerId
                    ? 'border-red-300 bg-red-50'
                    : 'border-[#E7E5E4] bg-white focus:border-[#047857] focus:ring-3 focus:ring-[#047857]/10'
                } text-[#1A1A1A]`}
              >
                <option value="">
                  {loadingCustomers ? t('transactions.loadingCustomers') : t('transactions.selectCustomer')}
                </option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}{c.phone ? ` (+91 ${c.phone})` : ''}
                  </option>
                ))}
              </select>
              {errors.customerId && (
                <p className="mt-1.5 text-[12px] font-medium text-red-600">{errors.customerId}</p>
              )}
            </div>
          )}

          {/* Transaction Type */}
          <div>
            <label className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
              {t('transactions.transactionTypeLabel')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {TRANSACTION_TYPE_OPTIONS.map((opt) => {
                const selected = form.type === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({ ...prev, type: opt.value }));
                      if (errors.type) setErrors((prev) => ({ ...prev, type: '' }));
                    }}
                    className={`px-3 py-2.5 rounded-xl border text-left transition ${
                      selected
                        ? 'border-[#047857] bg-[#ECFDF5] text-[#065F46] ring-2 ring-[#047857]/15'
                        : 'border-[#E7E5E4] bg-white text-[#57534E] hover:bg-[#FAFAF9]'
                    }`}
                  >
                    <span className="block text-[13px] font-semibold">{typeLabel[opt.value] || opt.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#78716C]">{typeHelper[form.type] || activeTypeMeta.helper}</p>
            {errors.type && <p className="mt-1 text-[12px] font-medium text-red-600">{errors.type}</p>}
          </div>

          {/* Amount + Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tx-amount" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('transactions.amountLabel')}
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[14px] font-bold text-[#78716C] select-none">
                  ₹
                </span>
                <input
                  id="tx-amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={form.amount}
                  onChange={handleChange}
                  placeholder="0.00"
                  className={`w-full pl-9 pr-4 py-3 text-[14px] rounded-xl border outline-none transition-all ${
                    errors.amount
                      ? 'border-red-300 bg-red-50'
                      : 'border-[#E7E5E4] bg-white focus:border-[#047857] focus:ring-3 focus:ring-[#047857]/10'
                  } text-[#1A1A1A]`}
                />
              </div>
              {errors.amount && <p className="mt-1.5 text-[12px] font-medium text-red-600">{errors.amount}</p>}
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('transactions.dateLabel')}
              </label>
              <input
                id="tx-date"
                name="transactionDate"
                type="date"
                value={form.transactionDate}
                onChange={handleChange}
                className={`w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all ${
                  errors.transactionDate
                    ? 'border-red-300 bg-red-50'
                    : 'border-[#E7E5E4] bg-white focus:border-[#047857] focus:ring-3 focus:ring-[#047857]/10'
                } text-[#1A1A1A]`}
              />
              {errors.transactionDate && (
                <p className="mt-1.5 text-[12px] font-medium text-red-600">{errors.transactionDate}</p>
              )}
            </div>
          </div>

          {/* Payment Method + Description */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tx-method" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('transactions.paymentMethodLabel')}
              </label>
              <select
                id="tx-method"
                name="paymentMethod"
                value={form.paymentMethod}
                onChange={handleChange}
                className="w-full px-4 py-3 text-[14px] rounded-xl border border-[#E7E5E4] bg-white text-[#1A1A1A] outline-none transition-all focus:border-[#047857] focus:ring-3 focus:ring-[#047857]/10"
              >
                {PAYMENT_METHOD_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {methodLabel[m.value] || m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tx-description" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('transactions.descriptionLabel')}
              </label>
              <input
                id="tx-description"
                name="description"
                type="text"
                maxLength={300}
                value={form.description}
                onChange={handleChange}
                placeholder={t('transactions.descriptionPlaceholder')}
                className={`w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all ${
                  errors.description
                    ? 'border-red-300 bg-red-50'
                    : 'border-[#E7E5E4] bg-white focus:border-[#047857] focus:ring-3 focus:ring-[#047857]/10'
                } text-[#1A1A1A] placeholder:text-[#C4C0BB]`}
              />
              {errors.description && (
                <p className="mt-1.5 text-[12px] font-medium text-red-600">{errors.description}</p>
              )}
            </div>
          </div>

          {/* Notes */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="tx-notes" className="block text-[12.5px] font-semibold text-[#57534E]">
                {t('transactions.notesLabel')}
              </label>
              <span className="text-[11px] text-[#A8A29E]">{form.notes.length}/1000</span>
            </div>
            <textarea
              id="tx-notes"
              name="notes"
              rows={2}
              maxLength={1000}
              value={form.notes}
              onChange={handleChange}
              placeholder={t('transactions.notesPlaceholder')}
              className={`w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all resize-none ${
                errors.notes
                  ? 'border-red-300 bg-red-50'
                  : 'border-[#E7E5E4] bg-white focus:border-[#047857] focus:ring-3 focus:ring-[#047857]/10'
              } text-[#1A1A1A] placeholder:text-[#C4C0BB]`}
            />
            {errors.notes && <p className="mt-1.5 text-[12px] font-medium text-red-600">{errors.notes}</p>}
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 py-3 text-[13.5px] font-semibold rounded-xl border border-[#E7E5E4] text-[#57534E] bg-white hover:bg-[#F5F5F3] transition disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={loading || loadingCustomers}
              className="flex-1 flex items-center justify-center gap-2 py-3 text-white font-bold text-[13.5px] rounded-xl transition hover:brightness-105 disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
            >
              {loading && <Loader2 size={15} className="animate-spin" />}
              {loading ? t('transactions.saving') : isEdit ? t('transactions.updateButton') : t('transactions.saveButton')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
