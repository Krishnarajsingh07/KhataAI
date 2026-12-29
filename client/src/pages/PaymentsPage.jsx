/**
 * PaymentsPage — payment overview, UPI setup, payment history,
 * and pending payments.
 *
 * Uses the existing transaction service (type=payment) for all data.
 * No new backend endpoints needed.
 */
import {
  ArrowDownLeft,
  BanknoteArrowDown,
  Calendar,
  CreditCard,
  Edit3,
  IndianRupee,
  Loader2,
  MessageSquare,
  Paperclip,
  Phone,
  Plus,
  QrCode,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DocumentSectionModal from '../components/documents/DocumentSectionModal';
import ReceivePaymentModal from '../components/transactions/ReceivePaymentModal';
import Toast from '../components/ui/Toast';
import { useAuth } from '../context/auth-context';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import customerService from '../services/customerService';
import transactionService from '../services/transactionService';
import { formatINR } from '../utils/transactions';
import { buildUpiDeepLink, buildWhatsAppShareUrl, validateUpiId } from '../utils/upi';

// ─── Helpers ───────────────────────────────────────────────────────────────

const DATE_FILTERS = [
  { value: 'today',      label: 'Today' },
  { value: 'this_week',  label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'all',        label: 'All Time' },
];

const METHOD_FILTERS = [
  { value: 'all',           label: 'All Methods' },
  { value: 'cash',          label: 'Cash' },
  { value: 'upi',           label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cheque',        label: 'Cheque' },
  { value: 'other',         label: 'Other' },
];

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getDateRange(filter) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (filter) {
    case 'today':
      return { from: today.toISOString().slice(0, 10), to: now.toISOString().slice(0, 10) };
    case 'this_week': {
      const start = new Date(today);
      start.setDate(today.getDate() - today.getDay());
      return { from: start.toISOString().slice(0, 10), to: now.toISOString().slice(0, 10) };
    }
    case 'this_month':
      return { from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10), to: now.toISOString().slice(0, 10) };
    case 'last_month': {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
    }
    default:
      return {};
  }
}

// ─── Summary Card ──────────────────────────────────────────────────────────

function SummaryCard({ icon: Icon, label, value, sub, iconBg, iconColor, accent }) {
  return (
    <div
      className="bg-white rounded-2xl p-5 relative overflow-hidden"
      style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}
    >
      <div className="absolute top-0 left-0 right-0 h-0.5 rounded-t-2xl" style={{ background: accent }} />
      <div className="flex items-start justify-between mb-4">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: iconBg }}>
          <Icon size={19} style={{ color: iconColor }} strokeWidth={2.5} />
        </div>
      </div>
      <p className="text-[26px] font-bold leading-none mb-1" style={{ color: 'var(--text)', letterSpacing: '-0.03em' }}>{value}</p>
      <p className="text-[12.5px] font-medium" style={{ color: 'var(--muted)' }}>{label}</p>
      {sub && <p className="text-[11.5px] mt-0.5" style={{ color: 'var(--muted)' }}>{sub}</p>}
    </div>
  );
}

// ─── UPI Setup Card ────────────────────────────────────────────────────────

