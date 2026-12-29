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
  FileText,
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
import DocumentsPanel from '../components/documents/DocumentsPanel';
import ReminderFormModal from '../components/reminders/ReminderFormModal';
import AddCreditModal from '../components/transactions/AddCreditModal';
import ConfirmDeleteTransactionModal from '../components/transactions/ConfirmDeleteTransactionModal';
import ReceivePaymentModal from '../components/transactions/ReceivePaymentModal';
import TransactionFormModal from '../components/transactions/TransactionFormModal';
import Toast from '../components/ui/Toast';
import { useTranslation } from '../i18n/language-context';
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
    <div className="flex items-start gap-3 py-3.5 border-b border-[var(--border)] last:border-0">
      <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 bg-[var(--surface)]">
        <Icon size={13} className="text-[var(--muted)]" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-widest mb-0.5 text-[var(--muted)]">{label}</p>
        <p className={`text-[14px] font-medium break-words ${isMuted ? 'text-[var(--muted)] italic' : 'text-[var(--text)]'}`}>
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
  const { t } = useTranslation();
  const statusMeta = REMINDER_STATUS_META[r.status] || REMINDER_STATUS_META.scheduled;
  const isActive = ['pending', 'scheduled', 'sent'].includes(r.status);

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2">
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
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]">
              {t('dashboard.remindersOverdueDays', { days: r.overdueDays })}
            </span>
          )}
          <span className="text-[11.5px] font-medium text-[var(--muted)]">
            {REMINDER_CHANNEL_MAP[r.channel]}
          </span>
        </div>
        <span className="text-[14px] font-bold text-[var(--text)]">{formatINR(r.amount)}</span>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[var(--muted)]">
        <span>{t('customers.dueLabel')} {formatISTDate(r.dueDate)}</span>
        <span>{t('customers.scheduledLabel')} {formatISTDateTime(r.scheduledAt)}</span>
      </div>

      {r.message && <p className="text-[12.5px] text-[var(--muted)] line-clamp-2">{r.message}</p>}

      {isActive && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => onComplete(r)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold bg-[var(--primary-soft)] text-[#047857] hover:bg-[#D1FAE5]"
          >
            <CheckCircle2 size={12} /> {t('customers.markCompleted')}
          </button>
          <button
            type="button"
            onClick={() => onEdit(r)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold bg-white border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface)]"
          >
            <Pencil size={12} /> {t('common.edit')}
          </button>
          <button
            type="button"
            onClick={() => onCancel(r)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold bg-[#FEF3C7] text-[#B45309] hover:bg-[#FDE68A]"
          >
            <Ban size={12} /> {t('common.cancel')}
          </button>
        </div>
      )}
    </div>
  );
}

