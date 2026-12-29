import { useEffect, useMemo, useState } from 'react';
import { Ban, Check, Plus, RefreshCw, Search, StickyNote, X } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import Toast from '../components/ui/Toast';
import paymentPromiseService from '../services/paymentPromiseService';
import customerService from '../services/customerService';

const ACCENT = '#064E3B';

const PROMISE_STATUS_TONES = {
  pending: { bg: '#FEF3C7', color: '#92400E' },
  confirmed: { bg: '#EFF6FF', color: '#1D4ED8' },
  partially_paid: { bg: '#EEF2FF', color: '#4338CA' },
  paid: { bg: '#ECFDF5', color: '#047857' },
  overdue: { bg: '#FEF2F2', color: '#B91C1C' },
  cancelled: { bg: '#F3F4F6', color: '#6B7280' },
};

const OPEN_STATUSES = ['pending', 'confirmed', 'partially_paid', 'overdue'];

const inr = (value) =>
  `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const fmtDate = (value) =>
  value ? new Date(value).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—';

const StatusBadge = ({ status }) => {
  const tone = PROMISE_STATUS_TONES[status] || { bg: '#F3F4F6', color: '#374151' };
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

const inputStyle = {
  width: '100%',
  padding: '9px 12px',
  borderRadius: 10,
  border: '1px solid #E7E5E4',
  fontSize: 13.5,
  color: '#1F2937',
  background: 'var(--surface)',
};

export default function PaymentPromisesDashboard() {
  const [promises, setPromises] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [summary, setSummary] = useState(null);

  const [filterStatus, setFilterStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [customers, setCustomers] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedOutstanding, setSelectedOutstanding] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [form, setForm] = useState({
    customerId: '',
    promisedAmount: '',
    promisedDate: '',
    customerResponse: '',
  });

  // Phase 5 — follow-up notes on a promise
  const [notesFor, setNotesFor] = useState(null);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const notify = (type, message) => setToast({ type, message });

  const reload = () => {
    setIsLoading(true);
    setRefreshTick((tick) => tick + 1);
  };

  useEffect(() => {
    let cancelled = false;
    paymentPromiseService
      .getSummary()
      .then((res) => {
        if (cancelled) return;
        setSummary(res.data?.counts || null);
      })
      .catch(() => {
        if (cancelled) return;
        setSummary(null);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  useEffect(() => {
    let cancelled = false;
    paymentPromiseService
      .getAll({ page: 1, limit: 50, status: filterStatus || undefined })
      .then((res) => {
        if (cancelled) return;
        setPromises(res.data.promises || []);
        setError('');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.response?.data?.message || 'Failed to load payment promises.');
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
    if (!showModal) return undefined;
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
  }, [showModal]);

  const handleSelectCustomer = async (customerId) => {
    setForm((f) => ({ ...f, customerId }));
    setSelectedOutstanding(null);
    if (!customerId) return;
    try {
      const res = await customerService.getById(customerId);
      const customer = res.data?.customer || res.data;
      setSelectedOutstanding(Number(customer?.outstandingBalance) || 0);
    } catch {
      setSelectedOutstanding(0);
    }
  };

  const filteredPromises = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return promises;
    return promises.filter((p) =>
      `${p.customerName || ''} ${p.customerPhone || ''}`.toLowerCase().includes(q)
    );
  }, [promises, searchQuery]);

  const kpis = useMemo(
    () => ({
      total: promises.length,
      pending: promises.filter((p) => ['pending', 'confirmed'].includes(p.status)).length,
      paid: promises.filter((p) => p.status === 'paid').length,
      overdue: promises.filter((p) => p.status === 'overdue').length,
    }),
    [promises]
  );

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.customerId || !form.promisedAmount || !form.promisedDate) {
      return notify('error', 'Customer, promised amount and promised date are required.');
    }
    setSubmitting(true);
    try {
      const res = await paymentPromiseService.create({
        customerId: form.customerId,
        outstandingAmount: selectedOutstanding || 0,
        promisedAmount: Number(form.promisedAmount),
        promisedDate: form.promisedDate,
        customerResponse: form.customerResponse,
      });
      if (res.data.success) {
        setShowModal(false);
        setForm({ customerId: '', promisedAmount: '', promisedDate: '', customerResponse: '' });
        setSelectedOutstanding(null);
        notify('success', 'Payment promise created.');
        reload();
      } else {
        notify('error', res.data.message || 'Could not create the promise.');
      }
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not create the promise.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (id, status) => {
    try {
      await paymentPromiseService.update(id, { status });
      notify('success', `Promise marked ${status.replace(/_/g, ' ')}.`);
      reload();
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not update the promise.');
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!notesFor || !noteText.trim()) {
      return notify('error', 'Enter a follow-up note first.');
    }
    setSavingNote(true);
    try {
      const res = await paymentPromiseService.addNote(notesFor._id, noteText.trim());
      const updated = res.data?.promise;
      if (updated) {
        setNotesFor(updated);
        setPromises((list) => list.map((p) => (p._id === updated._id ? { ...p, ...updated } : p)));
      }
      setNoteText('');
      notify('success', 'Follow-up note added.');
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not add the note.');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <DashboardLayout breadcrumb="Payment Promises">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-bold" style={{ color: 'var(--text)' }}>Payment Promises</h1>
            <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
              Track payment commitments made by customers and follow up on due promises.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white transition"
              style={{ background: ACCENT }}
            >
              <Plus size={15} /> New Promise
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
            { label: 'Total Promises', value: kpis.total },
            { label: 'Pending / Confirmed', value: kpis.pending },
            { label: 'Paid', value: kpis.paid },
            { label: 'Overdue', value: kpis.overdue },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-2xl bg-white p-4" style={{ border: '1px solid #EDEBE8' }}>
              <p className="text-[12px] font-medium" style={{ color: 'var(--muted)' }}>{kpi.label}</p>
              <p className="mt-1 text-[24px] font-bold" style={{ color: 'var(--text)' }}>{kpi.value}</p>
            </div>
          ))}
        </div>

        {summary && (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: 'Upcoming', value: summary.upcoming, tone: '#1D4ED8', bg: '#EFF6FF' },
              { label: 'Missed', value: summary.missed, tone: '#B91C1C', bg: '#FEF2F2' },
              { label: 'Fulfilled', value: summary.fulfilled, tone: '#047857', bg: '#ECFDF5' },
              { label: 'Pending', value: summary.pending, tone: '#92400E', bg: '#FEF3C7' },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-2xl p-4" style={{ background: kpi.bg, border: '1px solid #EDEBE8' }}>
                <p className="text-[12px] font-medium" style={{ color: kpi.tone }}>{kpi.label}</p>
                <p className="mt-1 text-[24px] font-bold" style={{ color: kpi.tone }}>{kpi.value}</p>
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="rounded-xl px-4 py-3 text-[13px]" style={{ background: 'var(--danger-soft)', color: '#B91C1C', border: '1px solid #FECACA' }}>
            {error}
          </div>
        )}

        {/* Table */}
        <section className="rounded-2xl bg-white" style={{ border: '1px solid #EDEBE8' }}>
          <div className="flex flex-wrap items-center gap-3 px-5 py-4" style={{ borderBottom: '1px solid #F0EFED' }}>
            <h2 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>All Promises</h2>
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
              <select value={filterStatus} onChange={(e) => { setIsLoading(true); setFilterStatus(e.target.value); }} style={{ ...inputStyle, width: 170 }}>
                <option value="">All statuses</option>
                {Object.keys(PROMISE_STATUS_TONES).map((s) => (
                  <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            {isLoading ? (
              <div className="px-5 py-10 text-center text-[13px]" style={{ color: 'var(--muted)' }}>Loading…</div>
            ) : filteredPromises.length === 0 ? (
              <div className="px-5 py-10 text-center text-[13px]" style={{ color: 'var(--muted)' }}>
                No payment promises yet. Use “New Promise” to record one.
              </div>
            ) : (
              <table className="w-full text-[13px]">
                <thead>
                  <tr style={{ background: 'var(--surface)', color: 'var(--muted)' }}>
                    <th className="px-5 py-3 text-left font-semibold">Customer</th>
                    <th className="px-5 py-3 text-left font-semibold">Phone</th>
                    <th className="px-5 py-3 text-right font-semibold">Outstanding</th>
                    <th className="px-5 py-3 text-right font-semibold">Promised</th>
                    <th className="px-5 py-3 text-left font-semibold">Promised On</th>
                    <th className="px-5 py-3 text-left font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPromises.map((promise) => (
                    <tr key={promise._id} style={{ borderTop: '1px solid #F0EFED' }}>
                      <td className="px-5 py-3 font-medium" style={{ color: 'var(--text)' }}>{promise.customerName || '—'}</td>
                      <td className="px-5 py-3" style={{ color: 'var(--muted)' }}>{promise.customerPhone || '—'}</td>
                      <td className="px-5 py-3 text-right" style={{ color: 'var(--muted)' }}>{inr(promise.outstandingAtCallTime)}</td>
                      <td className="px-5 py-3 text-right font-semibold" style={{ color: 'var(--text)' }}>{inr(promise.promisedAmount)}</td>
                      <td className="px-5 py-3" style={{ color: 'var(--muted)' }}>{fmtDate(promise.promisedDate)}</td>
                      <td className="px-5 py-3"><StatusBadge status={promise.status} /></td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => { setNotesFor(promise); setNoteText(''); }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-semibold"
                            style={{ color: '#4338CA', background: '#EEF2FF' }}
                          >
                            <StickyNote size={12} /> Notes
                            {Array.isArray(promise.followUpNotes) && promise.followUpNotes.length > 0 && (
                              <span className="ml-0.5 font-bold">{promise.followUpNotes.length}</span>
                            )}
                          </button>
                          {OPEN_STATUSES.includes(promise.status) ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleUpdateStatus(promise._id, 'paid')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-semibold"
                                style={{ color: '#047857', background: 'var(--success-soft)' }}
                              >
                                <Check size={12} /> Mark Paid
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateStatus(promise._id, 'cancelled')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-semibold"
                                style={{ color: '#B91C1C', background: 'var(--danger-soft)' }}
                              >
                                <Ban size={12} /> Cancel
                              </button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      {showModal && (
        <Modal title="New Payment Promise" onClose={() => setShowModal(false)}>
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Customer</label>
              <select
                value={form.customerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                style={inputStyle}
              >
                <option value="">Select a customer…</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>
                ))}
              </select>
              {selectedOutstanding !== null && (
                <p className="mt-1 text-[12px]" style={{ color: 'var(--muted)' }}>
                  Current outstanding: <strong style={{ color: 'var(--text)' }}>{inr(selectedOutstanding)}</strong>
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Promised Amount</label>
                <input
                  type="number"
                  min="1"
                  value={form.promisedAmount}
                  onChange={(e) => setForm((f) => ({ ...f, promisedAmount: e.target.value }))}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Promised Date</label>
                <input
                  type="date"
                  value={form.promisedDate}
                  onChange={(e) => setForm((f) => ({ ...f, promisedDate: e.target.value }))}
                  style={inputStyle}
                />
              </div>
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Customer Response (optional)</label>
              <textarea
                value={form.customerResponse}
                onChange={(e) => setForm((f) => ({ ...f, customerResponse: e.target.value }))}
                rows={2}
                style={{ ...inputStyle, resize: 'vertical' }}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowModal(false)}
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
                <Plus size={14} /> {submitting ? 'Saving…' : 'Create Promise'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {notesFor && (
        <Modal
          title={`Follow-up Notes · ${notesFor.customerName || 'Customer'}`}
          onClose={() => { setNotesFor(null); setNoteText(''); }}
        >
          <div className="space-y-4">
            <div className="max-h-56 overflow-y-auto space-y-2">
              {Array.isArray(notesFor.followUpNotes) && notesFor.followUpNotes.length > 0 ? (
                notesFor.followUpNotes.map((n, index) => (
                  <div
                    key={`${n.createdAt}-${index}`}
                    className="rounded-xl px-3 py-2"
                    style={{ background: 'var(--surface)', border: '1px solid #F0EFED' }}
                  >
                    <p className="text-[13px]" style={{ color: '#1F2937' }}>{n.note}</p>
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--muted)' }}>{fmtDate(n.createdAt)}</p>
                  </div>
                ))
              ) : (
                <p className="text-[13px]" style={{ color: 'var(--muted)' }}>No follow-up notes yet.</p>
              )}
            </div>
            <form onSubmit={handleAddNote} className="space-y-3">
              <div>
                <label className="block text-[12.5px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>Add a note</label>
                <textarea
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="e.g. Customer will pay ₹2,000 by Friday."
                  style={{ ...inputStyle, resize: 'vertical' }}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => { setNotesFor(null); setNoteText(''); }}
                  className="px-4 py-2 rounded-xl text-[13px] font-semibold"
                  style={{ background: 'var(--surface)', color: 'var(--muted)' }}
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingNote}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white disabled:opacity-60"
                  style={{ background: ACCENT }}
                >
                  <Plus size={14} /> {savingNote ? 'Saving…' : 'Add Note'}
                </button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