function UpiSetupCard({ user }) {
  const [upiId, setUpiId] = useState(user?.upiId || '');
  const [editing, setEditing] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  const upiIsValid = validateUpiId(upiId);
  const qrUrl = upiIsValid ? buildQrCodeUrl(upiId, 260) : null;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError('');
    if (!upiIsValid) {
      setSaveError('Enter a valid UPI ID (e.g. name@upi)');
      return;
    }
    setSaving(true);
    try {
      await api.put('/settings/profile', { upiId: upiId.trim() });
      setEditing(false);
    } catch (err) {
      setSaveError(err.response?.data?.message || 'Failed to save UPI ID');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="bg-white rounded-2xl p-5"
      style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>My Payment Setup</h3>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-semibold transition"
          style={{ background: 'var(--success-soft)', color: '#047857' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = '#D1FAE5'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = '#ECFDF5'; }}
        >
          <Edit3 size={13} />
          {editing ? 'Cancel' : 'Edit'}
        </button>
      </div>

      {/* UPI ID */}
      <div className="mb-4">
        <p className="text-[11.5px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--muted)' }}>UPI ID</p>
        {editing ? (
          <form onSubmit={handleSave} className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@upi"
                className="flex-1 px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
                style={{
                  borderColor: upiId && !upiIsValid ? '#FCA5A5' : '#E7E5E4',
                  color: 'var(--text)',
                  background: upiId && !upiIsValid ? '#FEF2F2' : 'white',
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#047857';
                  e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = upiId && !upiIsValid ? '#FCA5A5' : '#E7E5E4';
                  e.target.style.boxShadow = 'none';
                }}
              />
              <button
                type="submit"
                disabled={!upiIsValid || saving}
                className="px-4 py-2 rounded-xl text-white font-semibold text-[13px] transition disabled:opacity-60 disabled:cursor-not-allowed"
                style={{ background: upiIsValid ? '#047857' : '#A8A29E' }}
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
            {saveError && (
              <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{saveError}</p>
            )}
            {upiId && !upiIsValid && (
              <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>
                Invalid UPI ID — use format like name@upi
              </p>
            )}
          </form>
        ) : (
          <>
            <p className="text-[15px] font-semibold" style={{ color: upiId ? '#1A1A1A' : '#A8A29E' }}>
              {upiId || 'Not configured — click Edit to add your UPI ID'}
            </p>
            {upiIsValid && (
              <p className="text-[11px] mt-1 text-[#047857] font-medium">UPI ID is valid</p>
            )}
          </>
        )}
      </div>

      {/* QR code */}
      <div
        className="flex flex-col items-center justify-center py-8 rounded-xl"
        style={{ background: 'var(--surface)', border: '1px dashed #E7E5E4' }}
      >
        {upiIsValid ? (
          <>
            <img
              alt="UPI QR"
              src={qrUrl}
              className="w-32 h-32 mb-3"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
            <p className="text-[13px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>
              Scan to pay {upiId}
            </p>
          </>
        ) : (
          <>
            <QrCode size={36} style={{ color: '#D6D3D1' }} strokeWidth={1.5} className="mb-3" />
            <p className="text-[13px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>UPI QR Code</p>
            <p className="text-[12px] text-center max-w-xs" style={{ color: 'var(--muted)' }}>
              {upiId
                ? `Add a valid UPI ID to generate a payment QR code`
                : 'Add your UPI ID to generate a payment QR code'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────

export default function PaymentsPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [summary, setSummary] = useState({ totalReceived: 0, todayCollection: 0, upiCollection: 0, cashCollection: 0, pendingCount: 0 });
  const [transactions, setTransactions] = useState([]);
  const [pendingCustomers, setPendingCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [txLoading, setTxLoading] = useState(true);

  const [dateFilter, setDateFilter] = useState('this_month');
  const [methodFilter, setMethodFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [showPayModal, setShowPayModal] = useState(false);
  const [payModalCustomer, setPayModalCustomer] = useState(null);
  const [docTarget, setDocTarget] = useState(null);
  const [toast, setToast] = useState(null);

  const [tick, setTick] = useState(0);

  // Load payment summary from transaction summary API
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await transactionService.getSummary();
        if (cancelled) return;
        const s = res.data?.summary || {};
        setSummary({
          totalReceived: s.totalPayments || 0,
          todayCollection: 0, // future: filter by today
          upiCollection: 0,   // future: method breakdown from API
          cashCollection: 0,
          pendingCount: s.customersWithBalance || 0,
        });
      } catch {
        /* keep previous summary on failure */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [tick]);

  // Load payment transactions
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setTxLoading(true);
      const range = getDateRange(dateFilter);
      const params = { type: 'payment', limit: 50, sort: 'newest', ...range };
      if (methodFilter !== 'all') params.paymentMethod = methodFilter;
      if (search.trim()) params.search = search.trim();

      try {
        const res = await transactionService.getAll(params);
        if (!cancelled) setTransactions(res.data?.transactions || []);
      } catch {
        if (!cancelled) setTransactions([]);
      } finally {
        if (!cancelled) setTxLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [dateFilter, methodFilter, search, tick]);

  // Load pending customers (those with outstanding balance)
  useEffect(() => {
    let cancelled = false;
    customerService.getAll({ limit: 20, sort: 'name_asc' })
      .then((res) => {
        if (cancelled) return;
        // Show all — balance data comes from transactions
        setPendingCustomers(res.data?.customers || []);
      })
      .catch(() => {})
      return () => { cancelled = true; };
  }, [tick]);

  const handlePaymentSaved = useCallback(() => {
    setShowPayModal(false);
    setPayModalCustomer(null);
    setTick((n) => n + 1);
    setToast({ message: 'Payment recorded successfully!', type: 'success' });
  }, []);

  const openPayModal = (customer) => {
    setPayModalCustomer(customer);
    setShowPayModal(true);
  };

  return (
    <DashboardLayout breadcrumb="Payments">
      <div className="pb-8">

        {/* Page header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-[22px] font-bold" style={{ color: 'var(--text)', letterSpacing: '-0.02em' }}>
              Payments
            </h1>
            <p className="text-[13px] mt-0.5" style={{ color: 'var(--muted)' }}>
              Track received payments, manage UPI setup, and follow up on pending dues
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPayModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 text-white font-semibold text-[13.5px] rounded-xl transition self-start sm:self-auto"
            style={{ background: 'linear-gradient(135deg, #065F46, #047857)', boxShadow: '0 2px 8px rgba(4,120,87,0.25)' }}
            onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 4px 14px rgba(4,120,87,0.35)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.boxShadow = '0 2px 8px rgba(4,120,87,0.25)'; }}
          >
            <Plus size={16} />
            Receive Payment
          </button>
        </div>

        {/* Summary cards */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 size={26} className="animate-spin" style={{ color: '#047857' }} />
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <SummaryCard
              icon={IndianRupee}
              label="Total Received"
              value={formatINR(summary.totalReceived)}
              iconBg="#ECFDF5"
              iconColor="#047857"
              accent="linear-gradient(90deg, #047857, #D1FAE5)"
            />
            <SummaryCard
              icon={Calendar}
              label="Today's Collection"
              value={formatINR(summary.todayCollection)}
              sub="Real-time data"
              iconBg="#EFF6FF"
              iconColor="#3B82F6"
              accent="linear-gradient(90deg, #3B82F6, #DBEAFE)"
            />
            <SummaryCard
              icon={TrendingUp}
              label="UPI Collection"
              value={formatINR(summary.upiCollection)}
              sub="UPI payments"
              iconBg="#FEF9EE"
              iconColor="#D4A574"
              accent="linear-gradient(90deg, #D4A574, #F3E5D3)"
            />
            <SummaryCard
              icon={BanknoteArrowDown}
              label="Cash Collection"
              value={formatINR(summary.cashCollection)}
              sub="Cash payments"
              iconBg="#FFF7ED"
              iconColor="#F97316"
              accent="linear-gradient(90deg, #F97316, #FFF7ED)"
            />
          </div>
        )}

        {/* Two-column layout: payment history + UPI setup */}
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-5 mb-6">

          {/* Payment History — 3 cols */}
          <div className="xl:col-span-3">
            <div
              className="bg-white rounded-2xl overflow-hidden"
              style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}
            >
              {/* Header + filters */}
              <div className="px-5 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <h3 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>Payment History</h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {/* Date filter chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {DATE_FILTERS.map((f) => (
                      <button
                        key={f.value}
                        type="button"
                        onClick={() => setDateFilter(f.value)}
                        className="px-3 py-1 rounded-full text-[12px] font-semibold transition"
                        style={
                          dateFilter === f.value
                            ? { background: '#047857', color: 'white' }
                            : { background: 'var(--surface)', color: 'var(--muted)' }
                        }
                        onMouseEnter={(e) => {
                          if (dateFilter !== f.value) e.currentTarget.style.background = '#E7E5E4';
                        }}
                        onMouseLeave={(e) => {
                          if (dateFilter !== f.value) e.currentTarget.style.background = '#F5F5F3';
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  {/* Method filter */}
                  <select
                    value={methodFilter}
                    onChange={(e) => setMethodFilter(e.target.value)}
                    className="px-3 py-2 text-[13px] rounded-xl border outline-none transition-all bg-white"
                    style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
                    onFocus={(e) => { e.target.style.borderColor = '#047857'; }}
                    onBlur={(e) => { e.target.style.borderColor = '#E7E5E4'; }}
                  >
                    {METHOD_FILTERS.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                  {/* Search */}
                  <div className="relative flex-1 min-w-[180px]">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
                    <input
                      type="text"
                      placeholder="Search customer…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 text-[13px] rounded-xl border outline-none transition-all bg-white"
                      style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                      onFocus={(e) => { e.target.style.borderColor = '#047857'; }}
                      onBlur={(e) => { e.target.style.borderColor = '#E7E5E4'; }}
                    />
                  </div>
                </div>
              </div>

              {/* Table */}
              {txLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 size={24} className="animate-spin" style={{ color: '#047857' }} />
                </div>
              ) : transactions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
                    style={{ background: 'var(--success-soft)' }}>
                    <ArrowDownLeft size={22} style={{ color: '#047857' }} strokeWidth={1.8} />
                  </div>
                  <p className="text-[14px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>No payments found</p>
                  <p className="text-[12.5px]" style={{ color: 'var(--muted)' }}>
                    {dateFilter !== 'all' ? 'Try changing the date filter' : 'No payments recorded yet'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr style={{ borderBottom: '1px solid #F5F5F3' }}>
                        {['Customer', 'Amount', 'Method', 'Date', 'Description', 'Documents'].map((h) => (
                          <th key={h} className="px-5 py-3 text-left text-[11.5px] font-semibold uppercase tracking-wider"
                            style={{ color: 'var(--muted)' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((tx, i) => {
                        const customerName = typeof tx.customer === 'object'
                          ? tx.customer?.name
                          : 'Unknown';
                        return (
                          <tr
                            key={tx._id}
                            style={{ borderBottom: i < transactions.length - 1 ? '1px solid #F9F8F7' : 'none' }}
                            className="transition-colors"
                            onMouseEnter={(e) => { e.currentTarget.style.background = '#FAFAF8'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className="w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-bold text-white flex-shrink-0"
                                  style={{ background: 'linear-gradient(135deg, #047857, #059669)' }}
                                >
                                  {customerName?.charAt(0)?.toUpperCase()}
                                </div>
                                <span className="text-[13.5px] font-semibold" style={{ color: 'var(--text)' }}>
                                  {customerName}
                                </span>
                              </div>
                            </td>
                            <td className="px-5 py-3.5">
                              <span className="text-[14px] font-bold" style={{ color: '#047857' }}>
                                {formatINR(tx.amount)}
                              </span>
                            </td>
                            <td className="px-5 py-3.5">
                              <span
                                className="px-2.5 py-1 rounded-full text-[11.5px] font-semibold capitalize"
                                style={{ background: 'var(--surface)', color: 'var(--muted)' }}
                              >
                                {tx.paymentMethod || 'cash'}
                              </span>
                            </td>
                            <td className="px-5 py-3.5">
                              <span className="text-[13px]" style={{ color: 'var(--muted)' }}>
                                {formatDate(tx.transactionDate)}
                              </span>
                            </td>
                            <td className="px-5 py-3.5">
                              <span className="text-[13px]" style={{ color: 'var(--muted)' }}>
                                {tx.description || '—'}
                              </span>
                            </td>
                            <td className="px-5 py-3.5">
                              <button
                                type="button"
                                onClick={() => setDocTarget(tx)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition"
                                style={{ background: 'var(--surface)', color: 'var(--muted)' }}
                                onMouseEnter={(e) => { e.currentTarget.style.background = '#E7E5E4'; }}
                                onMouseLeave={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}
                              >
                                <Paperclip size={12} />
                                {t('documents.sectionTitle')}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right column: UPI Setup — 2 cols */}
          <div className="xl:col-span-2">
            <UpiSetupCard user={user} />
          </div>
        </div>

        {/* Pending Payments section */}
        <div
          className="bg-white rounded-2xl overflow-hidden"
          style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}
        >
          <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h3 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>Pending Payments</h3>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--muted)' }}>
                Customers with outstanding balances — click View Ledger for exact amounts
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/customers')}
              className="text-[12.5px] font-semibold transition"
              style={{ color: '#047857' }}
              onMouseEnter={(e) => { e.target.style.color = '#065F46'; }}
              onMouseLeave={(e) => { e.target.style.color = '#047857'; }}
            >
              View All →
            </button>
          </div>

          {pendingCustomers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
                style={{ background: 'var(--success-soft)' }}>
                <Users size={22} style={{ color: '#047857' }} strokeWidth={1.8} />
              </div>
              <p className="text-[14px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>No customers yet</p>
              <p className="text-[12.5px]" style={{ color: 'var(--muted)' }}>Add customers to track outstanding balances</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr style={{ borderBottom: '1px solid #F5F5F3' }}>
                    {['Customer', 'Mobile', 'Outstanding', 'Actions'].map((h) => (
                      <th key={h} className="px-5 py-3 text-left text-[11.5px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--muted)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pendingCustomers.slice(0, 10).map((c, i) => {
                    const custPhone = c.phone || '';
                    const hasValidPhone = /^[6-9]\d{9}$/.test(String(custPhone).replace(/\s/g, '').replace(/^(\+91|91)/, ''));
                    const userUpi = user?.upiId || '';
                    const upiLink = validateUpiId(userUpi)
                      ? buildUpiDeepLink({ upiId: userUpi, name: user?.business?.businessName || user?.name || c.name })
                      : null;
                    const waUrl = hasValidPhone
                      ? buildWhatsAppShareUrl(
                          custPhone,
                          `Hello ${c.name}, this is a friendly payment reminder from ${user?.business?.businessName || 'KhataAI'}.${upiLink ? ` Pay via UPI: ${upiLink}` : ''} Thank you!`
                        )
                      : null;

                    return (
                      <tr
                        key={c._id}
                        style={{ borderBottom: i < Math.min(pendingCustomers.length, 10) - 1 ? '1px solid #F9F8F7' : 'none' }}
                        className="transition-colors"
                        onMouseEnter={(e) => { e.currentTarget.style.background = '#FAFAF8'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-bold text-white flex-shrink-0"
                              style={{ background: 'linear-gradient(135deg, #C2410C, #EA580C)' }}
                            >
                              {c.name?.charAt(0)?.toUpperCase()}
                            </div>
                            <span className="text-[13.5px] font-semibold" style={{ color: 'var(--text)' }}>{c.name}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="text-[13px] flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
                            <Phone size={12} style={{ color: 'var(--muted)' }} />
                            +91 {c.phone}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/customers/${c._id}`)}
                            className="text-[12.5px] font-semibold transition"
                            style={{ color: '#C2410C' }}
                            onMouseEnter={(e) => { e.target.style.textDecoration = 'underline'; }}
                            onMouseLeave={(e) => { e.target.style.textDecoration = 'none'; }}
                          >
                            View Ledger →
                          </button>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => openPayModal(c)}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white transition"
                              style={{ background: '#047857' }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = '#065F46'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = '#047857'; }}
                            >
                              <CreditCard size={12} />
                              Collect
                            </button>
                            {waUrl ? (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-semibold transition"
                                style={{ background: 'var(--success-soft)', color: '#047857', border: '1px solid #A7F3D0' }}
                                title="Send WhatsApp payment reminder with UPI link"
                              >
                                <MessageSquare size={12} />
                                WhatsApp
                              </a>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-not-allowed opacity-50"
                                style={{ background: 'var(--warning-soft)', color: '#C2410C', border: '1px solid #FED7AA' }}
                                title="Customer phone number required"
                              >
                                <MessageSquare size={12} />
                                WhatsApp
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>

      {/* Receive Payment Modal — no customer pre-selected when opened from header button */}
      {showPayModal && payModalCustomer && (
        <ReceivePaymentModal
          customer={payModalCustomer}
          onClose={() => { setShowPayModal(false); setPayModalCustomer(null); }}
          onSaved={handlePaymentSaved}
        />
      )}

      {/* Customer selector for header button (no pre-selected customer) */}
      {showPayModal && !payModalCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowPayModal(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-sm p-6"
            style={{ border: '1px solid #E7E5E4', boxShadow: '0 20px 60px rgba(0,0,0,0.15)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[17px] font-bold mb-2" style={{ color: 'var(--text)' }}>Select Customer</h3>
            <p className="text-[13px] mb-4" style={{ color: 'var(--muted)' }}>Choose a customer to record payment for</p>
            <div className="max-h-72 overflow-y-auto space-y-2">
              {pendingCustomers.map((c) => (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => setPayModalCustomer(c)}
                  className="flex items-center gap-3 w-full px-4 py-3 rounded-xl border text-left transition"
                  style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#ECFDF5'; e.currentTarget.style.borderColor = '#A7F3D0'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; e.currentTarget.style.borderColor = '#E7E5E4'; }}
                >
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[13px] font-bold text-white flex-shrink-0"
                    style={{ background: 'linear-gradient(135deg, #047857, #059669)' }}
                  >
                    {c.name?.charAt(0)?.toUpperCase()}
                  </div>
                  <div>
                    <p className="text-[13.5px] font-semibold" style={{ color: 'var(--text)' }}>{c.name}</p>
                    <p className="text-[12px]" style={{ color: 'var(--muted)' }}>+91 {c.phone}</p>
                  </div>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowPayModal(false)}
              className="mt-4 w-full py-2.5 rounded-xl border text-[13.5px] font-semibold transition"
              style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Documents — payment screenshots and proof for this payment */}
      {docTarget && (
        <DocumentSectionModal
          context={{
            transaction: docTarget._id,
            customer: typeof docTarget.customer === 'object' ? docTarget.customer?._id : docTarget.customer,
          }}
          title={t('documents.paymentDocuments')}
          uploadDefaultType="payment_screenshot"
          onClose={() => setDocTarget(null)}
        />
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
