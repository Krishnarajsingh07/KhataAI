import { AlertTriangle, Loader2 } from 'lucide-react';
import { useState } from 'react';
import billingService from '../../services/billingService';

const fmtINR = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function CancelBillModal({ bill, onClose, onCancelled }) {
  const [reason,  setReason]  = useState('');
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  const handleConfirm = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await billingService.cancelBill(bill._id, { reason: reason.trim() });
      onCancelled(res.data.bill);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to cancel bill.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}
      onClick={() => { if (!loading) onClose(); }}
    >
      <div
        className="bg-white w-full max-w-sm rounded-2xl p-7"
        style={{ border: '1px solid #EDEBE8', boxShadow: '0 20px 60px rgba(0,0,0,0.15)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Icon */}
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: '#FEF9EE' }}>
          <AlertTriangle size={26} style={{ color: '#D97706' }} />
        </div>

        <h3 className="text-[18px] font-bold text-center mb-1" style={{ color: '#1A1A1A' }}>Cancel Bill</h3>
        <p className="text-[13.5px] text-center mb-1 font-semibold" style={{ color: '#047857' }}>{bill?.invoiceNumber}</p>
        <p className="text-[13px] text-center mb-5 leading-relaxed" style={{ color: '#78716C' }}>
          This will reverse all linked transactions. The bill is kept for audit history with status <strong>Cancelled</strong>.
          {bill?.paidAmount > 0 && (
            <> A reversing entry of <strong>{fmtINR(bill.paidAmount)}</strong> will be created.</>
          )}
        </p>

        {error && (
          <div className="mb-4 px-3 py-2.5 rounded-xl text-[13px] font-medium"
            style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626' }}>
            {error}
          </div>
        )}

        {/* Reason */}
        <div className="mb-5">
          <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: '#57534E' }}>
            Cancellation Reason <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span>
          </label>
          <input type="text" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Customer cancelled order"
            className="w-full px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
            style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }}
            onFocus={(e) => { e.target.style.borderColor = '#D97706'; e.target.style.boxShadow = '0 0 0 3px rgba(217,119,6,0.08)'; }}
            onBlur={(e)  => { e.target.style.borderColor = '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
          />
        </div>

        <div className="flex gap-3">
          <button type="button" onClick={onClose} disabled={loading}
            className="flex-1 py-3 text-[13.5px] font-semibold rounded-xl border transition"
            style={{ borderColor: '#E7E5E4', color: '#57534E' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}>
            Keep Bill
          </button>
          <button type="button" onClick={handleConfirm} disabled={loading}
            className="flex-1 flex items-center justify-center gap-2 py-3 text-white font-semibold text-[13.5px] rounded-xl transition disabled:opacity-60"
            style={{ background: '#D97706' }}
            onMouseEnter={(e) => { if (!loading) e.currentTarget.style.background = '#B45309'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#D97706'; }}>
            {loading && <Loader2 size={14} className="animate-spin" />}
            {loading ? 'Cancelling…' : 'Yes, Cancel Bill'}
          </button>
        </div>
      </div>
    </div>
  );
}
