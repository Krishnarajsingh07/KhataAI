import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CalendarClock,
  Check,
  Phone,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import Toast from '../components/ui/Toast';
import callService from '../services/callService';
import customerService from '../services/customerService';

const ACCENT = '#064E3B';

const CALL_PURPOSES = [
  { value: 'outstanding_payment_reminder', label: 'Outstanding Payment Reminder' },
  { value: 'payment_commitment_followup', label: 'Payment Commitment Follow-up' },
  { value: 'general_account_reminder', label: 'General Account Reminder' },
  { value: 'custom', label: 'Custom' },
];

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'हिन्दी (Hindi)' },
  { value: 'hinglish', label: 'Hinglish' },
  { value: 'mr', label: 'मराठी (Marathi)' },
  { value: 'gu', label: 'ગુજરાતી (Gujarati)' },
];

const CALL_STATUS_TONES = {
  queued: { bg: '#F3F4F6', color: '#374151' },
  initiated: { bg: '#EFF6FF', color: '#1D4ED8' },
  ringing: { bg: '#EFF6FF', color: '#1D4ED8' },
  answered: { bg: '#ECFDF5', color: '#047857' },
  completed: { bg: '#ECFDF5', color: '#047857' },
  busy: { bg: '#FEF3C7', color: '#92400E' },
  no_answer: { bg: '#FEF3C7', color: '#92400E' },
  failed: { bg: '#FEF2F2', color: '#B91C1C' },
  cancelled: { bg: '#F3F4F6', color: '#6B7280' },
};

const CALLBACK_STATUS_TONES = {
  scheduled: { bg: '#EFF6FF', color: '#1D4ED8' },
  due: { bg: '#FEF3C7', color: '#92400E' },
  in_progress: { bg: '#ECFDF5', color: '#047857' },
  completed: { bg: '#ECFDF5', color: '#047857' },
  missed: { bg: '#FEF2F2', color: '#B91C1C' },
  cancelled: { bg: '#F3F4F6', color: '#6B7280' },
};

const TERMINAL_CALL_STATUSES = ['completed', 'failed', 'cancelled', 'no_answer', 'busy'];

const fmtDateTime = (value) =>
  value
    ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : '—';

const fmtDate = (value) =>
  value ? new Date(value).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—';

