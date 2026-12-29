import {
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  BookOpen,
  Eye,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Filter,
  IndianRupee,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import DocumentSectionModal from '../components/documents/DocumentSectionModal';
import ConfirmDeleteTransactionModal from '../components/transactions/ConfirmDeleteTransactionModal';
import TransactionFormModal from '../components/transactions/TransactionFormModal';
import Toast from '../components/ui/Toast';
import { SkeletonRow } from '../components/ui/Skeleton';
import { useBusiness } from '../context/business-context';
import DashboardLayout from '../layouts/DashboardLayout';
import { useTranslation } from '../i18n/language-context';
import customerService from '../services/customerService';
import transactionService from '../services/transactionService';
import {
  TRANSACTION_TYPE_MAP,
  TRANSACTION_TYPE_OPTIONS,
  formatINR,
  getBalanceBadge,
} from '../utils/transactions';

const VALID_TX_TYPES = new Set(['all', 'credit', 'payment', 'purchase', 'adjustment']);
const VALID_DATE_RANGES = new Set(['all', 'today', '7d', '30d']);
const VALID_TX_SORTS = new Set(['newest', 'oldest', 'amount_high', 'amount_low']);

const EMPTY_SUMMARY = {
  totalCredit: 0,
  totalPayments: 0,
  totalPurchases: 0,
  totalAdjustments: 0,
  outstandingBalance: 0,
  totalTransactions: 0,
};

function formatDisplayDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getPageNumbers(currentPage, totalPages) {
  if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) pages.push('...');
  for (let i = start; i <= end; i += 1) pages.push(i);
  if (end < totalPages - 1) pages.push('...');
  pages.push(totalPages);
  return pages;
}

