import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Ban,
  BellRing,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Fingerprint,
  IndianRupee,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ConfirmDeleteModal from '../components/customers/ConfirmDeleteModal';
import CustomerFormModal from '../components/customers/CustomerFormModal';
import ReminderFormModal from '../components/reminders/ReminderFormModal';
import ConfirmDeleteTransactionModal from '../components/transactions/ConfirmDeleteTransactionModal';
import TransactionFormModal from '../components/transactions/TransactionFormModal';
import Toast from '../components/ui/Toast';
import DashboardLayout from '../layouts/DashboardLayout';
import customerService from '../services/customerService';
import reminderService from '../services/reminderService';
import transactionService from '../services/transactionService';
import {
  REMINDER_CHANNEL_MAP,
  REMINDER_STATUS_META,
  buildSafeWhatsAppUrl,
  formatISTDate,
  formatISTDateTime,
} from '../utils/reminders';
import {
  PAYMENT_METHOD_MAP,
  TRANSACTION_TYPE_MAP,
  TRANSACTION_TYPE_OPTIONS,
  formatINR,
  getBalanceBadge,
} from '../utils/transactions';
import { validateEmail, validatePhone } from '../utils/validators';

const EMPTY_SUMMARY = {
  totalCredit: 0,
  totalPayments: 0,
  totalPurchases: 0,
  totalAdjustments: 0,
  outstandingBalance: 0,
  balanceStatus: 'settled',
  totalTransactions: 0,
};

const EMPTY_REMINDER_DATA = {
  upcoming: [],
  overdue: [],
  completed: [],
  cancelled: [],
  latestReminder: null,
  reminders: [],
};

