import {
  AlertCircle,
  Eye,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import customerService from '../../services/customerService';
import reminderService from '../../services/reminderService';
import transactionService from '../../services/transactionService';
import {
  REMINDER_CHANNEL_MAP,
  REMINDER_CHANNEL_OPTIONS,
  REMINDER_TEMPLATES,
  REMINDER_TYPE_OPTIONS,
  formatISTDate,
  interpolateReminderTemplate,
  toISTDateInput,
  toISTTimeInput,
} from '../../utils/reminders';
import { formatINR } from '../../utils/transactions';
import { validateEmail, validatePhone, validateReminderForm } from '../../utils/validators';

export default function ReminderFormModal({
  reminder,
  customers: passedCustomers,
  defaultCustomer,
  onClose,
  onSaved,
}) {
  const { t } = useTranslation();
  const isEdit = Boolean(reminder);
  const lockedCustomer = !isEdit && defaultCustomer ? defaultCustomer : null;

  const initialCustomerId =
    (typeof reminder?.customer === 'object' ? reminder.customer?._id : reminder?.customer) ||
    lockedCustomer?._id ||
    '';

  const [customers, setCustomers] = useState(passedCustomers || []);
  const [loadingCustomers, setLoadingCustomers] = useState(!passedCustomers && !lockedCustomer);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const initialAmount = reminder?.amount ?? (lockedCustomer?.outstandingBalance > 0 ? lockedCustomer.outstandingBalance : '');

  const [form, setForm] = useState({
    customerId: initialCustomerId,
    amount: initialAmount !== '' ? String(initialAmount) : '',
    dueDate: reminder?.dueDate ? toISTDateInput(reminder.dueDate) : toISTDateInput(new Date()),
    reminderDate: reminder?.scheduledAt ? toISTDateInput(reminder.scheduledAt) : toISTDateInput(new Date()),
    reminderTime: reminder?.scheduledAt ? toISTTimeInput(reminder.scheduledAt) : '09:00',
    reminderType: reminder?.reminderType || 'payment_reminder',
    channel: reminder?.channel || 'in_app',
    transactionId:
      (typeof reminder?.transaction === 'object' ? reminder?.transaction?._id : reminder?.transaction) || '',
    message:
      reminder?.message ||
      (lockedCustomer
        ? interpolateReminderTemplate(REMINDER_TEMPLATES[0].body, {
            customerName: lockedCustomer.name,
            amount: initialAmount || 0,
          })
        : ''),
  });
  const [messageTouched, setMessageTouched] = useState(Boolean(reminder?.message));
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState('');
  const [txState, setTxState] = useState({ key: '', items: [] });

  useEffect(() => {
    if (passedCustomers || lockedCustomer) return;
    let cancelled = false;
    customerService
      .getAll({ sort: 'name_asc' })
      .then((res) => {
        if (!cancelled) setCustomers(res.data.customers || []);
      })
      .catch(() => {
        if (!cancelled) setServerError(t('reminders.customersLoadError'));
      })
      .finally(() => {
        if (!cancelled) setLoadingCustomers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [passedCustomers, lockedCustomer, t]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loading, onClose]);

  const selectedCustomer = useMemo(() => {
    if (lockedCustomer) return lockedCustomer;
    if (isEdit && typeof reminder?.customer === 'object' && reminder.customer?._id === form.customerId) {
      return reminder.customer;
    }
    return customers.find((c) => c._id === form.customerId) || null;
  }, [lockedCustomer, isEdit, reminder, customers, form.customerId]);

  const txCustomerId = (selectedCustomer?._id || form.customerId) || '';
  const loadingTransactions = Boolean(txCustomerId) && txState.key !== txCustomerId;
  const customerTransactions = txState.key === txCustomerId ? txState.items : [];

  useEffect(() => {
    if (!txCustomerId) return undefined;
    let cancelled = false;
    transactionService
      .getAll({ customerId: txCustomerId, limit: 50, sort: 'newest' })
      .then((res) => {
        if (!cancelled) setTxState({ key: txCustomerId, items: res.data?.transactions || [] });
      })
      .catch(() => {
        if (!cancelled) setTxState({ key: txCustomerId, items: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [txCustomerId]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const outstandingBalance = Number(selectedCustomer?.outstandingBalance ?? 0);
  const hasPhone = selectedCustomer ? validatePhone(selectedCustomer.phone) : false;
  const hasEmail = selectedCustomer ? validateEmail(selectedCustomer.email) : false;

  const handleSelectCustomer = (custId) => {
    const cust = customers.find((c) => c._id === custId);
    const bal = Number(cust?.outstandingBalance || 0);
    const suggested = bal > 0 ? String(bal) : '';

    setForm((prev) => ({
      ...prev,
      customerId: custId,
      amount: suggested,
      transactionId: '',
      channel:
        prev.channel === 'whatsapp' || prev.channel === 'sms'
          ? validatePhone(cust?.phone)
            ? prev.channel
            : 'in_app'
          : prev.channel === 'email'
            ? validateEmail(cust?.email)
              ? 'email'
              : 'in_app'
            : prev.channel,
      message: messageTouched
        ? prev.message
        : cust
          ? interpolateReminderTemplate(REMINDER_TEMPLATES[0].body, {
              customerName: cust.name,
              amount: bal > 0 ? bal : 0,
            })
          : '',
    }));
    setErrors((prev) => ({ ...prev, customerId: '', amount: '', channel: '' }));
    if (serverError) setServerError('');
  };

  const applyTemplate = (templateBody) => {
    const text = interpolateReminderTemplate(templateBody, {
      customerName: selectedCustomer?.name || t('reminders.customerFallback'),
      amount: Number(form.amount) || outstandingBalance || 0,
    });
    setForm((prev) => ({ ...prev, message: text }));
    setMessageTouched(true);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => {
      const next = { ...prev, [name]: value };
      if (name === 'amount' && !messageTouched && selectedCustomer) {
        next.message = interpolateReminderTemplate(REMINDER_TEMPLATES[0].body, {
          customerName: selectedCustomer.name,
          amount: Number(value) || 0,
        });
      }
      return next;
    });
    if (name === 'message') setMessageTouched(true);
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    if (serverError) setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const fieldErrors = validateReminderForm({
      ...form,
      maxAmount: selectedCustomer ? outstandingBalance : undefined,
      customer: selectedCustomer,
    }, t);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);
    setServerError('');
    try {
      const payload = {
        customerId: form.customerId,
        amount: Number(form.amount),
        dueDate: `${form.dueDate}T00:00:00+05:30`,
        reminderDate: form.reminderDate,
        reminderTime: form.reminderTime,
        reminderType: form.reminderType,
        channel: form.channel,
        transactionId: form.transactionId || null,
        message: form.message.trim(),
      };
      const res = isEdit
        ? await reminderService.update(reminder._id, payload)
        : await reminderService.create(payload);
      onSaved(res.data.reminder, isEdit);
    } catch (err) {
      setServerError(err.response?.data?.message || t('reminders.saveError'));
    } finally {
      setLoading(false);
    }
  };

  const previewMessage =
    form.message.trim() ||
    interpolateReminderTemplate(REMINDER_TEMPLATES[0].body, {
      customerName: selectedCustomer?.name || t('reminders.customerFallback'),
      amount: Number(form.amount) || 0,
    });

  const typeLabel = {
    payment_reminder: t('reminders.typePaymentReminder'),
    overdue_reminder: t('reminders.typeOverdueReminder'),
    follow_up: t('reminders.typeFollowUp'),
  };
  const channelShort = {
    in_app: t('reminders.channelInAppShort'),
    whatsapp: t('reminders.channelWhatsApp'),
    sms: t('reminders.channelSmsShort'),
    email: t('reminders.channelEmailShort'),
  };
  const channelFull = {
    in_app: t('reminders.channelInAppFull'),
    whatsapp: t('reminders.channelWhatsApp'),
    sms: t('reminders.channelSmsFull'),
    email: t('reminders.channelEmailFull'),
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminder-modal-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-xl overflow-hidden border border-[#EDEBE8] shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#F5F5F3]">
          <div>
            <h3 id="reminder-modal-title" className="text-[17px] font-bold text-[#1A1A1A]">
              {isEdit ? t('reminders.modalEditTitle') : t('reminders.modalCreateTitle')}
            </h3>
            <p className="text-[12px] text-[#78716C] mt-0.5">
              {t('reminders.formSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label={t('reminders.closeModalAria')}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#F5F5F3] text-[#78716C] hover:bg-[#E7E5E4] transition"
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

          {/* Customer search + select */}
          {!isEdit && !lockedCustomer ? (
            <div className="space-y-2">
              <label htmlFor="rem-customer" className="block text-[12.5px] font-semibold text-[#57534E]">
                {t('reminders.customerRequired')}
              </label>
              <div className="relative">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E]" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder={t('reminders.customerSearchPlaceholder')}
                  className="w-full pl-9 pr-3 py-2 text-[13px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none focus:bg-white focus:border-[#047857]"
                />
              </div>
              <select
                id="rem-customer"
                name="customerId"
                value={form.customerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                disabled={loadingCustomers}
                className={`w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all ${
                  errors.customerId
                    ? 'border-red-300 bg-red-50'
                    : 'border-[#E7E5E4] bg-white focus:border-[#047857]'
                } text-[#1A1A1A]`}
              >
                <option value="">
                  {loadingCustomers ? t('reminders.loadingCustomers') : t('reminders.selectCustomer')}
                </option>
                {filteredCustomers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                    {c.phone ? ` (+91 ${c.phone})` : ''} {t('reminders.balanceSuffix', { amount: formatINR(c.outstandingBalance || 0) })}
                  </option>
                ))}
              </select>
              {errors.customerId && (
                <p className="text-[12px] font-medium text-red-600">{errors.customerId}</p>
              )}
            </div>
          ) : null}

          {/* Selected Customer Contact + Balance Card */}
          {selectedCustomer && (
            <div className="rounded-xl border border-[#EDEBE8] bg-[#FAFAF9] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[14px] font-bold text-[#1A1A1A]">{selectedCustomer.name}</p>
                  <div className="flex flex-wrap items-center gap-3 mt-1 text-[12px] text-[#57534E]">
                    <span className="inline-flex items-center gap-1">
                      <Phone size={12} className={hasPhone ? 'text-[#047857]' : 'text-[#A8A29E]'} />
                      {hasPhone ? `+91 ${selectedCustomer.phone}` : t('reminders.phoneNotAvailable')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Mail size={12} className={hasEmail ? 'text-[#047857]' : 'text-[#A8A29E]'} />
                      {hasEmail ? selectedCustomer.email : t('reminders.emailNotAvailable')}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[#78716C]">
                    {t('reminders.outstanding')}
                  </p>
                  <p
                    className={`text-[16px] font-bold ${
                      outstandingBalance > 0 ? 'text-[#C2410C]' : 'text-[#047857]'
                    }`}
                  >
                    {formatINR(outstandingBalance)}
                  </p>
                </div>
              </div>

              {outstandingBalance <= 0 && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[12px] text-amber-800">
                  <AlertCircle size={14} className="flex-shrink-0" />
                  <span>
                    {t('reminders.noOutstandingWarning')}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Optional: link this reminder to a customer transaction */}
          {selectedCustomer && (
            <div>
              <label htmlFor="rem-transaction" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('reminders.linkTransactionLabel')}
              </label>
              <select
                id="rem-transaction"
                name="transactionId"
                value={form.transactionId}
                onChange={handleChange}
                disabled={loadingTransactions}
                className="w-full px-4 py-3 text-[14px] rounded-xl border border-[#E7E5E4] bg-white text-[#1A1A1A] outline-none focus:border-[#047857]"
              >
                <option value="">
                  {loadingTransactions ? t('reminders.loadingTransactions') : t('reminders.linkTransactionNone')}
                </option>
                {customerTransactions.map((trx) => (
                  <option key={trx._id} value={trx._id}>
                    {`${formatISTDate(trx.transactionDate)} · ${formatINR(trx.amount)} · ${trx.type}`}
                  </option>
                ))}
              </select>
              {!loadingTransactions && customerTransactions.length === 0 && (
                <p className="mt-1 text-[11.5px] text-[#A8A29E]">
                  {t('reminders.noTransactionsForCustomer')}
                </p>
              )}
            </div>
          )}

          {/* Amount + Reminder Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rem-amount" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('reminders.amountLabel')}
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[14px] font-bold text-[#78716C]">
                  ₹
                </span>
                <input
                  id="rem-amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={outstandingBalance > 0 ? outstandingBalance : undefined}
                  value={form.amount}
                  onChange={handleChange}
                  placeholder="0.00"
                  className={`w-full pl-9 pr-4 py-3 text-[14px] rounded-xl border outline-none transition-all ${
                    errors.amount
                      ? 'border-red-300 bg-red-50'
                      : 'border-[#E7E5E4] bg-white focus:border-[#047857]'
                  } text-[#1A1A1A]`}
                />
              </div>
              {errors.amount && <p className="mt-1 text-[12px] font-medium text-red-600">{errors.amount}</p>}
            </div>

            <div>
              <label htmlFor="rem-type" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('reminders.typeLabel')}
              </label>
              <select
                id="rem-type"
                name="reminderType"
                value={form.reminderType}
                onChange={handleChange}
                className="w-full px-4 py-3 text-[14px] rounded-xl border border-[#E7E5E4] bg-white text-[#1A1A1A] outline-none focus:border-[#047857]"
              >
                {REMINDER_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {typeLabel[opt.value] || opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Due Date, Reminder Date, Reminder Time */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="rem-due" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('reminders.dueDateLabel')}
              </label>
              <input
                id="rem-due"
                name="dueDate"
                type="date"
                value={form.dueDate}
                onChange={handleChange}
                className={`w-full px-3 py-2.5 text-[13.5px] rounded-xl border outline-none ${
                  errors.dueDate ? 'border-red-300 bg-red-50' : 'border-[#E7E5E4] bg-white focus:border-[#047857]'
                }`}
              />
              {errors.dueDate && <p className="mt-1 text-[11.5px] text-red-600">{errors.dueDate}</p>}
            </div>
            <div>
              <label htmlFor="rem-date" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('reminders.reminderDateLabel')}
              </label>
              <input
                id="rem-date"
                name="reminderDate"
                type="date"
                value={form.reminderDate}
                onChange={handleChange}
                className={`w-full px-3 py-2.5 text-[13.5px] rounded-xl border outline-none ${
                  errors.reminderDate ? 'border-red-300 bg-red-50' : 'border-[#E7E5E4] bg-white focus:border-[#047857]'
                }`}
              />
              {errors.reminderDate && (
                <p className="mt-1 text-[11.5px] text-red-600">{errors.reminderDate}</p>
              )}
            </div>
            <div>
              <label htmlFor="rem-time" className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
                {t('reminders.reminderTimeLabel')}
              </label>
              <input
                id="rem-time"
                name="reminderTime"
                type="time"
                value={form.reminderTime}
                onChange={handleChange}
                className={`w-full px-3 py-2.5 text-[13.5px] rounded-xl border outline-none ${
                  errors.reminderTime ? 'border-red-300 bg-red-50' : 'border-[#E7E5E4] bg-white focus:border-[#047857]'
                }`}
              />
              {errors.reminderTime && (
                <p className="mt-1 text-[11.5px] text-red-600">{errors.reminderTime}</p>
              )}
            </div>
          </div>

          {/* Channel selection with contact availability */}
          <div>
            <label className="block text-[12.5px] font-semibold mb-1.5 text-[#57534E]">
              {t('reminders.channelLabel')}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {REMINDER_CHANNEL_OPTIONS.map((ch) => {
                const disabled =
                  selectedCustomer &&
                  (((ch.value === 'whatsapp' || ch.value === 'sms') && !hasPhone) ||
                    (ch.value === 'email' && !hasEmail));
                const active = form.channel === ch.value;
                return (
                  <button
                    key={ch.value}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setForm((prev) => ({ ...prev, channel: ch.value }));
                      if (errors.channel) setErrors((prev) => ({ ...prev, channel: '' }));
                    }}
                    title={disabled ? t('reminders.channelTooltipDisabled') : undefined}
                    className={`px-2.5 py-2 rounded-xl border text-[12px] font-semibold transition text-center ${
                      active
                        ? 'border-[#047857] bg-[#ECFDF5] text-[#065F46]'
                        : disabled
                          ? 'border-[#EDEBE8] bg-[#F5F5F4] text-[#A8A29E] cursor-not-allowed'
                          : 'border-[#E7E5E4] bg-white text-[#57534E] hover:bg-[#FAFAF9]'
                    }`}
                  >
                    {ch.value === 'whatsapp' && <MessageCircle size={12} className="inline mr-1" />}
                    {channelShort[ch.value] || ch.label}
                  </button>
                );
              })}
            </div>
            {errors.channel && <p className="mt-1 text-[12px] font-medium text-red-600">{errors.channel}</p>}
          </div>

          {/* Message + Templates + Preview */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="rem-message" className="text-[12.5px] font-semibold text-[#57534E]">
                {t('reminders.customMessage')}
              </label>
              <div className="flex items-center gap-1.5">
                {REMINDER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl.body)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] transition"
                  >
                    <Sparkles size={11} />
                    {tpl.id === 'english' ? t('reminders.templateEnglish') : t('reminders.templateHindi')}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowPreview((p) => !p)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#F5F5F4] text-[#57534E] hover:bg-[#E7E5E4] transition"
                >
                  <Eye size={11} />
                  {showPreview ? t('common.edit') : t('reminders.preview')}
                </button>
              </div>
            </div>

            {showPreview ? (
              <div className="rounded-xl border border-[#EDEBE8] bg-[#FAFAF9] p-4 space-y-2">
                <div className="flex items-center justify-between text-[11.5px] text-[#78716C]">
                  <span>{t('reminders.channelPreview')} <strong>{channelFull[form.channel] || REMINDER_CHANNEL_MAP[form.channel]}</strong></span>
                  <span>
                    {t('reminders.schedulePreview')} <strong>{form.reminderDate} {form.reminderTime} IST</strong>
                  </span>
                </div>
                <p className="text-[13.5px] text-[#1A1A1A] whitespace-pre-wrap leading-relaxed">
                  {previewMessage}
                </p>
              </div>
            ) : (
              <textarea
                id="rem-message"
                name="message"
                rows={3}
                maxLength={1000}
                value={form.message}
                onChange={handleChange}
                placeholder={t('reminders.messagePlaceholder')}
                className="w-full px-4 py-3 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-white text-[#1A1A1A] outline-none focus:border-[#047857] resize-none"
              />
            )}
            {errors.message && <p className="mt-1 text-[12px] text-red-600">{errors.message}</p>}
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 py-3 text-[13.5px] font-semibold rounded-xl border border-[#E7E5E4] text-[#57534E] bg-white hover:bg-[#F5F5F3] transition"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={loading || loadingCustomers || (selectedCustomer && outstandingBalance <= 0)}
              className="flex-1 flex items-center justify-center gap-2 py-3 text-white font-bold text-[13.5px] rounded-xl transition hover:brightness-105 disabled:opacity-55 disabled:cursor-not-allowed"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
            >
              {loading && <Loader2 size={15} className="animate-spin" />}
              {loading ? t('reminders.saving') : isEdit ? t('reminders.updateButton') : t('reminders.scheduleButton')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