function SummaryStatCard({ icon: Icon, label, value, subtext, accent, active, onClick }) {
  const chipVariant = accent === 'var(--success)' ? 'green' : accent === 'var(--warning)' ? 'orange' : accent === 'var(--info)' ? 'blue' : 'purple';
  return (
    <button
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card-3d p-6 min-h-[150px] ${onClick ? 'cursor-pointer' : ''} ${active ? 'border-[var(--ds-emerald)] ring-2 ring-[var(--ds-emerald)]' : ''}`}
      disabled={!onClick}
      title={label}
    >
      <div className={`chip-3d chip-3d--${chipVariant}`}>
        <Icon size={20} />
      </div>
      <p className="text-[13px] font-medium text-[var(--ds-muted)] mb-1 truncate">{label}</p>
      <p className="d3-metric text-[26px] text-[var(--ds-ink)] truncate">{value}</p>
      {subtext && <p className="text-[11px] font-medium mt-0.5 truncate" style={{ color: accent }}>{subtext}</p>}
    </button>
  );
}

function LoadingRows({ count = 3 }) {
  return (
    <div className="p-5 space-y-3" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton skeleton-table-row" />
      ))}
    </div>
  );
}

function EmptyState({ icon: Icon, title, body, action, className = '' }) {
  return (
    <div className={`empty-state ${className}`}>
      <div className="empty-state-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
        <Icon size={32} />
      </div>
      <h4 className="empty-state-title">{title}</h4>
      <p className="empty-state-text">{body}</p>
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  );
}

export default function TransactionsPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { version, activeBusinessId } = useBusiness();

  const rawSearch = searchParams.get('search') || '';
  const customerFilter = searchParams.get('customerId') || searchParams.get('customer') || '';
  const rawType = searchParams.get('type') || 'all';
  const rawDateRange = searchParams.get('dateRange') || 'all';
  const startDate = searchParams.get('startDate') || '';
  const endDate = searchParams.get('endDate') || '';
  const rawSort = searchParams.get('sort') || 'newest';

  const typeFilter = VALID_TX_TYPES.has(rawType) ? rawType : 'all';
  const dateRange = !startDate && !endDate && VALID_DATE_RANGES.has(rawDateRange) ? rawDateRange : 'all';
  const sort = VALID_TX_SORTS.has(rawSort) ? rawSort : 'newest';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [overallSummary, setOverallSummary] = useState(EMPTY_SUMMARY);
  const [numbers, setNumbers] = useState({ totalToReceive: 0, advanceHeld: 0, netPosition: 0 });
  const [customerBalances, setCustomerBalances] = useState([]);
  const [customers, setCustomers] = useState([]);

  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState('');

  const [searchInput, setSearchInput] = useState(rawSearch);
  const [limit, setLimit] = useState(10);
  const [refreshTick, setRefreshTick] = useState(0);

  const [showModal, setShowModal] = useState(false);
  const [defaultModalType, setDefaultModalType] = useState('credit');
  const [editTransaction, setEditTransaction] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [docTarget, setDocTarget] = useState(null);
  const [toast, setToast] = useState(null);

  const updateQueryParams = useCallback(
    (patch) => {
      const next = new URLSearchParams(searchParams);
      next.delete('customer');
      for (const [k, v] of Object.entries(patch)) {
        if (
          v === undefined ||
          v === null ||
          v === '' ||
          (k === 'type' && v === 'all') ||
          (k === 'dateRange' && v === 'all') ||
          (k === 'sort' && v === 'newest') ||
          (k === 'page' && Number(v) <= 1)
        ) {
          next.delete(k);
        } else {
          next.set(k, String(v));
        }
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  // Load customers dropdown for active business
  useEffect(() => {
    let cancelled = false;
    customerService
      .getAll({ sort: 'name_asc' })
      .then((res) => {
        if (cancelled) return;
        const list = res.data.customers || [];
        setCustomers(list);
        if (customerFilter && !list.some((c) => c._id === customerFilter)) {
          updateQueryParams({ customerId: '', page: 1 });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [version, activeBusinessId, customerFilter, updateQueryParams]);

  // Debounce search into URL search param
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === rawSearch) return undefined;
    const timer = setTimeout(() => {
      updateQueryParams({ search: trimmed, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, rawSearch, updateQueryParams]);

  // Load paginated transactions + overall summary & customer balances
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      transactionService.getAll({
        search: rawSearch,
        customerId: customerFilter,
        type: typeFilter,
        dateRange,
        startDate,
        endDate,
        sort,
        page,
        limit,
      }),
      transactionService.getSummary(),
      transactionService.getNumbers(),
    ])
      .then(([listRes, sumRes, numRes]) => {
        if (cancelled) return;
        setTransactions(listRes.data.transactions || []);
        setTotal(listRes.data.total ?? listRes.data.count ?? 0);
        setTotalPages(listRes.data.totalPages || 1);
        setSummary(listRes.data.summary || EMPTY_SUMMARY);
        setOverallSummary(sumRes.data.summary || EMPTY_SUMMARY);
        setNumbers(numRes.data.numbers || { totalToReceive: 0, advanceHeld: 0, netPosition: 0 });
        setCustomerBalances(sumRes.data.customerBalances || []);
        setFetchError('');
      })
      .catch((err) => {
        if (cancelled) return;
        setFetchError(err.response?.data?.message || t('transactions.loadError'));
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        setFetching(false);
      });

    return () => {
      cancelled = true;
    };
  }, [rawSearch, customerFilter, typeFilter, dateRange, startDate, endDate, sort, page, limit, refreshTick, t, version, activeBusinessId]);

  const hasActiveFilters =
    Boolean(searchInput.trim() || rawSearch) ||
    Boolean(customerFilter) ||
    typeFilter !== 'all' ||
    dateRange !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    sort !== 'newest';

  const triggerReload = () => {
    setFetching(true);
    setRefreshTick((t) => t + 1);
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearchParams({}, { replace: true });
    setFetching(true);
  };

  const handleSaved = (_saved, isEdit) => {
    setShowModal(false);
    setEditTransaction(null);
    if (!isEdit) updateQueryParams({ page: 1 });
    triggerReload();
    setToast({
      message: isEdit ? t('transactions.updated') : t('transactions.recorded'),
      type: 'success',
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await transactionService.delete(deleteTarget._id);
      const deletingLastOnPage = transactions.length === 1 && page > 1;
      setDeleteTarget(null);
      if (deletingLastOnPage) updateQueryParams({ page: page - 1 });
      triggerReload();
      setToast({ message: t('transactions.deleted'), type: 'success' });
    } catch (err) {
      setToast({
        message: err.response?.data?.message || t('transactions.deleteError'),
        type: 'error',
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const openAddModal = (type = 'credit') => {
    setEditTransaction(null);
    setDefaultModalType(type);
    setShowModal(true);
  };

  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(total, page * limit);

  const typeShortLabel = {
    credit: t('transactions.typeCredit'),
    payment: t('transactions.typePayment'),
    purchase: t('transactions.typePurchase'),
    adjustment: t('transactions.typeAdjustment'),
  };

  const methodLabel = {
    cash: t('transactions.methodCash'),
    upi: t('transactions.methodUpi'),
    bank_transfer: t('transactions.methodBankTransfer'),
    card: t('transactions.methodCard'),
    cheque: t('transactions.methodCheque'),
    other: t('transactions.methodOther'),
  };

  const balanceBadgeText = (balance) => {
    const num = Number(balance) || 0;
    if (num > 0) return t('transactions.badgeOwes', { amount: formatINR(num) });
    if (num < 0) return t('transactions.badgeAdvance', { amount: formatINR(Math.abs(num)) });
    return t('transactions.badgeSettled');
  };

  return (
    <DashboardLayout breadcrumb={t('nav.transactions')}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-bold text-[var(--color-text-primary)] tracking-tight">
              {t('transactions.title')}
            </h1>
            <p className="text-[13.5px] text-[var(--color-text-muted)] mt-0.5">
              {t('transactions.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openAddModal('payment')}
              className="btn-3d btn-3d--primary h-[44px] px-5 flex items-center gap-2"
              style={{ background: '#4F46E5', color: '#FFFFFF' }}
            >
              <ArrowDownLeft size={15} /> {t('transactions.receivePayment')}
            </button>
            <button
              type="button"
              onClick={() => openAddModal('credit')}
              className="btn-3d btn-3d--primary h-[44px] px-5 flex items-center gap-2"
              style={{ background: '#4F46E5', color: '#FFFFFF' }}
            >
              <Plus size={16} /> {t('transactions.addTransaction')}
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 pt-2">
          <SummaryStatCard
            icon={ArrowUpRight}
            label={t('transactions.totalCreditGiven')}
            value={loading ? '—' : formatINR(overallSummary.totalCredit)}
            accent="var(--warning)"
            active={typeFilter === 'credit'}
            onClick={() => {
              updateQueryParams({ type: typeFilter === 'credit' ? 'all' : 'credit', page: 1 });
              setFetching(true);
            }}
          />
          <SummaryStatCard
            icon={ArrowDownLeft}
            label={t('transactions.totalPaymentsReceived')}
            value={loading ? '—' : formatINR(overallSummary.totalPayments)}
            accent="var(--success)"
            active={typeFilter === 'payment'}
            onClick={() => {
              updateQueryParams({ type: typeFilter === 'payment' ? 'all' : 'payment', page: 1 });
              setFetching(true);
            }}
          />
          <SummaryStatCard
            icon={IndianRupee}
            label={t('transactions.totalToReceive')}
            value={loading ? '—' : formatINR(numbers.totalToReceive)}
            accent="var(--warning)"
            onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')}
          />
          <SummaryStatCard
            icon={BookOpen}
            label={t('transactions.advanceHeld')}
            value={loading ? '—' : formatINR(numbers.advanceHeld)}
            accent="var(--success)"
            onClick={() => navigate('/customers?filter=advance&sort=balance_asc')}
          />
        </div>

        {/* Customer Outstanding Balances */}
        {!loading && customerBalances.length > 0 && (
          <div className="card-3d p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-[18px] font-bold text-[var(--color-text-primary)] tracking-tight">
                  Customer Outstanding Balances
                </h2>
                <p className="text-[13px] text-[var(--color-text-muted)] mt-0.5">
                  Track pending payments from your customers
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold" style={{ background: 'var(--primary-soft)', color: 'var(--primary)', border: '1px solid var(--color-border)' }}>
                  <Users size={13} />
                  {customerBalances.length} customer{customerBalances.length !== 1 ? 's' : ''}
                </span>
                {customerFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      updateQueryParams({ customerId: '', page: 1 });
                      setFetching(true);
                    }}
                    className="text-[12.5px] font-semibold text-[var(--primary)] hover:underline"
                  >
                    {t('transactions.showAllCustomers')}
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
              {customerBalances.slice(0, 8).map((cb) => {
                const badge = getBalanceBadge(cb.outstandingBalance);
                const isSelected = customerFilter === cb._id;
                const owes = (cb.outstandingBalance || 0) > 0;
                const advance = (cb.outstandingBalance || 0) < 0;
                const totalCredit = cb.totalCredit || 0;
                const totalPaid = cb.totalPayments || 0;
                const progress = totalCredit > 0 ? Math.min(100, Math.round((totalPaid / totalCredit) * 100)) : 0;
                const statusLabel = owes ? 'Outstanding' : advance ? 'Advance' : 'Settled';
                const statusColor = owes ? '#B45309' : advance ? '#047857' : '#55557A';
                return (
                  <div
                    key={cb._id}
                    className="flex flex-col gap-4 transition-all hover:-translate-y-1"
                    style={{ background: '#FFFFFF', border: '1px solid #C7D2FE', borderRadius: '16px', padding: '20px', boxShadow: '0 4px 0 #C7D2FE, 0 12px 24px rgba(49,46,129,.12)' }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-[44px] h-[44px] rounded-full flex items-center justify-center text-[16px] font-bold text-white flex-shrink-0" style={{ background: 'linear-gradient(150deg, var(--primary), var(--primary-dark))' }}>
                          {cb.name?.charAt(0)?.toUpperCase() || '?'}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[16px] font-bold text-[var(--color-text-primary)] truncate">
                            {cb.name}
                          </p>
                          <p className="text-[12px] text-[var(--color-text-muted)] truncate">
                            {cb.phone ? '+91 ' + cb.phone : t('transactions.noPhone')}
                          </p>
                        </div>
                      </div>
                      <span
                        className="badge flex-shrink-0"
                        style={{ background: badge.bg, color: badge.color, borderColor: badge.border }}
                      >
                        {balanceBadgeText(cb.outstandingBalance)}
                      </span>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)] mb-1">
                        {statusLabel}
                      </p>
                      <p className="text-[26px] font-bold" style={{ color: statusColor, fontVariantNumeric: 'tabular-nums' }}>
                        {formatINR(Math.abs(cb.outstandingBalance || 0))}
                      </p>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] mb-1.5">
                        <span>Paid</span>
                        <span>{progress}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: '#E8ECFE' }}>
                        <div className="h-full rounded-full" style={{ width: progress + '%', background: 'linear-gradient(90deg, var(--primary), var(--primary-dark))' }} />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1 border-t" style={{ borderColor: 'var(--color-border)' }}>
                      <div className="flex items-center gap-4 text-[12.5px]">
                        <div>
                          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Credit</p>
                          <p className="text-[13px] font-bold text-[var(--success)]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {formatINR(cb.totalCredit)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Paid</p>
                          <p className="text-[13px] font-bold text-[var(--warning)]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {formatINR(cb.totalPayments)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          updateQueryParams({ customerId: isSelected ? '' : cb._id, page: 1 });
                          setFetching(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[12.5px] font-semibold text-white cursor-pointer"
                        style={{ background: '#4F46E5' }}
                      >
                        <Eye size={13} /> View entries
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Search & Filters Bar */}
        <div className="card p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Search */}
            <div className="md:col-span-4 relative">
              <Search size={16} className="absolute left-[14px] top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              <input
                type="text"
                aria-label={t('transactions.searchAria')}
                placeholder={t('transactions.searchPlaceholder')}
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setFetching(true);
                }}
                className="input pl-[44px] pr-9"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label={t('transactions.clearSearch')}
                  onClick={() => {
                    setSearchInput('');
                    updateQueryParams({ search: '', page: 1 });
                    setFetching(true);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {/* Customer Filter */}
            <div className="md:col-span-3 relative">
              <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              <select
                aria-label={t('transactions.filterByCustomer')}
                value={customerFilter}
                onChange={(e) => {
                  updateQueryParams({ customerId: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="select pl-9 pr-3"
              >
                <option value="">{t('transactions.allCustomers')}</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Type Filter */}
            <div className="md:col-span-2 relative">
              <Filter size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              <select
                aria-label={t('transactions.filterByType')}
                value={typeFilter}
                onChange={(e) => {
                  updateQueryParams({ type: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="select pl-9 pr-3"
              >
                <option value="all">{t('transactions.allTypes')}</option>
                {TRANSACTION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {typeShortLabel[opt.value] || opt.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort */}
            <div className="md:col-span-3 relative">
              <ArrowUpDown size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              <select
                aria-label={t('transactions.sortAria')}
                value={sort}
                onChange={(e) => {
                  updateQueryParams({ sort: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="select pl-9 pr-3"
              >
                <option value="newest">{t('transactions.sortNewest')}</option>
                <option value="oldest">{t('transactions.sortOldest')}</option>
                <option value="amount_high">{t('transactions.sortAmountHigh')}</option>
                <option value="amount_low">{t('transactions.sortAmountLow')}</option>
              </select>
            </div>
          </div>

          {/* Date Range Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[var(--color-text-muted)]">
                <Calendar size={14} className="text-[var(--color-text-muted)]" />
                <select
                  aria-label={t('transactions.datePresetAria')}
                  value={dateRange}
                  onChange={(e) => {
                    updateQueryParams({ dateRange: e.target.value, startDate: '', endDate: '', page: 1 });
                    setFetching(true);
                  }}
                  className="select pl-8 pr-8 py-1.5 text-[12.5px]"
                >
                  <option value="all">{t('customers.dateAll')}</option>
                  <option value="today">{t('customers.dateToday')}</option>
                  <option value="7d">{t('customers.dateLast7')}</option>
                  <option value="30d">{t('customers.dateLast30')}</option>
                </select>
              </label>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[var(--color-text-muted)]">
                <span>{t('transactions.from')}</span>
                <input
                  type="date"
                  aria-label={t('transactions.startDate')}
                  value={startDate}
                  onChange={(e) => {
                    updateQueryParams({ startDate: e.target.value, dateRange: 'all', page: 1 });
                    setFetching(true);
                  }}
                  className="input pl-8 pr-3 py-1.5 text-[12.5px] w-auto"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[var(--color-text-muted)]">
                <span>{t('transactions.to')}</span>
                <input
                  type="date"
                  aria-label={t('transactions.endDate')}
                  value={endDate}
                  onChange={(e) => {
                    updateQueryParams({ endDate: e.target.value, dateRange: 'all', page: 1 });
                    setFetching(true);
                  }}
                  className="input pl-8 pr-3 py-1.5 text-[12.5px] w-auto"
                />
              </label>
            </div>

            {hasActiveFilters && (
              <div className="flex items-center gap-4 text-[12.5px] text-[var(--color-text-muted)]">
                <span>
                  {t('transactions.filteredNetLabel')}{' '}
                  <strong className="text-[var(--color-text-primary)]">{formatINR(summary.outstandingBalance)}</strong>{' '}
                  {t('transactions.entriesCount', { count: total })}
                </span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline"
                >
                  <RotateCcw size={13} />
                  {t('transactions.resetFilters')}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Transaction History */}
        {loading ? (
          <div className="card divide-y" style={{ borderColor: 'var(--color-border)' }} aria-label={t('transactions.loading')} aria-busy="true">
            {[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton skeleton-table-row" />)}
          </div>
        ) : fetchError ? (
          <div className="card py-14 px-6 text-center" style={{ borderColor: 'var(--danger-border)' }}>
            <p className="text-[15px] font-semibold text-[var(--color-text-primary)] mb-1">{t('transactions.loadErrorTitle')}</p>
            <p className="text-[13px] text-[var(--color-text-secondary)] mb-5">{fetchError}</p>
            <button
              type="button"
              onClick={triggerReload}
              className="btn btn-primary"
            >
              <RotateCcw size={14} /> {t('transactions.tryAgain')}
            </button>
          </div>
        ) : transactions.length === 0 ? (
          <div className="card py-14 px-6 text-center shadow-card">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
              <BookOpen size={26} strokeWidth={1.75} />
            </div>
            <h3 className="text-[18px] font-bold text-[var(--color-text-primary)] mb-1.5">
              {hasActiveFilters ? t('transactions.emptyNoMatch') : t('transactions.emptyNone')}
            </h3>
            <p className="text-[13.5px] text-[var(--color-text-muted)] max-w-sm mx-auto mb-6 leading-relaxed">
              {hasActiveFilters
                ? t('transactions.emptyNoMatchSub')
                : customers.length === 0
                  ? t('transactions.emptyNoCustomerSub')
                  : t('transactions.emptyFirstSub')}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="btn btn-outline"
              >
                <RotateCcw size={14} /> {t('transactions.clearFilters')}
              </button>
            ) : customers.length === 0 ? (
              <button
                type="button"
                onClick={() => navigate('/customers')}
                className="btn btn-primary"
              >
                <Users size={15} /> {t('transactions.goToCustomers')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAddModal('credit')}
                className="btn btn-primary"
              >
                <Plus size={15} /> {t('transactions.recordFirst')}
              </button>
            )}
          </div>
        ) : (
          <div className={`space-y-4 transition-opacity ${fetching ? 'opacity-65' : 'opacity-100'}`}>
            {/* Desktop Table */}
            <div className="hidden md:block card shadow-card overflow-hidden">
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      {['colCustomer', 'colType', 'colAmount', 'colMethod', 'colDate', 'colDescription', 'colActions'].map((headerKey, idx) => (
                        <th
                          key={headerKey}
                          className={`text-right ${idx < 6 ? 'text-left' : ''}`}
                        >
                          {t(`transactions.${headerKey}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((tx, i) => {
                      const typeMeta = TRANSACTION_TYPE_MAP[tx.type] || TRANSACTION_TYPE_MAP.credit;
                      const cust = typeof tx.customer === 'object' ? tx.customer : null;
                      return (
                        <tr
                          key={tx._id}
                          className={i < transactions.length - 1 ? 'border-b' : ''}
                          style={{ borderColor: 'var(--color-border)' }}
                        >
                          <td className="px-5 py-4">
                            {cust ? (
                              <button
                                type="button"
                                onClick={() => navigate(`/customers/${cust._id}`)}
                                className="text-left group"
                              >
                                <p className="text-[14px] font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--primary)]">
                                  {cust.name}
                                </p>
                                <p className="text-[11.5px] text-[var(--color-text-muted)]">
                                  {cust.phone ? `+91 ${cust.phone}` : t('transactions.noPhone')}
                                </p>
                              </button>
                            ) : (
                              <span className="text-[13px] text-[var(--color-text-muted)]">{t('transactions.unknownCustomer')}</span>
                            )}
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span
                              className="badge"
                              style={{
                                background: typeMeta.badgeBg,
                                color: typeMeta.badgeText,
                                borderColor: typeMeta.badgeBorder,
                              }}
                            >
                              {typeShortLabel[tx.type] || typeMeta.shortLabel}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span className="text-[14px] font-bold" style={{ color: typeMeta.badgeText }}>
                              {typeMeta.amountPrefix}
                              {formatINR(tx.amount)}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span className="text-[13px] text-[var(--color-text-secondary)]">
                              {methodLabel[tx.paymentMethod] || tx.paymentMethod}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span className="text-[12.5px] text-[var(--color-text-muted)]">
                              {formatDisplayDate(tx.transactionDate)}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <p className="text-[13px] text-[var(--color-text-primary)] truncate max-w-[210px]">
                              {tx.description || <span className="text-[var(--color-text-muted)]">—</span>}
                            </p>
                            {tx.notes && (
                              <p className="text-[11.5px] text-[var(--color-text-muted)] truncate max-w-[210px]">{tx.notes}</p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDocTarget(tx)}
                                title={t('documents.transactionDocuments')}
                                aria-label={t('documents.transactionDocuments')}
                                className="icon-btn icon-btn-sm"
                              >
                                <Paperclip size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditTransaction(tx);
                                  setShowModal(true);
                                }}
                                title={t('transactions.edit')}
                                aria-label={t('transactions.edit')}
                                className="icon-btn icon-btn-sm"
                                style={{ background: 'var(--success-soft)', color: 'var(--success)' }}
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(tx)}
                                title={t('transactions.delete')}
                                aria-label={t('transactions.delete')}
                                className="icon-btn icon-btn-sm"
                                style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {transactions.map((tx) => {
                const typeMeta = TRANSACTION_TYPE_MAP[tx.type] || TRANSACTION_TYPE_MAP.credit;
                const cust = typeof tx.customer === 'object' ? tx.customer : null;
                return (
                  <div key={tx._id} className="card space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center text-[14px] font-bold text-white flex-shrink-0" style={{ background: typeMeta.badgeBg }}>
                          <span style={{ color: typeMeta.badgeText }}>{typeShortLabel[tx.type] || typeMeta.shortLabel}</span>
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-[15px] font-bold text-[var(--color-text-primary)] truncate">
                            {cust?.name || t('transactions.unknownCustomer')}
                          </h3>
                          <p className="text-[13px] text-[var(--color-text-secondary)] flex items-center gap-1 mt-0.5">
                            {cust?.phone ? `+91 ${cust.phone}` : t('transactions.noPhone')}
                          </p>
                        </div>
                      </div>
                      <span className="text-[14px] font-bold whitespace-nowrap" style={{ color: typeMeta.badgeText }}>
                        {typeMeta.amountPrefix}{formatINR(tx.amount)}
                      </span>
                    </div>

                    <div className="text-[12.5px] text-[var(--color-text-secondary)] space-y-1 pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
                      <p className="flex items-center gap-1.5">
                        <Receipt size={12} className="text-[var(--color-text-muted)] flex-shrink-0" />
                        {methodLabel[tx.paymentMethod] || tx.paymentMethod}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Calendar size={12} className="text-[var(--color-text-muted)] flex-shrink-0" />
                        {formatDisplayDate(tx.transactionDate)}
                      </p>
                      {tx.description && (
                        <p className="truncate">{tx.description}</p>
                      )}
                      {tx.notes && <p className="text-[var(--color-text-muted)] line-clamp-1">{tx.notes}</p>}
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
                      <button
                        type="button"
                        onClick={() => setDocTarget(tx)}
                        className="btn btn-ghost flex-1 justify-center"
                      >
                        <Paperclip size={13} /> {t('documents.transactionDocuments')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditTransaction(tx);
                          setShowModal(true);
                        }}
                        className="btn btn-success flex-1 justify-center"
                      >
                        <Pencil size={13} /> {t('common.edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(tx)}
                        className="btn btn-danger flex-1 justify-center"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Bar */}
            <div className="card px-4 py-3 shadow-card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center justify-between sm:justify-start gap-4 text-[12.5px] text-[var(--color-text-muted)]">
                <span>
                  {t('transactions.showing')} <strong className="text-[var(--color-text-primary)]">{startItem}–{endItem}</strong>{' '}
                  {t('transactions.of')}{' '}
                  <strong className="text-[var(--color-text-primary)]">{total}</strong>{' '}
                  transactions
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>{t('transactions.rows')}</span>
                  <select
                    aria-label={t('transactions.perPageAria')}
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      updateQueryParams({ page: 1 });
                      setFetching(true);
                    }}
                    className="select pl-8 pr-8 py-1.5 text-[12.5px] min-w-[60px]"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                </label>
              </div>

              <nav className="flex items-center gap-1" aria-label="Pagination">
                <button
                  type="button"
                  onClick={() => updateQueryParams({ page: 1 })}
                  disabled={page <= 1 || fetching}
                  className="icon-btn icon-btn-sm"
                  aria-label={t('transactions.firstPage')}
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => updateQueryParams({ page: page - 1 })}
                  disabled={page <= 1 || fetching}
                  className="icon-btn icon-btn-sm"
                  aria-label={t('transactions.prevPage')}
                >
                  <ChevronLeft size={14} />
                </button>
                {getPageNumbers(page, totalPages).map((p) =>
                  typeof p === 'number' ? (
                    <button
                      key={p}
                      type="button"
                      onClick={() => updateQueryParams({ page: p })}
                      disabled={fetching}
                      className={`pagination-btn ${page === p ? 'active' : ''}`}
                      aria-label={t('transactions.page', { num: p })}
                      aria-current={page === p ? 'page' : undefined}
                    >
                      {p}
                    </button>
                  ) : (
                    <span key={p} className="pagination-btn" style={{ pointerEvents: 'none', opacity: 0.5 }}>
                      {p}
                    </span>
                  )
                )}
                <button
                  type="button"
                  onClick={() => updateQueryParams({ page: page + 1 })}
                  disabled={page >= totalPages || fetching}
                  className="icon-btn icon-btn-sm"
                  aria-label={t('transactions.nextPage')}
                >
                  <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => updateQueryParams({ page: totalPages })}
                  disabled={page >= totalPages || fetching}
                  className="icon-btn icon-btn-sm"
                  aria-label={t('transactions.lastPage')}
                >
                  <ChevronRight size={14} />
                </button>
              </nav>
            </div>
          </div>
        )}

        {showModal && (
          <TransactionFormModal
            type={defaultModalType}
            transaction={editTransaction}
            customers={customers}
            onClose={() => {
              setShowModal(false);
              setEditTransaction(null);
            }}
            onSaved={handleSaved}
          />
        )}

        {docTarget && (
          <DocumentSectionModal
            transaction={docTarget}
            onClose={() => setDocTarget(null)}
          />
        )}

        {deleteTarget && (
          <ConfirmDeleteTransactionModal
            transaction={deleteTarget}
            onClose={() => setDeleteTarget(null)}
            onConfirm={handleConfirmDelete}
            loading={deleteLoading}
          />
        )}

        {toast && <Toast {...toast} onClose={() => setToast(null)} />}
      </div>
    </DashboardLayout>
  );
}