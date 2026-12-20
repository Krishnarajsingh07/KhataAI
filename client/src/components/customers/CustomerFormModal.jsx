import { Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import InputField from '../ui/InputField';
import { useTranslation } from '../../i18n/language-context';
import customerService from '../../services/customerService';
import { normalizeEmail, normalizeIndianPhone, validateCustomerForm } from '../../utils/validators';

export default function CustomerFormModal({ customer, onClose, onSaved }) {
  const { t } = useTranslation();
  const isEdit = Boolean(customer);
  const [form, setForm] = useState({
    name: customer?.name || '',
    phone: customer?.phone || '',
    email: customer?.email || '',
    address: customer?.address || '',
    notes: customer?.notes || '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState('');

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
    const fieldErrors = validateCustomerForm(form, t);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);
    setServerError('');
    try {
      const payload = {
        name: form.name.trim(),
        phone: normalizeIndianPhone(form.phone),
        email: normalizeEmail(form.email),
        address: form.address.trim(),
        notes: form.notes.trim(),
      };
      const res = isEdit
        ? await customerService.update(customer._id, payload)
        : await customerService.create(payload);
      onSaved(res.data.customer, isEdit);
    } catch (err) {
      setServerError(err.response?.data?.message || t('customers.serverError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-modal-title"
      onClick={() => { if (!loading) onClose(); }}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-lg overflow-hidden border border-[#EDEBE8] shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#F5F5F3]">
          <div>
            <h3 id="customer-modal-title" className="text-[17px] font-bold text-[#1A1A1A]">
              {isEdit ? t('customers.modalEditTitle') : t('customers.modalAddTitle')}
            </h3>
            <p className="text-[12px] text-[#78716C] mt-0.5">
              {isEdit ? t('customers.modalEditSubtitle') : t('customers.modalAddSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label={t('customers.closeModalAria')}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#F5F5F3] text-[#78716C] hover:bg-[#E7E5E4] transition disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} noValidate className="px-6 py-5 space-y-4 overflow-y-auto">
          {serverError && (
            <div
              role="alert"
              className="px-4 py-3 rounded-xl text-[13px] font-medium bg-red-50 border border-red-200 text-red-600"
            >
              {serverError}
            </div>
          )}

          <InputField
            id="customer-name"
            name="name"
            type="text"
            label={t('customers.labelFullName')}
            value={form.name}
            onChange={handleChange}
            placeholder={t('customers.placeholderName')}
            maxLength={100}
            autoFocus
            error={errors.name}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="customer-phone" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('customers.labelPhone')} <span className="text-red-600">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[#78716C] select-none">
                  +91
                </span>
                <input
                  id="customer-phone"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="9876543210"
                  maxLength={16}
                  className={`w-full pl-12 pr-4 py-3.5 text-[14px] rounded-xl border outline-none transition-all ${
                    errors.phone
                      ? 'border-red-300 bg-red-50'
                      : 'border-[#E7E5E4] bg-white focus:border-[#047857] focus:ring-3 focus:ring-[#047857]/10'
                  } text-[#1A1A1A] placeholder:text-[#C4C0BB]`}
                />
              </div>
              {errors.phone && <p className="mt-1.5 text-[12px] font-medium text-red-600">{errors.phone}</p>}
            </div>

            <InputField
              id="customer-email"
              name="email"
              type="email"
              label={t('customers.labelEmailOptional')}
              value={form.email}
              onChange={handleChange}
              placeholder={t('customers.placeholderEmail')}
              error={errors.email}
            />
          </div>

          <InputField
            id="customer-address"
            name="address"
            type="text"
            label={t('customers.labelAddressOptional')}
            value={form.address}
            onChange={handleChange}
            placeholder={t('customers.placeholderAddress')}
            maxLength={500}
            error={errors.address}
          />

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="customer-notes" className="block text-[12.5px] font-semibold text-[#57534E]">
                {t('customers.labelNotesOptional')}
              </label>
              <span className="text-[11px] text-[#A8A29E]">{form.notes.length}/1000</span>
            </div>
            <textarea
              id="customer-notes"
              name="notes"
              value={form.notes}
              onChange={handleChange}
              placeholder={t('customers.placeholderNotes')}
              rows={3}
              maxLength={1000}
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
              disabled={loading}
              className="flex-1 flex items-center justify-center gap-2 py-3 text-white font-bold text-[13.5px] rounded-xl transition hover:brightness-105 disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
            >
              {loading && <Loader2 size={15} className="animate-spin" />}
              {loading ? t('customers.saving') : isEdit ? t('customers.updateCustomer') : t('customers.addCustomer')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