function InfoRow({ icon: Icon, label, value, fallback }) {
  const display = value || fallback;
  if (!display) return null;
  const isMuted = !value;

  return (
    <div className="flex items-start gap-3 py-3.5 border-b border-[#F5F5F3] last:border-0">
      <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 bg-[#F5F5F3]">
        <Icon size={13} className="text-[#78716C]" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-widest mb-0.5 text-[#A8A29E]">{label}</p>
        <p className={`text-[14px] font-medium break-words ${isMuted ? 'text-[#A8A29E] italic' : 'text-[#1A1A1A]'}`}>
          {display}
        </p>
      </div>
    </div>
  );
}

function formatTxDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function ReminderItemRow({ r, onEdit, onComplete, onCancel }) {
  const statusMeta = REMINDER_STATUS_META[r.status] || REMINDER_STATUS_META.scheduled;
  const isActive = ['pending', 'scheduled', 'sent'].includes(r.status);

  return (
    <div className="rounded-xl border border-[#EDEBE8] bg-[#FAFAF9] p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="px-2 py-0.5 rounded-full text-[11px] font-bold border"
            style={{
              background: statusMeta.bg,
              color: statusMeta.color,
              borderColor: statusMeta.border,
            }}
          >
            {statusMeta.label}
          </span>
          {r.isOverdue && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
              Overdue {r.overdueDays}d
            </span>
          )}
          <span className="text-[11.5px] font-medium text-[#57534E]">
            {REMINDER_CHANNEL_MAP[r.channel]}
          </span>
        </div>
        <span className="text-[14px] font-bold text-[#1A1A1A]">{formatINR(r.amount)}</span>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#78716C]">
        <span>Due: {formatISTDate(r.dueDate)}</span>
        <span>Scheduled: {formatISTDateTime(r.scheduledAt)}</span>
      </div>

      {r.message && <p className="text-[12.5px] text-[#57534E] line-clamp-2">{r.message}</p>}

      {isActive && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => onComplete(r)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]"
          >
            <CheckCircle2 size={12} /> Mark Completed
          </button>
          <button
            type="button"
            onClick={() => onEdit(r)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold bg-white border border-[#E7E5E4] text-[#57534E] hover:bg-[#F5F5F3]"
          >
            <Pencil size={12} /> Edit
          </button>
          <button
            type="button"
            onClick={() => onCancel(r)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold bg-amber-50 text-amber-700 hover:bg-amber-100"
          >
            <Ban size={12} /> Cancel
          </button>
        </div>
      )}
    </div>
  );
}

export default function CustomerProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [customer, setCustomer] = useState(null);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [latestTransaction, setLatestTransaction] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [txTotal, setTxTotal] = useState(0);
  const [txTotalPages, setTxTotalPages] = useState(1);
  const [txPage, setTxPage] = useState(1);
  const [txTypeFilter, setTxTypeFilter] = useState('all');
  const [txLoading, setTxLoading] = useState(true);
  const [txTick, setTxTick] = useState(0);

  const [reminderData, setReminderData] = useState(EMPTY_REMINDER_DATA);
  const [remLoading, setRemLoading] = useState(true);
  const [remTick, setRemTick] = useState(0);
  const [showRemModal, setShowRemModal] = useState(false);
  const [editRem, setEditRem] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showEdit, setShowEdit] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const [showTxModal, setShowTxModal] = useState(false);
  const [defaultTxType, setDefaultTxType] = useState('credit');
  const [editTx, setEditTx] = useState(null);
  const [deleteTxTarget, setDeleteTxTarget] = useState(null);
  const [deleteTxLoading, setDeleteTxLoading] = useState(false);

  const [toast, setToast] = useState(null);

  // Load customer profile
  useEffect(() => {
    let cancelled = false;
    customerService
      .getById(id)
      .then((res) => {
        if (cancelled) return;
        setCustomer(res.data.customer);
        setError('');
      })
      .catch((err) => {
        if (cancelled) return;
        const status = err.response?.status;
        if (status === 404 || status === 403 || status === 400) {
          setError('Customer not found or you do not have access.');
        } else {
          setError('Failed to load customer. Please try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Load customer transactions & balance summary
  useEffect(() => {
    let cancelled = false;
    transactionService
      .getByCustomer(id, { type: txTypeFilter, page: txPage, limit: 8, sort: 'newest' })
      .then((res) => {
        if (cancelled) return;
        setTransactions(res.data.transactions || []);
        setSummary(res.data.summary || EMPTY_SUMMARY);
        setLatestTransaction(res.data.latestTransaction || null);
        setTxTotal(res.data.total ?? res.data.count ?? 0);
        setTxTotalPages(res.data.totalPages || 1);
      })
      .catch(() => {
        if (!cancelled) setTransactions([]);
      })
      .finally(() => {
        if (!cancelled) setTxLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, txTypeFilter, txPage, txTick]);

  // Load customer reminders
  useEffect(() => {
    let cancelled = false;
    reminderService
      .getByCustomer(id)
      .then((res) => {
        if (cancelled) return;
        setReminderData({
          upcoming: res.data.upcoming || [],
          overdue: res.data.overdue || [],
          completed: res.data.completed || [],
          cancelled: res.data.cancelled || [],
          latestReminder: res.data.latestReminder || null,
          reminders: res.data.reminders || [],
        });
      })
      .catch(() => {
        if (!cancelled) setReminderData(EMPTY_REMINDER_DATA);
      })
      .finally(() => {
        if (!cancelled) setRemLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, remTick, txTick]);

  const handleSaved = (updatedCustomer) => {
    setCustomer(updatedCustomer);
    setShowEdit(false);
    setRemTick((t) => t + 1);
    setToast({ message: 'Customer details updated.', type: 'success' });
  };

  const handleDelete = async () => {
    setDeleteLoading(true);
    try {
      await customerService.delete(id);
      navigate('/customers', { replace: true, state: { toast: 'Customer deleted successfully.' } });
    } catch (err) {
      setShowDelete(false);
      setToast({
        message: err.response?.data?.message || 'Failed to delete customer.',
        type: 'error',
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const openTxModal = (type) => {
    setEditTx(null);
    setDefaultTxType(type);
    setShowTxModal(true);
  };

  const handleTxSaved = (_saved, isEdit) => {
    setShowTxModal(false);
    setEditTx(null);
    if (!isEdit) setTxPage(1);
    setTxLoading(true);
    setRemLoading(true);
    setTxTick((t) => t + 1);
    setToast({
      message: isEdit ? 'Transaction updated successfully.' : 'Transaction recorded successfully.',
      type: 'success',
    });
  };

  const handleConfirmDeleteTx = async () => {
    if (!deleteTxTarget) return;
    setDeleteTxLoading(true);
    try {
      await transactionService.delete(deleteTxTarget._id);
      const deletingLastOnPage = transactions.length === 1 && txPage > 1;
      setDeleteTxTarget(null);
      if (deletingLastOnPage) setTxPage((p) => p - 1);
      setTxLoading(true);
      setRemLoading(true);
      setTxTick((t) => t + 1);
      setToast({ message: 'Transaction deleted successfully.', type: 'success' });
    } catch (err) {
      setToast({
        message: err.response?.data?.message || 'Failed to delete transaction.',
        type: 'error',
      });
    } finally {
      setDeleteTxLoading(false);
    }
  };

  const handleReminderSaved = (_saved, isEdit) => {
    setShowRemModal(false);
    setEditRem(null);
    setRemLoading(true);
    setRemTick((t) => t + 1);
    setToast({
      message: isEdit ? 'Reminder updated successfully.' : 'Reminder scheduled successfully.',
      type: 'success',
    });
  };

  const handleCompleteReminder = async (r) => {
    try {
      await reminderService.complete(r._id);
      setRemLoading(true);
      setRemTick((t) => t + 1);
      setToast({ message: 'Reminder marked as completed.', type: 'success' });
    } catch (err) {
      setToast({ message: err.response?.data?.message || 'Could not complete reminder.', type: 'error' });
    }
  };

  const handleCancelReminder = async (r) => {
    try {
      await reminderService.cancel(r._id);
      setRemLoading(true);
      setRemTick((t) => t + 1);
      setToast({ message: 'Reminder cancelled.', type: 'success' });
    } catch (err) {
      setToast({ message: err.response?.data?.message || 'Could not cancel reminder.', type: 'error' });
    }
  };

  if (loading) {
    return (
      <DashboardLayout breadcrumb="Customer Profile">
        <div className="flex items-center justify-center py-28">
          <Loader2 size={30} className="animate-spin text-[#047857]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !customer) {
    return (
      <DashboardLayout breadcrumb="Customer Profile">
        <div className="text-center py-24">
          <p className="text-[16px] font-bold mb-2 text-[#1A1A1A]">Customer not found</p>
          <p className="text-[13px] mb-5 text-[#78716C]">{error}</p>
          <button
            type="button"
            onClick={() => navigate('/customers')}
            className="text-[13.5px] font-semibold text-[#047857] hover:underline"
          >
            ← Back to Customers
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const hasPhone = validatePhone(customer.phone);
  const hasEmail = validateEmail(customer.email);
  const waUrl = hasPhone
    ? buildSafeWhatsAppUrl(
        customer.phone,
        `Namaste ${customer.name || ''}, this is a friendly reminder regarding your account with us.`
      )
    : null;

  const balanceBadge = getBalanceBadge(summary.outstandingBalance);
  const balanceHint =
    summary.outstandingBalance > 0
      ? 'Customer owes money'
      : summary.outstandingBalance < 0
        ? 'Customer has advance balance'
        : 'Account settled';

  const customerWithBalance = {
    ...customer,
    outstandingBalance: summary.outstandingBalance,
  };

  return (
    <DashboardLayout breadcrumb={customer.name}>
      {/* Top action bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <button
          type="button"
          onClick={() => navigate('/customers')}
          className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[#78716C] hover:text-[#047857] transition self-start"
        >
          <ArrowLeft size={16} />
          Back to Customers
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={summary.outstandingBalance <= 0}
            title={
              summary.outstandingBalance <= 0
                ? 'Customer has no outstanding balance'
                : 'Schedule a payment reminder'
            }
            onClick={() => {
              setEditRem(null);
              setShowRemModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold bg-[#EEF2FF] text-[#3730A3] border border-[#C7D2FE] hover:bg-[#E0E7FF] transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <BellRing size={15} />
            Create Reminder
          </button>
          <button
            type="button"
            onClick={() => openTxModal('credit')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] hover:bg-[#FFEDD5] transition cursor-pointer"
          >
            <ArrowUpRight size={15} />
            Add Credit
          </button>
          <button
            type="button"
            onClick={() => openTxModal('payment')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold text-white shadow-xs hover:brightness-105 transition cursor-pointer"
            style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
          >
            <ArrowDownLeft size={15} />
            Receive Payment
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Left column */}
        <div className="xl:col-span-2 space-y-5">
          {/* Profile card */}
          <div className="bg-white rounded-2xl p-6 border border-[#EDEBE8] shadow-xs">
            <div className="flex items-start justify-between gap-3 mb-5">
              <div className="flex items-center gap-4 min-w-0">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-bold text-[22px] flex-shrink-0"
                  style={{ background: 'linear-gradient(135deg, #047857, #D4A574)' }}
                >
                  {customer.name?.charAt(0)?.toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="text-[20px] font-bold text-[#1A1A1A] tracking-tight truncate">
                    {customer.name}
                  </h2>
                  <p className="text-[12.5px] mt-0.5 text-[#78716C]">
                    Customer since{' '}
                    {new Date(customer.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setShowEdit(true)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] transition"
                  title="Edit customer"
                  aria-label="Edit customer"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowDelete(true)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-red-50 text-red-600 hover:bg-red-100 transition"
                  title="Delete customer"
                  aria-label="Delete customer"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            {/* Validated Contact Actions */}
            <div className="space-y-2 mb-5 pb-5 border-b border-[#F5F5F3]">
              <div className="flex flex-wrap gap-2">
                {hasPhone ? (
                  <a
                    href={`tel:+91${customer.phone}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] transition"
                  >
                    <Phone size={13} />
                    Call Customer
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    title="Phone number not available."
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#F5F5F4] text-[#A8A29E] cursor-not-allowed"
                  >
                    <Phone size={13} />
                    Phone number not available
                  </button>
                )}

                {waUrl ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#F5F5F3] text-[#1A1A1A] hover:bg-[#E7E5E4] transition"
                  >
                    <MessageCircle size={13} className="text-[#047857]" />
                    WhatsApp Customer
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    title="Phone number not available."
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#F5F5F4] text-[#A8A29E] cursor-not-allowed"
                  >
                    <MessageCircle size={13} />
                    WhatsApp unavailable
                  </button>
                )}

                {hasEmail ? (
                  <a
                    href={`mailto:${customer.email}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#F5F5F3] text-[#1A1A1A] hover:bg-[#E7E5E4] transition"
                  >
                    <Mail size={13} className="text-[#57534E]" />
                    Email Customer
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    title="Email not available."
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#F5F5F4] text-[#A8A29E] cursor-not-allowed"
                  >
                    <Mail size={13} />
                    Email not available
                  </button>
                )}
              </div>
            </div>

            {/* Complete Customer Fields */}
            <div>
              <InfoRow
                icon={Phone}
                label="Phone Number"
                value={hasPhone ? `+91 ${customer.phone}` : ''}
                fallback="Phone number not available."
              />
              <InfoRow
                icon={Mail}
                label="Email"
                value={hasEmail ? customer.email : ''}
                fallback="Email not available."
              />
              <InfoRow icon={MapPin} label="Address" value={customer.address} fallback="Not provided" />
              <InfoRow icon={MessageSquare} label="Notes" value={customer.notes} fallback="No notes added" />
              <InfoRow
                icon={Calendar}
                label="Created Date"
                value={new Date(customer.createdAt).toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              />
              {customer.owner && (
                <InfoRow icon={Fingerprint} label="Owner ID" value={String(customer.owner)} />
              )}
            </div>
          </div>

          {/* Account summary */}
          <div className="bg-white rounded-2xl p-6 border border-[#EDEBE8] shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-[14.5px] font-bold text-[#1A1A1A]">Account Summary</h3>
              <span
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border"
                style={{
                  background: balanceBadge.bg,
                  color: balanceBadge.color,
                  borderColor: balanceBadge.border,
                }}
              >
                {balanceHint}
              </span>
            </div>

            <div className="space-y-3">
              <div
                className="flex items-center justify-between p-3.5 rounded-xl border"
                style={{
                  background: balanceBadge.bg,
                  borderColor: balanceBadge.border,
                }}
              >
                <div className="flex items-center gap-2.5">
                  <TrendingDown size={15} style={{ color: balanceBadge.color }} />
                  <span className="text-[12.5px] font-semibold text-[#57534E]">Outstanding Balance</span>
                </div>
                <span className="text-[18px] font-bold" style={{ color: balanceBadge.color }}>
                  {formatINR(summary.outstandingBalance)}
                </span>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#FFF7ED]">
                <div className="flex items-center gap-2.5">
                  <IndianRupee size={15} className="text-[#C2410C]" />
                  <span className="text-[12.5px] font-semibold text-[#57534E]">Total Credit</span>
                </div>
                <span className="text-[16px] font-bold text-[#C2410C]">
                  {formatINR(summary.totalCredit)}
                </span>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#ECFDF5]">
                <div className="flex items-center gap-2.5">
                  <TrendingUp size={15} className="text-[#047857]" />
                  <span className="text-[12.5px] font-semibold text-[#57534E]">Total Payments</span>
                </div>
                <span className="text-[16px] font-bold text-[#047857]">
                  {formatINR(summary.totalPayments)}
                </span>
              </div>
            </div>

            <p className="text-[11.5px] mt-3.5 text-[#78716C]">
              Calculated from {summary.totalTransactions} transaction
              {summary.totalTransactions === 1 ? '' : 's'} (Credit − Payments)
            </p>
          </div>

          {/* Latest transaction card */}
          <div className="bg-white rounded-2xl p-6 border border-[#EDEBE8] shadow-xs">
            <h3 className="text-[14.5px] font-bold text-[#1A1A1A] mb-3">Latest Transaction</h3>
            {latestTransaction ? (
              (() => {
                const meta = TRANSACTION_TYPE_MAP[latestTransaction.type] || TRANSACTION_TYPE_MAP.credit;
                return (
                  <div className="rounded-xl border border-[#EDEBE8] bg-[#FAFAF9] p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                        style={{
                          background: meta.badgeBg,
                          color: meta.badgeText,
                          borderColor: meta.badgeBorder,
                        }}
                      >
                        {meta.label}
                      </span>
                      <span className="text-[16px] font-bold" style={{ color: meta.badgeText }}>
                        {meta.amountPrefix}
                        {formatINR(latestTransaction.amount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[12px] text-[#78716C]">
                      <span>{formatTxDate(latestTransaction.transactionDate)}</span>
                      <span>
                        {PAYMENT_METHOD_MAP[latestTransaction.paymentMethod] ||
                          latestTransaction.paymentMethod}
                      </span>
                    </div>
                    {(latestTransaction.description || latestTransaction.notes) && (
                      <p className="text-[12.5px] text-[#57534E] pt-1 border-t border-[#EDEBE8]">
                        {latestTransaction.description || latestTransaction.notes}
                      </p>
                    )}
                  </div>
                );
              })()
            ) : (
              <p className="text-[13px] text-[#A8A29E]">No transactions recorded for this customer yet.</p>
            )}
          </div>
        </div>

        {/* Right column — Reminders + Complete Transaction History */}
        <div className="xl:col-span-3 space-y-6">
          {/* Dedicated Customer Reminders Section */}
          <div className="bg-white rounded-2xl overflow-hidden border border-[#EDEBE8] shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#F5F5F3]">
              <div>
                <h3 className="text-[15.5px] font-bold text-[#1A1A1A] flex items-center gap-2">
                  <BellRing size={16} className="text-[#047857]" />
                  Payment Reminders
                </h3>
                <p className="text-[12px] mt-0.5 text-[#78716C]">
                  {reminderData.latestReminder
                    ? `Latest status: ${(REMINDER_STATUS_META[reminderData.latestReminder.status]?.label || reminderData.latestReminder.status)}`
                    : 'No reminders scheduled yet'}
                </p>
              </div>
              <button
                type="button"
                disabled={summary.outstandingBalance <= 0}
                title={
                  summary.outstandingBalance <= 0
                    ? 'Cannot create a payment reminder when outstanding balance is ₹0'
                    : undefined
                }
                onClick={() => {
                  setEditRem(null);
                  setShowRemModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus size={14} /> Create Reminder
              </button>
            </div>

            {remLoading ? (
              <div className="py-12 flex items-center justify-center">
                <Loader2 size={22} className="animate-spin text-[#047857]" />
              </div>
            ) : (
              <div className="p-5 space-y-4">
                {summary.outstandingBalance <= 0 && (
                  <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[12.5px] text-[#065F46]">
                    <CheckCircle2 size={15} />
                    <span>Account settled (₹0 outstanding). New payment reminders are disabled.</span>
                  </div>
                )}

                {reminderData.overdue.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11.5px] font-bold uppercase tracking-wider text-red-700 flex items-center gap-1.5">
                      <AlertCircle size={13} /> Overdue Reminders ({reminderData.overdue.length})
                    </p>
                    <div className="space-y-2">
                      {reminderData.overdue.map((r) => (
                        <ReminderItemRow
                          key={r._id}
                          r={r}
                          onEdit={(item) => {
                            setEditRem(item);
                            setShowRemModal(true);
                          }}
                          onComplete={handleCompleteReminder}
                          onCancel={handleCancelReminder}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {reminderData.upcoming.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11.5px] font-bold uppercase tracking-wider text-[#3730A3]">
                      Upcoming &amp; Today Reminders ({reminderData.upcoming.length})
                    </p>
                    <div className="space-y-2">
                      {reminderData.upcoming.map((r) => (
                        <ReminderItemRow
                          key={r._id}
                          r={r}
                          onEdit={(item) => {
                            setEditRem(item);
                            setShowRemModal(true);
                          }}
                          onComplete={handleCompleteReminder}
                          onCancel={handleCancelReminder}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {reminderData.completed.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11.5px] font-bold uppercase tracking-wider text-[#047857]">
                      Completed Reminder History ({reminderData.completed.length})
                    </p>
                    <div className="space-y-2">
                      {reminderData.completed.slice(0, 3).map((r) => (
                        <ReminderItemRow
                          key={r._id}
                          r={r}
                          onEdit={() => {}}
                          onComplete={() => {}}
                          onCancel={() => {}}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {reminderData.reminders.length === 0 && (
                  <p className="text-[13px] text-[#78716C] text-center py-4">
                    No reminders created for {customer.name} yet.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Complete Transaction History */}
          <div className="bg-white rounded-2xl overflow-hidden border border-[#EDEBE8] shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-6 py-4 border-b border-[#F5F5F3]">
              <div>
                <h3 className="text-[15.5px] font-bold text-[#1A1A1A]">Transaction History</h3>
                <p className="text-[12px] mt-0.5 text-[#78716C]">
                  {txTotal} recorded entr{txTotal === 1 ? 'y' : 'ies'} for {customer.name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter customer transactions by type"
                  value={txTypeFilter}
                  onChange={(e) => {
                    setTxTypeFilter(e.target.value);
                    setTxPage(1);
                    setTxLoading(true);
                  }}
                  className="px-3 py-1.5 text-[12.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none focus:border-[#047857]"
                >
                  <option value="all">All Types</option>
                  {TRANSACTION_TYPE_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.shortLabel}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => openTxModal('credit')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] transition"
                >
                  <Plus size={14} />
                  Add
                </button>
              </div>
            </div>

            {txLoading ? (
              <div className="py-20 flex items-center justify-center">
                <Loader2 size={24} className="animate-spin text-[#047857]" />
              </div>
            ) : transactions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center px-6">
                <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-5 bg-[#ECFDF5]">
                  <BookOpen size={26} className="text-[#047857]" strokeWidth={1.5} />
                </div>
                <p className="text-[15px] font-bold mb-2 text-[#1A1A1A]">
                  {txTypeFilter === 'all' ? 'No transactions yet' : 'No transactions of this type'}
                </p>
                <p className="text-[13px] max-w-xs leading-relaxed mb-5 text-[#78716C]">
                  {txTypeFilter === 'all'
                    ? 'Record a credit entry or receive a payment to start tracking this customer’s balance.'
                    : 'Try switching to All Types or add a new transaction.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openTxModal('credit')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]"
                  >
                    <ArrowUpRight size={14} /> Add Credit
                  </button>
                  <button
                    type="button"
                    onClick={() => openTxModal('payment')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold text-white"
                    style={{ background: '#047857' }}
                  >
                    <ArrowDownLeft size={14} /> Receive Payment
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="divide-y divide-[#F5F5F3]">
                  {transactions.map((tx) => {
                    const meta = TRANSACTION_TYPE_MAP[tx.type] || TRANSACTION_TYPE_MAP.credit;
                    return (
                      <div
                        key={tx._id}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-[#FAFAF9] transition"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                              style={{
                                background: meta.badgeBg,
                                color: meta.badgeText,
                                borderColor: meta.badgeBorder,
                              }}
                            >
                              {meta.label}
                            </span>
                            <span className="text-[12px] text-[#78716C]">
                              {formatTxDate(tx.transactionDate)}
                            </span>
                            <span className="text-[11.5px] px-2 py-0.5 rounded-md bg-[#F5F5F3] text-[#57534E]">
                              {PAYMENT_METHOD_MAP[tx.paymentMethod] || tx.paymentMethod}
                            </span>
                          </div>
                          {tx.description && (
                            <p className="text-[13.5px] font-medium text-[#1A1A1A]">{tx.description}</p>
                          )}
                          {tx.notes && <p className="text-[12px] text-[#78716C]">{tx.notes}</p>}
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 flex-shrink-0">
                          <span className="text-[16px] font-bold" style={{ color: meta.badgeText }}>
                            {meta.amountPrefix}
                            {formatINR(tx.amount)}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditTx(tx);
                                setShowTxModal(true);
                              }}
                              title="Edit transaction"
                              aria-label="Edit transaction"
                              className="p-1.5 rounded-lg text-[#047857] bg-[#ECFDF5] hover:bg-[#D1FAE5] transition"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTxTarget(tx)}
                              title="Delete transaction"
                              aria-label="Delete transaction"
                              className="p-1.5 rounded-lg text-red-600 bg-red-50 hover:bg-red-100 transition"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {txTotalPages > 1 && (
                  <div className="px-6 py-3.5 border-t border-[#F5F5F3] flex items-center justify-between text-[12.5px] text-[#78716C]">
                    <span>
                      Page <strong className="text-[#1A1A1A]">{txPage}</strong> of{' '}
                      <strong className="text-[#1A1A1A]">{txTotalPages}</strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={txPage <= 1}
                        onClick={() => {
                          setTxPage((p) => Math.max(1, p - 1));
                          setTxLoading(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E7E5E4] font-semibold text-[#57534E] disabled:opacity-40"
                      >
                        <ChevronLeft size={13} /> Prev
                      </button>
                      <button
                        type="button"
                        disabled={txPage >= txTotalPages}
                        onClick={() => {
                          setTxPage((p) => Math.min(txTotalPages, p + 1));
                          setTxLoading(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E7E5E4] font-semibold text-[#57534E] disabled:opacity-40"
                      >
                        Next <ChevronRight size={13} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {showEdit && (
        <CustomerFormModal
          customer={customer}
          onClose={() => setShowEdit(false)}
          onSaved={handleSaved}
        />
      )}

      <ConfirmDeleteModal
        customer={showDelete ? customer : null}
        onConfirm={handleDelete}
        onCancel={() => {
          if (!deleteLoading) setShowDelete(false);
        }}
        loading={deleteLoading}
      />

      {showTxModal && (
        <TransactionFormModal
          transaction={editTx}
          defaultCustomer={customer}
          defaultType={defaultTxType}
          onClose={() => {
            setShowTxModal(false);
            setEditTx(null);
          }}
          onSaved={handleTxSaved}
        />
      )}

      <ConfirmDeleteTransactionModal
        transaction={deleteTxTarget}
        onConfirm={handleConfirmDeleteTx}
        onCancel={() => {
          if (!deleteTxLoading) setDeleteTxTarget(null);
        }}
        loading={deleteTxLoading}
      />

      {showRemModal && (
        <ReminderFormModal
          reminder={editRem}
          defaultCustomer={editRem ? undefined : customerWithBalance}
          onClose={() => {
            setShowRemModal(false);
            setEditRem(null);
          }}
          onSaved={handleReminderSaved}
        />
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