export default function CustomerProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();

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
  const [showCreditModal, setShowCreditModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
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
          setError(t('customers.profileNotFoundAccess'));
        } else {
          setError(t('customers.profileLoadFailed'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, t]);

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
    setRemTick((n) => n + 1);
    setToast({ message: t('customers.toastDetailsUpdated'), type: 'success' });
  };

  const handleDelete = async () => {
    setDeleteLoading(true);
    try {
      await customerService.delete(id);
      navigate('/customers', { replace: true, state: { toast: t('customers.toastDeleted') } });
    } catch (err) {
      setShowDelete(false);
      setToast({
        message: err.response?.data?.message || t('customers.deleteFailed'),
        type: 'error',
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const openTxModal = (type) => {
    setEditTx(null);
    setDefaultTxType(type);
    if (type === 'credit') {
      setShowCreditModal(true);
    } else if (type === 'payment') {
      setShowPaymentModal(true);
    } else {
      setShowTxModal(true);
    }
  };

  const handleTxSaved = (_saved, isEdit) => {
    // Close EVERY transaction modal — the generic form plus the dedicated
    // Add Credit / Receive Payment modals all funnel through this callback, so
    // all of them must be dismissed once the backend confirms the save.
    setShowTxModal(false);
    setShowCreditModal(false);
    setShowPaymentModal(false);
    setEditTx(null);
    if (!isEdit) setTxPage(1);
    setTxLoading(true);
    setRemLoading(true);
    setTxTick((n) => n + 1);
    setToast({
      message: isEdit ? t('customers.toastTxUpdated') : t('customers.toastTxRecorded'),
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
      setTxTick((n) => n + 1);
      setToast({ message: t('customers.toastTxDeleted'), type: 'success' });
    } catch (err) {
      setToast({
        message: err.response?.data?.message || t('customers.deleteTxFailed'),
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
    setRemTick((n) => n + 1);
    setToast({
      message: isEdit ? t('customers.toastRemUpdated') : t('customers.toastRemScheduled'),
      type: 'success',
    });
  };

  const handleCompleteReminder = async (r) => {
    try {
      await reminderService.complete(r._id);
      setRemLoading(true);
      setRemTick((n) => n + 1);
      setToast({ message: t('customers.toastRemCompleted'), type: 'success' });
    } catch (err) {
      setToast({ message: err.response?.data?.message || t('customers.remCompleteFailed'), type: 'error' });
    }
  };

  const handleCancelReminder = async (r) => {
    try {
      await reminderService.cancel(r._id);
      setRemLoading(true);
      setRemTick((n) => n + 1);
      setToast({ message: t('customers.toastRemCancelled'), type: 'success' });
    } catch (err) {
      setToast({ message: err.response?.data?.message || t('customers.remCancelFailed'), type: 'error' });
    }
  };

  if (loading) {
    return (
      <DashboardLayout breadcrumb={t('customers.profileBreadcrumb')}>
        <div className="flex items-center justify-center py-28">
          <Loader2 size={30} className="animate-spin text-[#047857]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !customer) {
    return (
      <DashboardLayout breadcrumb={t('customers.profileBreadcrumb')}>
        <div className="text-center py-24">
          <p className="text-[16px] font-bold mb-2 text-[var(--text)]">{t('customers.profileNotFound')}</p>
          <p className="text-[13px] mb-5 text-[var(--muted)]">{error}</p>
          <button
            type="button"
            onClick={() => navigate('/customers')}
            className="text-[13.5px] font-semibold text-[#047857] hover:underline"
          >
            ← {t('customers.backToCustomers')}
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
        t('dashboard.whatsAppMessage', { name: customer.name || '' })
      )
    : null;

  const balanceBadge = getBalanceBadge(summary.outstandingBalance);
  const balanceHint =
    summary.outstandingBalance > 0
      ? t('customers.balanceOwes')
      : summary.outstandingBalance < 0
        ? t('customers.balanceAdvance')
        : t('customers.balanceSettled');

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
          className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[var(--muted)] hover:text-[#047857] transition self-start"
        >
          <ArrowLeft size={16} />
          {t('customers.backToCustomers')}
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate(`/billing/create?customerId=${customer._id}`)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold text-white shadow-xs hover:brightness-105 transition cursor-pointer"
            style={{ background: '#4F46E5' }}
            title={t('billing.addBill') || 'Add Bill'}
          >
            <FileText size={15} /> {t('billing.addBill') || 'Add Bill'}
          </button>
          <button
            type="button"
            disabled={summary.outstandingBalance <= 0}
            title={
              summary.outstandingBalance <= 0
                ? t('customers.tipNoOutstanding')
                : t('customers.tipScheduleReminder')
            }
            onClick={() => {
              setEditRem(null);
              setShowRemModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold bg-[#EEF2FF] text-[#3730A3] border border-[#C7D2FE] hover:bg-[#E0E7FF] transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <BellRing size={15} />
            {t('dashboard.createReminder')}
          </button>
          <button
            type="button"
            onClick={() => openTxModal('credit')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] hover:bg-[#FFEDD5] transition cursor-pointer"
          >
            <ArrowUpRight size={15} />
            {t('customers.addCredit')}
          </button>
          <button
            type="button"
            onClick={() => openTxModal('payment')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold text-white shadow-xs hover:brightness-105 transition cursor-pointer"
            style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
          >
            <ArrowDownLeft size={15} />
            {t('customers.receivePayment')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Left column */}
        <div className="xl:col-span-2 space-y-5">
          {/* Profile card */}
          <div className="bg-white rounded-2xl p-6 border border-[var(--border)] shadow-xs">
            <div className="flex items-start justify-between gap-3 mb-5">
              <div className="flex items-center gap-4 min-w-0">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-bold text-[22px] flex-shrink-0"
                  style={{ background: 'linear-gradient(135deg, #047857, #D4A574)' }}
                >
                  {customer.name?.charAt(0)?.toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="text-[20px] font-bold text-[var(--text)] tracking-tight truncate">
                    {customer.name}
                  </h2>
                  <p className="text-[12.5px] mt-0.5 text-[var(--muted)]">
                    {t('customers.customerSince')}{' '}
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
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-[var(--primary-soft)] text-[#047857] hover:bg-[#D1FAE5] transition"
                  title={t('customers.editCustomer')}
                  aria-label={t('customers.editCustomer')}
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowDelete(true)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2] transition"
                  title={t('customers.deleteCustomer')}
                  aria-label={t('customers.deleteCustomer')}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            {/* Validated Contact Actions */}
            <div className="space-y-2 mb-5 pb-5 border-b border-[var(--border)]">
              <div className="flex flex-wrap gap-2">
                {hasPhone ? (
                  <a
                    href={`tel:+91${customer.phone}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[var(--primary-soft)] text-[#047857] hover:bg-[#D1FAE5] transition"
                  >
                    <Phone size={13} />
                    {t('customers.callCustomer')}
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    title={t('customers.phoneUnavailable')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#F5F5F4] text-[var(--muted)] cursor-not-allowed"
                  >
                    <Phone size={13} />
                    {t('customers.phoneUnavailable')}
                  </button>
                )}

                {waUrl ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[var(--surface)] text-[var(--text)] hover:bg-[#E7E5E4] transition"
                  >
                    <MessageCircle size={13} className="text-[#047857]" />
                    {t('customers.whatsappCustomer')}
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    title={t('customers.phoneUnavailable')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#F5F5F4] text-[var(--muted)] cursor-not-allowed"
                  >
                    <MessageCircle size={13} />
                    {t('customers.whatsappUnavailable')}
                  </button>
                )}

                {hasEmail ? (
                  <a
                    href={`mailto:${customer.email}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[var(--surface)] text-[var(--text)] hover:bg-[#E7E5E4] transition"
                  >
                    <Mail size={13} className="text-[var(--muted)]" />
                    {t('customers.emailCustomer')}
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    title={t('customers.emailUnavailable')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[#F5F5F4] text-[var(--muted)] cursor-not-allowed"
                  >
                    <Mail size={13} />
                    {t('customers.emailUnavailable')}
                  </button>
                )}
              </div>
            </div>

            {/* Complete Customer Fields */}
            <div>
              <InfoRow
                icon={Phone}
                label={t('customers.infoPhone')}
                value={hasPhone ? `+91 ${customer.phone}` : ''}
                fallback={t('customers.phoneUnavailable')}
              />
              <InfoRow
                icon={Mail}
                label={t('customers.infoEmail')}
                value={hasEmail ? customer.email : ''}
                fallback={t('customers.emailUnavailable')}
              />
              <InfoRow icon={MapPin} label={t('customers.infoAddress')} value={customer.address} fallback={t('customers.notProvided')} />
              <InfoRow icon={MessageSquare} label={t('customers.infoNotes')} value={customer.notes} fallback={t('customers.noNotes')} />
              <InfoRow
                icon={Calendar}
                label={t('customers.infoCreated')}
                value={new Date(customer.createdAt).toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              />
              {customer.owner && (
                <InfoRow icon={Fingerprint} label={t('customers.infoOwner')} value={String(customer.owner)} />
              )}
            </div>
          </div>

          {/* Account summary */}
          <div className="bg-white rounded-2xl p-6 border border-[var(--border)] shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-[14.5px] font-bold text-[var(--text)]">{t('customers.accountSummary')}</h3>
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
                  <span className="text-[12.5px] font-semibold text-[var(--muted)]">{t('customers.outstandingBalance')}</span>
                </div>
                <span className="text-[18px] font-bold" style={{ color: balanceBadge.color }}>
                  {formatINR(summary.outstandingBalance)}
                </span>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#FFF7ED]">
                <div className="flex items-center gap-2.5">
                  <IndianRupee size={15} className="text-[#C2410C]" />
                  <span className="text-[12.5px] font-semibold text-[var(--muted)]">{t('customers.totalCredit')}</span>
                </div>
                <span className="text-[16px] font-bold text-[#C2410C]">
                  {formatINR(summary.totalCredit)}
                </span>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[var(--primary-soft)]">
                <div className="flex items-center gap-2.5">
                  <TrendingUp size={15} className="text-[#047857]" />
                  <span className="text-[12.5px] font-semibold text-[var(--muted)]">{t('customers.totalPayments')}</span>
                </div>
                <span className="text-[16px] font-bold text-[#047857]">
                  {formatINR(summary.totalPayments)}
                </span>
              </div>
            </div>

            <p className="text-[11.5px] mt-3.5 text-[var(--muted)]">
              {summary.totalTransactions === 1
                ? t('customers.calculatedFromOne', { count: summary.totalTransactions })
                : t('customers.calculatedFrom', { count: summary.totalTransactions })}
            </p>
          </div>

          {/* Latest transaction card */}
          <div className="bg-white rounded-2xl p-6 border border-[var(--border)] shadow-xs">
            <h3 className="text-[14.5px] font-bold text-[var(--text)] mb-3">{t('customers.latestTransaction')}</h3>
            {latestTransaction ? (
              (() => {
                const meta = TRANSACTION_TYPE_MAP[latestTransaction.type] || TRANSACTION_TYPE_MAP.credit;
                return (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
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
                    <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                      <span>{formatTxDate(latestTransaction.transactionDate)}</span>
                      <span>
                        {PAYMENT_METHOD_MAP[latestTransaction.paymentMethod] ||
                          latestTransaction.paymentMethod}
                      </span>
                    </div>
                    {(latestTransaction.description || latestTransaction.notes) && (
                      <p className="text-[12.5px] text-[var(--muted)] pt-1 border-t border-[var(--border)]">
                        {latestTransaction.description || latestTransaction.notes}
                      </p>
                    )}
                  </div>
                );
              })()
            ) : (
              <p className="text-[13px] text-[var(--muted)]">{t('customers.noTxRecorded')}</p>
            )}
          </div>
        </div>

        {/* Right column — Reminders + Complete Transaction History */}
        <div className="xl:col-span-3 space-y-6">
          {/* Dedicated Customer Reminders Section */}
          <div className="bg-white rounded-2xl overflow-hidden border border-[var(--border)] shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[var(--border)]">
              <div>
                <h3 className="text-[15.5px] font-bold text-[var(--text)] flex items-center gap-2">
                  <BellRing size={16} className="text-[#047857]" />
                  {t('customers.paymentReminders')}
                </h3>
                <p className="text-[12px] mt-0.5 text-[var(--muted)]">
                  {reminderData.latestReminder
                    ? t('customers.latestStatus', {
                        status:
                          REMINDER_STATUS_META[reminderData.latestReminder.status]?.label ||
                          reminderData.latestReminder.status,
                      })
                    : t('customers.noRemindersScheduled')}
                </p>
              </div>
              <button
                type="button"
                disabled={summary.outstandingBalance <= 0}
                title={
                  summary.outstandingBalance <= 0
                    ? t('customers.tipCannotReminderZero')
                    : undefined
                }
                onClick={() => {
                  setEditRem(null);
                  setShowRemModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-[var(--primary-soft)] text-[#047857] hover:bg-[#D1FAE5] transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus size={14} /> {t('dashboard.createReminder')}
              </button>
            </div>

            {remLoading ? (
              <div className="py-12 flex items-center justify-center">
                <Loader2 size={22} className="animate-spin text-[#047857]" />
              </div>
            ) : (
              <div className="p-5 space-y-4">
                {summary.outstandingBalance <= 0 && (
                  <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--primary-soft)] border border-[#A7F3D0] text-[12.5px] text-[#065F46]">
                    <CheckCircle2 size={15} />
                    <span>{t('customers.accountSettledNotice')}</span>
                  </div>
                )}

                {reminderData.overdue.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11.5px] font-bold uppercase tracking-wider text-[#DC2626] flex items-center gap-1.5">
                      <AlertCircle size={13} /> {t('customers.overdueReminders', { count: reminderData.overdue.length })}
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
                      {t('customers.upcomingReminders', { count: reminderData.upcoming.length })}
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
                      {t('customers.completedReminders', { count: reminderData.completed.length })}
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
                  <p className="text-[13px] text-[var(--muted)] text-center py-4">
                    {t('customers.noRemindersFor', { name: customer.name })}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Complete Transaction History */}
          <div className="bg-white rounded-2xl overflow-hidden border border-[var(--border)] shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-6 py-4 border-b border-[var(--border)]">
              <div>
                <h3 className="text-[15.5px] font-bold text-[var(--text)]">{t('customers.transactionHistory')}</h3>
                <p className="text-[12px] mt-0.5 text-[var(--muted)]">
                  {txTotal === 1
                    ? t('customers.recordedEntry', { count: txTotal, name: customer.name })
                    : t('customers.recordedEntries', { count: txTotal, name: customer.name })}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label={t('customers.txFilterAria')}
                  value={txTypeFilter}
                  onChange={(e) => {
                    setTxTypeFilter(e.target.value);
                    setTxPage(1);
                    setTxLoading(true);
                  }}
                  className="px-3 py-1.5 text-[12.5px] rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] outline-none focus:border-[#047857]"
                >
                  <option value="all">{t('customers.allTypes')}</option>
                  {TRANSACTION_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.shortLabel}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => openTxModal('credit')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold bg-[var(--primary-soft)] text-[#047857] hover:bg-[#D1FAE5] transition"
                >
                  <Plus size={14} />
                  {t('common.add')}
                </button>
              </div>
            </div>

            {txLoading ? (
              <div className="py-20 flex items-center justify-center">
                <Loader2 size={24} className="animate-spin text-[#047857]" />
              </div>
            ) : transactions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center px-6">
                <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-5 bg-[var(--primary-soft)]">
                  <BookOpen size={26} className="text-[#047857]" strokeWidth={1.5} />
                </div>
                <p className="text-[15px] font-bold mb-2 text-[var(--text)]">
                  {txTypeFilter === 'all' ? t('customers.noTxYet') : t('customers.noTxOfType')}
                </p>
                <p className="text-[13px] max-w-xs leading-relaxed mb-5 text-[var(--muted)]">
                  {txTypeFilter === 'all' ? t('customers.noTxYetBody') : t('customers.noTxOfTypeBody')}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openTxModal('credit')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]"
                  >
                    <ArrowUpRight size={14} /> {t('customers.addCredit')}
                  </button>
                  <button
                    type="button"
                    onClick={() => openTxModal('payment')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold text-white"
                    style={{ background: '#047857' }}
                  >
                    <ArrowDownLeft size={14} /> {t('customers.receivePayment')}
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="divide-y divide-[var(--border)]">
                  {transactions.map((tx) => {
                    const meta = TRANSACTION_TYPE_MAP[tx.type] || TRANSACTION_TYPE_MAP.credit;
                    return (
                      <div
                        key={tx._id}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-[var(--surface)] transition"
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
                            <span className="text-[12px] text-[var(--muted)]">
                              {formatTxDate(tx.transactionDate)}
                            </span>
                            <span className="text-[11.5px] px-2 py-0.5 rounded-md bg-[var(--surface)] text-[var(--muted)]">
                              {PAYMENT_METHOD_MAP[tx.paymentMethod] || tx.paymentMethod}
                            </span>
                          </div>
                          {tx.description && (
                            <p className="text-[13.5px] font-medium text-[var(--text)]">{tx.description}</p>
                          )}
                          {tx.notes && <p className="text-[12px] text-[var(--muted)]">{tx.notes}</p>}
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
                              title={t('customers.editTransaction')}
                              aria-label={t('customers.editTransaction')}
                              className="p-1.5 rounded-lg text-[#047857] bg-[var(--primary-soft)] hover:bg-[#D1FAE5] transition"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTxTarget(tx)}
                              title={t('customers.deleteTransaction')}
                              aria-label={t('customers.deleteTransaction')}
                              className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEE2E2] transition"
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
                  <div className="px-6 py-3.5 border-t border-[var(--border)] flex items-center justify-between text-[12.5px] text-[var(--muted)]">
                    <span>
                      {t('customers.pageLabel')} <strong className="text-[var(--text)]">{txPage}</strong>{' '}
                      {t('customers.of')} <strong className="text-[var(--text)]">{txTotalPages}</strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={txPage <= 1}
                        onClick={() => {
                          setTxPage((p) => Math.max(1, p - 1));
                          setTxLoading(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border)] font-semibold text-[var(--muted)] disabled:opacity-40"
                      >
                        <ChevronLeft size={13} /> {t('customers.prev')}
                      </button>
                      <button
                        type="button"
                        disabled={txPage >= txTotalPages}
                        onClick={() => {
                          setTxPage((p) => Math.min(txTotalPages, p + 1));
                          setTxLoading(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border)] font-semibold text-[var(--muted)] disabled:opacity-40"
                      >
                        {t('customers.next')} <ChevronRight size={13} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Documents — bills, payment screenshots and other files kept with this customer */}
      <div className="bg-white rounded-2xl p-6 border border-[var(--border)] shadow-xs mt-6">
        <DocumentsPanel
          context={{ customer: id }}
          title={t('documents.sectionTitle')}
          description={t('documents.sectionSubtitle')}
        />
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

      {showCreditModal && (
        <AddCreditModal
          customer={customer}
          onClose={() => setShowCreditModal(false)}
          onSaved={handleTxSaved}
        />
      )}

      {showPaymentModal && (
        <ReceivePaymentModal
          customer={customer}
          outstandingBalance={summary.outstandingBalance}
          onClose={() => setShowPaymentModal(false)}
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