const StatusBadge = ({ status, tones }) => {
  const tone = tones[status] || { bg: '#F3F4F6', color: '#374151' };
  return (
    <span
      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold capitalize"
      style={{ background: tone.bg, color: tone.color }}
    >
      {String(status || '').replace(/_/g, ' ')}
    </span>
  );
};

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden"
        style={{ border: '1px solid #EDEBE8' }}
      >
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid #F0EFED' }}>
          <h3 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>{title}</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100" style={{ color: 'var(--muted)' }}>
            <X size={18} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export default function AICallingDashboard() {
  const [calls, setCalls] = useState([]);
  const [callbacks, setCallbacks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const [filterStatus, setFilterStatus] = useState('');
  const [filterPurpose, setFilterPurpose] = useState('');
  const [filterLanguage, setFilterLanguage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [customers, setCustomers] = useState([]);
  const [showCallModal, setShowCallModal] = useState(false);
  const [showCallbackModal, setShowCallbackModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const [callForm, setCallForm] = useState({ customerId: '', callPurpose: 'outstanding_payment_reminder', language: 'en' });
  const [callbackForm, setCallbackForm] = useState({ customerId: '', scheduledDate: '', scheduledTime: '10:00', reason: 'manual', notes: '' });

  const notify = (type, message) => setToast({ type, message });

  const reload = () => {
    setIsLoading(true);
    setRefreshTick((tick) => tick + 1);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      callService.getCallHistory({ page: 1, limit: 50, status: filterStatus || undefined }),
      callService.getCallbacks({ page: 1, limit: 50 }),
    ])
      .then(([callsRes, callbacksRes]) => {
        if (cancelled) return;
        setCalls(callsRes.data.calls || []);
        setCallbacks(callbacksRes.data.callbacks || []);
        setError('');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.response?.data?.message || 'Failed to load calling data.');
      })
      .finally(() => {
        if (cancelled) return;
        setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filterStatus, refreshTick]);

  useEffect(() => {
    if (!showCallModal && !showCallbackModal) return undefined;
    let cancelled = false;
    customerService
      .getAll({ limit: 200 })
      .then((res) => {
        if (cancelled) return;
        const list = res.data?.customers || res.data?.data || (Array.isArray(res.data) ? res.data : []);
        setCustomers(list);
      })
      .catch(() => {
        if (cancelled) return;
        setCustomers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [showCallModal, showCallbackModal]);

  const filteredCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return calls.filter((call) => {
      if (filterPurpose && call.callPurpose !== filterPurpose) return false;
      if (filterLanguage && call.language !== filterLanguage) return false;
      if (q) {
        const haystack = `${call.customerName || ''} ${call.phoneNumber || ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [calls, filterPurpose, filterLanguage, searchQuery]);

  const kpis = useMemo(
    () => ({
      total: calls.length,
      completed: calls.filter((c) => c.status === 'completed').length,
      failed: calls.filter((c) => ['failed', 'no_answer', 'busy'].includes(c.status)).length,
      scheduled: callbacks.filter((c) => ['scheduled', 'due', 'in_progress'].includes(c.status)).length,
    }),
    [calls, callbacks]
  );

  const selectedCustomer = customers.find((c) => c._id === callForm.customerId);

  const handleInitiate = async (e) => {
    e.preventDefault();
    if (!selectedCustomer) return notify('error', 'Please select a customer.');
    if (!selectedCustomer.phone) return notify('error', 'This customer has no phone number on record.');
    setSubmitting(true);
    try {
      const res = await callService.initiate({
        customerId: selectedCustomer._id,
        phoneNumber: selectedCustomer.phone,
        callPurpose: callForm.callPurpose,
        language: callForm.language,
      });
      if (res.data.success) {
        setShowCallModal(false);
        setCallForm({ customerId: '', callPurpose: 'outstanding_payment_reminder', language: 'en' });
        notify('success', `Call initiated: ${res.data.callLog.customerName}`);
        reload();
      } else {
        notify('error', res.data.message || 'Could not initiate the call.');
      }
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not initiate the call.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelCall = async (id) => {
    if (!window.confirm('Cancel this call?')) return;
    try {
      await callService.cancelCall(id);
      notify('success', 'Call cancelled.');
      reload();
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not cancel the call.');
    }
  };

  const handleCreateCallback = async (e) => {
    e.preventDefault();
    if (!callbackForm.customerId || !callbackForm.scheduledDate || !callbackForm.scheduledTime) {
      return notify('error', 'Customer, date and time are required.');
    }
    setSubmitting(true);
    try {
      const res = await callService.createCallback({
        customerId: callbackForm.customerId,
        scheduledDate: callbackForm.scheduledDate,
        scheduledTime: callbackForm.scheduledTime,
        reason: callbackForm.reason,
        notes: callbackForm.notes,
      });
      if (res.data.success) {
        setShowCallbackModal(false);
        setCallbackForm({ customerId: '', scheduledDate: '', scheduledTime: '10:00', reason: 'manual', notes: '' });
        notify('success', 'Callback scheduled.');
        reload();
      } else {
        notify('error', res.data.message || 'Could not schedule the callback.');
      }
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not schedule the callback.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteCallback = async (id) => {
    try {
      await callService.updateCallback(id, { status: 'completed' });
      notify('success', 'Callback marked complete.');
      reload();
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not update the callback.');
    }
  };

  const handleCancelCallback = async (id) => {
    if (!window.confirm('Cancel this callback schedule?')) return;
    try {
      await callService.cancelCallback(id);
      notify('success', 'Callback cancelled.');
      reload();
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not cancel the callback.');
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '9px 12px',
    borderRadius: 10,
    border: '1px solid #E7E5E4',
    fontSize: 13.5,
    color: '#1F2937',
    background: 'var(--surface)',
  };

  return (
    <DashboardLayout breadcrumb="AI Calling">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-bold" style={{ color: 'var(--text)' }}>AI Calling</h1>
            <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
              Initiate reminder calls, track outcomes and schedule callbacks.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCallbackModal(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold transition"
              style={{ background: 'var(--surface)', color: ACCENT, border: '1px solid #E7E5E4' }}
            >
              <CalendarClock size={15} /> Schedule Callback
            </button>
            <button
              type="button"
              onClick={() => setShowCallModal(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white transition"
              style={{ background: ACCENT }}
            >
              <Plus size={15} /> New Call
            </button>
            <button
              type="button"
              onClick={reload}
              className="flex items-center gap-2 px-3 py-2 rounded-xl text-[13px] font-semibold transition"
              style={{ background: 'var(--surface)', color: 'var(--muted)', border: '1px solid #E7E5E4' }}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: 'Total Calls', value: kpis.total },
            { label: 'Completed', value: kpis.completed },
            { label: 'Failed / No Answer', value: kpis.failed },
            { label: 'Scheduled Callbacks', value: kpis.scheduled },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-2xl bg-white p-4" style={{ border: '1px solid #EDEBE8' }}>
              <p className="text-[12px] font-medium" style={{ color: 'var(--muted)' }}>{kpi.label}</p>
              <p className="mt-1 text-[24px] font-bold" style={{ color: 'var(--text)' }}>{kpi.value}</p>
            </div>
          ))}
        </div>

        {error && (
          <div className="rounded-xl px-4 py-3 text-[13px]" style={{ background: 'var(--danger-soft)', color: '#B91C1C', border: '1px solid #FECACA' }}>
            {error}
          </div>
        )}

        {/* Call history */}
        <section className="rounded-2xl bg-white" style={{ border: '1px solid #EDEBE8' }}>
          <div className="flex flex-wrap items-center gap-3 px-5 py-4" style={{ borderBottom: '1px solid #F0EFED' }}>
            <h2 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>Call History</h2>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search customer / phone"
                  style={{ ...inputStyle, paddingLeft: 32, width: 220 }}
                />
              </div>
              <select value={filterStatus} onChange={(e) => { setIsLoading(true); setFilterStatus(e.target.value); }} style={{ ...inputStyle, width: 160 }}>
                <option value="">All statuses</option>
                {Object.keys(CALL_STATUS_TONES).map((s) => (
                  <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                ))}
              </select>
              <select value={filterPurpose} onChange={(e) => setFilterPurpose(e.target.value)} style={{ ...inputStyle, width: 190 }}>
                <option value="">All purposes</option>
                {CALL_PURPOSES.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
              <select value={filterLanguage} onChange={(e) => setFilterLanguage(e.target.value)} style={{ ...inputStyle, width: 150 }}>
                <option value="">All languages</option>
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            {isLoading ? (
              <div className="px-5 py-10 text-center text-[13px]" style={{ color: 'var(--muted)' }}>Loading…</div>
            ) : filteredCalls.length === 0 ? (
              <div className="px-5 py-10 text-center text-[13px]" style={{ color: 'var(--muted)' }}>
                No calls yet. Use “New Call” to start.
              </div>
            ) : (
              <table className="w-full text-[13px]">
                <thead>
                  <tr style={{ background: 'var(--surface)', color: 'var(--muted)' }}>
                    <th className="px-5 py-3 text-left font-semibold">Customer</th>
                    <th className="px-5 py-3 text-left font-semibold">Phone</th>
                    <th className="px-5 py-3 text-left font-semibold">Purpose</th>
                    <th className="px-5 py-3 text-left font-semibold">Language</th>
                    <th className="px-5 py-3 text-left font-semibold">Status</th>
                    <th className="px-5 py-3 text-left font-semibold">Started</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCalls.map((call) => (
                    <tr key={call._id} style={{ borderTop: '1px solid #F0EFED' }}>
                      <td className="px-5 py-3 font-medium" style={{ color: 'var(--text)' }}>{call.customerName || '—'}</td>
                      <td className="px-5 py-3" style={{ color: 'var(--muted)' }}>{call.phoneNumber || '—'}</td>
                      <td className="px-5 py-3 capitalize" style={{ color: 'var(--muted)' }}>{String(call.callPurpose || '').replace(/_/g, ' ')}</td>
                      <td className="px-5 py-3 uppercase" style={{ color: 'var(--muted)' }}>{call.language}</td>
                      <td className="px-5 py-3"><StatusBadge status={call.status} tones={CALL_STATUS_TONES} /></td>
                      <td className="px-5 py-3" style={{ color: 'var(--muted)' }}>{fmtDateTime(call.startTime)}</td>
                      <td className="px-5 py-3 text-right">
                        {!TERMINAL_CALL_STATUSES.includes(call.status) ? (
                          <button
                            type="button"
                            onClick={() => handleCancelCall(call._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-semibold"
                            style={{ color: '#B91C1C', background: 'var(--danger-soft)' }}
                          >
                            <Ban size={12} /> Cancel
                          </button>
                        ) : (
                          <span style={{ color: '#D6D3D1' }}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Callback schedules */}
        <section className="rounded-2xl bg-white" style={{ border: '1px solid #EDEBE8' }}>
          <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid #F0EFED' }}>
            <h2 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>Callback Schedules</h2>
          </div>
          <div className="overflow-x-auto">
            {isLoading ? (
              <div className="px-5 py-10 text-center text-[13px]" style={{ color: 'var(--muted)' }}>Loading…</div>
            ) : callbacks.length === 0 ? (
              <div className="px-5 py-10 text-center text-[13px]" style={{ color: 'var(--muted)' }}>
                No callbacks scheduled.
              </div>
            ) : (
              <table className="w-full text-[13px]">
                <thead>
                  <tr style={{ background: 'var(--surface)', color: 'var(--muted)' }}>
                    <th className="px-5 py-3 text-left font-semibold">Customer</th>
                    <th className="px-5 py-3 text-left font-semibold">Phone</th>
                    <th className="px-5 py-3 text-left font-semibold">Scheduled</th>
                    <th className="px-5 py-3 text-left font-semibold">Reason</th>
                    <th className="px-5 py-3 text-left font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {callbacks.map((cb) => (
                    <tr key={cb._id} style={{ borderTop: '1px solid #F0EFED' }}>
                      <td className="px-5 py-3 font-medium" style={{ color: 'var(--text)' }}>{cb.customerName || '—'}</td>
                      <td className="px-5 py-3" style={{ color: 'var(--muted)' }}>{cb.customerPhone || '—'}</td>
                      <td className="px-5 py-3" style={{ color: 'var(--muted)' }}>{fmtDate(cb.scheduledDate)} · {cb.scheduledTime}</td>
                      <td className="px-5 py-3 capitalize" style={{ color: 'var(--muted)' }}>{String(cb.reason || '').replace(/_/g, ' ')}</td>
                      <td className="px-5 py-3"><StatusBadge status={cb.status} tones={CALLBACK_STATUS_TONES} /></td>
                      <td className="px-5 py-3 text-right">
                        {['scheduled', 'due', 'in_progress'].includes(cb.status) ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCompleteCallback(cb._id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-semibold"
                              style={{ color: '#047857', background: 'var(--success-soft)' }}
                            >
                              <Check size={12} /> Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelCallback(cb._id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-semibold"
                              style={{ color: '#B91C1C', background: 'var(--danger-soft)' }}
                            >
                              <Ban size={12} /> Cancel
                            </button>
                          </div>
                        ) : (
                          <span style={{ color: '#D6D3D1' }}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      {showCallModal && (
        <Modal title="New AI Call" onClose={() => setShowCallModal(false)}>
          <form onSubmit={handleInitiate} className="space-y-4">
            <div>
              <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Customer</label>
              <select
                value={callForm.customerId}
                onChange={(e) => setCallForm((f) => ({ ...f, customerId: e.target.value }))}
                style={inputStyle}
              >
                <option value="">Select a customer…</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}{c.phone ? ` · ${c.phone}` : ' · no phone'}
                  </option>
                ))}
              </select>
              {selectedCustomer && !selectedCustomer.phone && (
                <p className="mt-1 text-[12px]" style={{ color: '#B91C1C' }}>This customer has no phone number on record.</p>
              )}
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Purpose</label>
              <select
                value={callForm.callPurpose}
                onChange={(e) => setCallForm((f) => ({ ...f, callPurpose: e.target.value }))}
                style={inputStyle}
              >
                {CALL_PURPOSES.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Language</label>
              <select
                value={callForm.language}
                onChange={(e) => setCallForm((f) => ({ ...f, language: e.target.value }))}
                style={inputStyle}
              >
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCallModal(false)}
                className="px-4 py-2 rounded-xl text-[13px] font-semibold"
                style={{ background: 'var(--surface)', color: 'var(--muted)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white disabled:opacity-60"
                style={{ background: ACCENT }}
              >
                <Phone size={14} /> {submitting ? 'Starting…' : 'Start Call'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showCallbackModal && (
        <Modal title="Schedule Callback" onClose={() => setShowCallbackModal(false)}>
          <form onSubmit={handleCreateCallback} className="space-y-4">
            <div>
              <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Customer</label>
              <select
                value={callbackForm.customerId}
                onChange={(e) => setCallbackForm((f) => ({ ...f, customerId: e.target.value }))}
                style={inputStyle}
              >
                <option value="">Select a customer…</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Date</label>
                <input
                  type="date"
                  value={callbackForm.scheduledDate}
                  onChange={(e) => setCallbackForm((f) => ({ ...f, scheduledDate: e.target.value }))}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Time</label>
                <input
                  type="time"
                  value={callbackForm.scheduledTime}
                  onChange={(e) => setCallbackForm((f) => ({ ...f, scheduledTime: e.target.value }))}
                  style={inputStyle}
                />
              </div>
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Notes</label>
              <textarea
                value={callbackForm.notes}
                onChange={(e) => setCallbackForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
                style={{ ...inputStyle, resize: 'vertical' }}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCallbackModal(false)}
                className="px-4 py-2 rounded-xl text-[13px] font-semibold"
                style={{ background: 'var(--surface)', color: 'var(--muted)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white disabled:opacity-60"
                style={{ background: ACCENT }}
              >
                <CalendarClock size={14} /> {submitting ? 'Saving…' : 'Schedule'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
