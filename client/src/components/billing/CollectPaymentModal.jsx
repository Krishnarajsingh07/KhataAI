/**
 * CollectPaymentModal — collect a pending payment against an existing bill.
 * Calls PATCH /api/billing/bills/:id/collect
 */
import { ArrowDownLeft, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import billingService from '../../services/billingService';

const METHODS = [
  { value: 'cash',         label: 'Cash (Nagad)' },
  { value: 'upi',          label: 'UPI' },
  { value: 'bank_transfer',label: 'Bank Transfer' },
  { value: 'cheque',       label: 'Cheque' },
];

const fmtINR = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function CollectPaymentModal({ bill, onClose, onCollected }) {
  const [amount,        setAmount]        = useState('');
  const [method,        setMethod]        = useState('cash');
  const [description,   setDescription]  = useState('');
  const [paymentDate,   setPaymentDate]  = useState(new Date().toISOString().slice(0, 10));
  const [errors,        setErrors]        = useState({});
  const [loading,       setLoading]       = useState(false);
  const [serverError,   setServerError]  = useState('');
  const [submitted,     setSubmitted]     = useState(false);

  const pending = Number(bill?.pendingAmount) || 0;

  useEffect(() => {
    const fn = (e) => { if (e.key === 'Escape' && !loading) onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [loading, onClose]);

  const validate = () => {
    const e = {};
    const amt = Number(amount);
    if (!amount || isNaN(amt) || amt <= 0)    e.amount = 'Enter a valid amount greater than ₹0.';
    else if (amt > pending)                   e.amount = `Amount cannot exceed pending balance (${fmtINR(pending)}).`;
    if (!paymentDate)                         e.paymentDate = 'Date is required.';
    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitted) return;
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setSubmitted(true);
    setLoading(true);
    setServerError('');
    try {
      const res = await billingService.collectPayment(bill._id, {
        amount:        Number(amount),
        paymentMethod: method,
        description:   description.trim(),
        paymentDate,
      });
      onCollected(res.data.bill);
    } catch (err) {
      setServerError(err.response?.data?.message || 'Failed to collect payment.');
      setSubmitted(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)' }}
      onClick={() => { if (!loading) onClose(); }}
    >
      <div
        className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl max-h-[95vh] flex flex-col"
        style={{ border: '1px solid #EDEBE8' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-5 pt-5 pb-4" style={{ background: '#ECFDF5', borderBottom: '1px solid #A7F3D0' }}>
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: '#D1FAE5' }}>
              <ArrowDownLeft size={20} style={{ color: '#065F46' }} />
            </div>
            <div>
              <h3 className="text-[17px] font-bold" style={{ color: '#1A1A1A' }}>Collect Payment</h3>
              <p className="text-[12.5px] mt-0.5 font-medium" style={{ color: '#78716C' }}>
                {bill?.customer?.name} · {bill?.invoiceNumber}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={loading}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition"
            style={{ background: '#D1FAE5', color: '#065F46' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#A7F3D0'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#D1FAE5'; }}>
            <X size={16} />
          </button>
        </div>

        {/* Pending balance chip */}
        <div className="mx-5 mt-4 px-4 py-3 rounded-xl flex items-center justify-between"
          style={{ background: '#FFF7ED', border: '1px solid #FED7AA' }}>
          <span className="text-[12.5px] font-semibold" style={{ color: '#78716C' }}>Pending Balance</span>
          <span className="text-[16px] font-bold" style={{ color: '#C2410C' }}>{fmtINR(pending)}</span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="px-5 py-4 space-y-4 overflow-y-auto flex-1">
          {serverError && (
            <div className="px-4 py-3 rounded-xl text-[13px] font-medium"
              style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626' }}>
              {serverError}
            </div>
          )}

          {/* Amount */}
          <div>
            <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Amount Collected (₹) *</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[20px] font-bold select-none" style={{ color: '#78716C' }}>₹</span>
              <input type="number" step="0.01" min="0.01" max={pending} value={amount}
                onChange={(e) => { setAmount(e.target.value); setErrors((p) => ({ ...p, amount: '' })); }}
                placeholder="0.00" autoFocus
                className="w-full pl-10 pr-4 py-3.5 text-[22px] font-bold rounded-xl border outline-none transition-all"
                style={{ borderColor: errors.amount ? '#FCA5A5' : '#E7E5E4', background: errors.amount ? '#FEF2F2' : 'white', color: '#1A1A1A' }}
                onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                onBlur={(e)  => { e.target.style.borderColor = errors.amount ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
              />
            </div>
            {errors.amount && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.amount}</p>}
            <button type="button" className="mt-1 text-[12px] font-semibold"
              style={{ color: '#047857' }}
              onClick={() => setAmount(String(pending))}>
              Collect full amount ({fmtINR(pending)})
            </button>
          </div>

          {/* Date + Method */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Date *</label>
              <input type="date" value={paymentDate}
                onChange={(e) => { setPaymentDate(e.target.value); setErrors((p) => ({ ...p, paymentDate: '' })); }}
                className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                style={{ borderColor: errors.paymentDate ? '#FCA5A5' : '#E7E5E4', color: '#1A1A1A' }}
                onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                onBlur={(e)  => { e.target.style.borderColor = errors.paymentDate ? '#FCA5A5' : '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>Method</label>
              <select value={method} onChange={(e) => setMethod(e.target.value)}
                className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all bg-white"
                style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }}
                onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
                onBlur={(e)  => { e.target.style.borderColor = '#E7E5E4'; e.target.style.boxShadow = 'none'; }}>
                {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>
              Description <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span>
            </label>
            <input type="text" maxLength={300} value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Cash received in shop"
              className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
              style={{ borderColor: '#E7E5E4', background: 'white', color: '#1A1A1A' }}
              onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
              onBlur={(e)  => { e.target.style.borderColor = '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
            />
          </div>

          {/* Footer */}
          <div className="flex gap-3 pt-2 pb-1">
            <button type="button" onClick={onClose} disabled={loading}
              className="flex-1 py-3 text-[13.5px] font-semibold rounded-xl border transition disabled:opacity-50"
              style={{ borderColor: '#E7E5E4', color: '#57534E', background: 'white' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}>
              Cancel
            </button>
            <button type="submit" disabled={loading || submitted}
              className="flex-1 flex items-center justify-center gap-2 py-3 text-white font-bold text-[13.5px] rounded-xl transition disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}>
              {loading ? <Loader2 size={15} className="animate-spin" /> : <ArrowDownLeft size={15} />}
              {loading ? 'Collecting…' : 'Confirm Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
