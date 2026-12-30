import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpDown,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  Filter,
  IndianRupee,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import ConfirmDeleteModal from '../components/customers/ConfirmDeleteModal';
import CustomerFormModal from '../components/customers/CustomerFormModal';
import ReceivePaymentModal from '../components/transactions/ReceivePaymentModal';
import Toast from '../components/ui/Toast';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import customerService from '../services/customerService';
import transactionService from '../services/transactionService';
import { useBusiness } from '../context/business-context';
import { formatINR, getBalanceBadge } from '../utils/transactions';

const VALID_FILTERS = new Set([
  'all',
  'pending_payments',
  'overdue',
  'settled',
  'advance',
  'with_phone',
  'missing_phone',
  'with_email',
  'missing_email',
  'with_address',
  'with_notes',
]);
const VALID_DATE_RANGES = new Set(['all', 'today', '7d', '30d']);
const VALID_SORTS = new Set([
  'newest',
  'oldest',
  'name_asc',
  'name_desc',
  'balance_desc',
  'balance_asc',
]);

const DEFAULT_STATS = {
  totalAll: 0,
  withEmail: 0,
  withAddress: 0,
  withNotes: 0,
  recent30d: 0,
  pendingPaymentsCount: 0,
  totalOutstandingAmount: 0,
  overdueAccountsCount: 0,
};

const EMPTY_NUMBERS = {
  totalToReceive: 0,
  advanceHeld: 0,
  netPosition: 0,
};

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getPageNumbers(currentPage, totalPages) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) pages.push('...');
  for (let i = start; i <= end; i += 1) pages.push(i);
  if (end < totalPages - 1) pages.push('...');
  pages.push(totalPages);
  return pages;
}

function StatCard({ icon: Icon, label, value, accent, active, onClick }) {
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

export default function CustomersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { version, activeBusinessId } = useBusiness();

  const rawFilter = searchParams.get('filter') || 'all';
  const rawDateRange = searchParams.get('dateRange') || 'all';
  const rawSort = searchParams.get('sort') || 'newest';
  const rawSearch = searchParams.get('search') || '';

  const filter = VALID_FILTERS.has(rawFilter) ? rawFilter : 'all';
  const dateRange = VALID_DATE_RANGES.has(rawDateRange) ? rawDateRange : 'all';
  const sort = VALID_SORTS.has(rawSort) ? rawSort : 'newest';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const [customers, setCustomers] = useState([]);
  const [stats, setStats] = useState(DEFAULT_STATS);
  const [numbers, setNumbers] = useState(EMPTY_NUMBERS);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState('');

  const [searchInput, setSearchInput] = useState(rawSearch);
  const [limit, setLimit] = useState(8);
  const [refreshTick, setRefreshTick] = useState(0);

  const [showModal, setShowModal] = useState(false);
  const [editCustomer, setEditCustomer] = useState(null);
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const [toast, setToast] = useState(() =>
    location.state?.toast ? { message: location.state.toast, type: 'success' } : null
  );

  const updateQueryParams = useCallback(
    (patch) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === null || v === '' || (k === 'filter' && v === 'all') || (k === 'dateRange' && v === 'all') || (k === 'sort' && v === 'newest') || (k === 'page' && Number(v) <= 1)) {
          next.delete(k);
        } else {
          next.set(k, String(v));
        }
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  // Clear router state toast once read so refreshes don't replay it
  useEffect(() => {
    if (location.state?.toast) {
      navigate(`${location.pathname}${location.search}`, { replace: true, state: {} });
    }
  }, [location.pathname, location.search, location.state, navigate]);

  // Debounce search input into URL search param
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === rawSearch) return undefined;
    const timer = setTimeout(() => {
      updateQueryParams({ search: trimmed, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, rawSearch, updateQueryParams]);

  // Fetch paginated customers from API
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      customerService.getAll({
        search: rawSearch,
        filter,
        dateRange,
        sort,
        page,
        limit,
      }),
      transactionService.getNumbers(),
    ])
      .then(([custRes, numRes]) => {
        if (cancelled) return;
        setCustomers(custRes.data.customers || []);
        setTotal(custRes.data.total ?? custRes.data.count ?? 0);
        setTotalPages(custRes.data.totalPages || 1);
        setStats(custRes.data.stats || DEFAULT_STATS);
        setNumbers(numRes.data.numbers || EMPTY_NUMBERS);
        setFetchError('');
      })
      .catch((err) => {
        if (cancelled) return;
        setFetchError(err.response?.data?.message || t('customers.loadFailed'));
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        setFetching(false);
      });

    return () => {
      cancelled = true;
    };
  }, [rawSearch, filter, dateRange, sort, page, limit, refreshTick, t, version, activeBusinessId]);

  const hasActiveFilters =
    Boolean(searchInput.trim() || rawSearch) || filter !== 'all' || dateRange !== 'all' || sort !== 'newest';

  const triggerReload = () => {
    setFetching(true);
    setRefreshTick((n) => n + 1);
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearchParams({}, { replace: true });
    setFetching(true);
  };

  const handleSaved = (_savedCustomer, isEdit) => {
    setShowModal(false);
    setEditCustomer(null);
    if (!isEdit) updateQueryParams({ page: 1 });
    triggerReload();
    setToast({
      message: isEdit ? t('customers.toastUpdated') : t('customers.toastAdded'),
      type: 'success',
    });
  };

  const handlePaymentSaved = () => {
    setPaymentTarget(null);
    triggerReload();
    setToast({
      message: t('transactions.recorded'),
      type: 'success',
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await customerService.delete(deleteTarget._id);
      const deletingLastOnPage = customers.length === 1 && page > 1;
      setDeleteTarget(null);
      if (deletingLastOnPage) {
        updateQueryParams({ page: page - 1 });
      }
      triggerReload();
      setToast({ message: t('customers.toastDeleted'), type: 'success' });
    } catch (err) {
      setToast({
        message: err.response?.data?.message || t('customers.deleteFailed'),
        type: 'error',
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(total, page * limit);

  return (
    <DashboardLayout breadcrumb={t('nav.customers')}>
      <div className="mx-auto w-full max-w-[1200px] px-4 md:px-8 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-bold text-[var(--color-text-primary)] tracking-tight">
              {t('nav.customers')}
            </h1>
            <p className="text-[13.5px] text-[var(--color-text-muted)] mt-0.5">
              {stats.totalAll > 0
                ? t(stats.totalAll === 1 ? 'customers.registeredOne' : 'customers.registeredMany', {
                    count: stats.totalAll,
                  })
                : t('customers.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditCustomer(null);
              setShowModal(true);
            }}
            className="btn-3d btn-3d--primary self-start sm:self-auto h-[44px] px-5 flex items-center gap-2"
            style={{ background: '#4F46E5', color: '#FFFFFF' }}
          >
            <Plus size={16} /> {t('customers.addCustomer')}
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          <StatCard
            icon={Users}
            label={t('customers.statTotal')}
            value={loading ? '—' : stats.totalAll}
            accent="var(--success)"
            active={filter === 'all'}
            onClick={() => {
              updateQueryParams({ filter: 'all', page: 1 });
              setFetching(true);
            }}
          />
          <StatCard
            icon={IndianRupee}
            label={t('customers.statTotalToReceive')}
            value={loading ? '—' : formatINR(numbers.totalToReceive ?? stats.totalOutstandingAmount ?? 0)}
            accent="var(--warning)"
            active={filter === 'pending_payments'}
            onClick={() => {
              updateQueryParams({ filter: 'pending_payments', sort: 'balance_desc', page: 1 });
              setFetching(true);
            }}
          />
          <StatCard
            icon={BookOpen}
            label={t('customers.statAdvanceHeld')}
            value={loading ? '—' : formatINR(numbers.advanceHeld ?? 0)}
            accent="var(--success)"
            active={filter === 'advance'}
            onClick={() => {
              updateQueryParams({ filter: 'advance', sort: 'balance_asc', page: 1 });
              setFetching(true);
            }}
          />
          <StatCard
            icon={AlertCircle}
            label={t('customers.statNetPosition')}
            value={loading ? '—' : formatINR(numbers.netPosition ?? 0)}
            accent="var(--info)"
            active={false}
            onClick={() => navigate('/analytics')}
          />
        </div>

        {/* Search, Filter & Sort Bar */}
        <div className="card p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Search */}
            <div className="md:col-span-5 relative">
              <Search size={16} className="absolute left-[14px] top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              <input
                type="text"
                aria-label={t('customers.searchAria')}
                placeholder={t('customers.searchPlaceholder')}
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
                  aria-label={t('customers.clearSearch')}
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

            {/* Balance & Details Filter */}
            <div className="md:col-span-3 relative">
              <Filter size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              <select
                aria-label={t('customers.filterAria')}
                value={filter}
                onChange={(e) => {
                  updateQueryParams({ filter: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="filter-select pl-9 pr-8 min-w-[140px] h-[44px]"
              >
                <option value="all">{t('customers.filterAll')}</option>
                <option value="pending_payments">{t('customers.filterPendingPayments')}</option>
                <option value="overdue">{t('customers.filterOverdue')}</option>
                <option value="settled">{t('customers.filterSettled')}</option>
                <option value="advance">{t('customers.filterAdvance')}</option>
                <option value="with_phone">{t('customers.filterHasPhone')}</option>
                <option value="missing_phone">{t('customers.filterMissingPhone')}</option>
                <option value="with_email">{t('customers.filterHasEmail')}</option>
                <option value="missing_email">{t('customers.filterMissingEmail')}</option>
                <option value="with_address">{t('customers.filterHasAddress')}</option>
                <option value="with_notes">{t('customers.filterHasNotes')}</option>
              </select>
            </div>

            {/* Date Added Filter */}
            <div className="md:col-span-2 relative">
              <Calendar size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              <select
                aria-label={t('customers.dateFilterAria')}
                value={dateRange}
                onChange={(e) => {
                  updateQueryParams({ dateRange: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="filter-select pl-9 pr-8 min-w-[140px] h-[44px]"
              >
                <option value="all">{t('customers.dateAll')}</option>
                <option value="today">{t('customers.dateToday')}</option>
                <option value="7d">{t('customers.dateLast7')}</option>
                <option value="30d">{t('customers.dateLast30')}</option>
              </select>
            </div>

            {/* Sort */}
            <div className="md:col-span-2 relative">
              <ArrowUpDown size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              <select
                aria-label={t('customers.sortAria')}
                value={sort}
                onChange={(e) => {
                  updateQueryParams({ sort: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="filter-select pl-9 pr-8 min-w-[140px] h-[44px]"
              >
                <option value="newest">{t('customers.sortNewest')}</option>
                <option value="oldest">{t('customers.sortOldest')}</option>
                <option value="balance_desc">{t('customers.sortBalanceDesc')}</option>
                <option value="balance_asc">{t('customers.sortBalanceAsc')}</option>
                <option value="name_asc">{t('customers.sortNameAsc')}</option>
                <option value="name_desc">{t('customers.sortNameDesc')}</option>
              </select>
            </div>
          </div>

          {hasActiveFilters && (
            <div className="flex items-center justify-between pt-1 text-[12.5px] text-[var(--color-text-muted)]">
              <span>
                {t('customers.showing')} <strong className="text-[var(--color-text-primary)]">{total}</strong>{' '}
                {t(total === 1 ? 'customers.matchingResultOne' : 'customers.matchingResultMany')}
              </span>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary)] hover:underline"
              >
                <RotateCcw size={13} />
                {t('customers.resetFilters')}
              </button>
            </div>
          )}
        </div>

        {/* Main Content */}
        {loading ? (
          <div className="card divide-y" style={{ borderColor: 'var(--color-border)' }} aria-label={t('customers.loading')} aria-busy="true">
            {[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton skeleton-table-row" />)}
          </div>
        ) : fetchError ? (
          <div className="card py-14 px-6 text-center" style={{ borderColor: 'var(--danger-border)' }}>
            <p className="text-[15px] font-semibold text-[var(--color-text-primary)] mb-1">{t('customers.loadErrorTitle')}</p>
            <p className="text-[13px] text-[var(--color-text-secondary)] mb-5">{fetchError}</p>
            <button
              type="button"
              onClick={triggerReload}
              className="btn btn-primary"
            >
              <RotateCcw size={14} /> {t('customers.tryAgain')}
            </button>
          </div>
        ) : customers.length === 0 ? (
          <div className="card py-14 px-6 text-center shadow-card">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
              <BookOpen size={26} strokeWidth={1.75} />
            </div>
            <h3 className="text-[18px] font-bold text-[var(--color-text-primary)] mb-1.5">
              {hasActiveFilters ? t('customers.noMatchTitle') : t('customers.noCustomersTitle')}
            </h3>
            <p className="text-[13.5px] text-[var(--color-text-muted)] max-w-sm mx-auto mb-6 leading-relaxed">
              {hasActiveFilters ? t('customers.noMatchBody') : t('customers.noCustomersBody')}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="btn btn-outline"
              >
                <RotateCcw size={14} /> {t('customers.clearFilters')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditCustomer(null);
                  setShowModal(true);
                }}
                className="btn btn-primary"
              >
                <Plus size={15} /> {t('customers.addFirst')}
              </button>
            )}
          </div>
        ) : (
          <div className={`space-y-4 transition-opacity ${fetching ? 'opacity-65' : 'opacity-100'}`}>
            {/* Desktop Table */}
            <div className="hidden md:block table-card overflow-hidden">
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      {['colCustomer', 'colPhone', 'colBalance', 'colCreated', 'colActions'].map((headerKey, idx) => (
                        <th
                          key={headerKey}
                          className={`text-right ${idx < 4 ? 'text-left' : ''}`}
                        >
                          {t(`customers.${headerKey}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c, i) => {
                      const balanceBadge = getBalanceBadge(c.outstandingBalance);
                      return (
                        <tr
                          key={c._id}
                          onClick={() => navigate(`/customers/${c._id}`)}
                          className="cursor-pointer"
                        >
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div
                                className="avatar-3d flex-shrink-0"
                              >
                                {c.name?.charAt(0)?.toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="text-[14px] font-semibold text-[var(--color-text-primary)] truncate max-w-[200px]">
                                  {c.name}
                                </p>
                                {(c.address || c.notes) && (
                                  <p className="text-[11.5px] text-[var(--color-text-muted)] truncate max-w-[200px]">
                                    {c.address || c.notes}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            {c.phone ? (
                              <span className="text-[13.5px] text-[var(--color-text-secondary)] inline-flex items-center gap-1.5">
                                <Phone size={13} className="text-[var(--success)]" />
                                +91 {c.phone}
                              </span>
                            ) : (
                              <span className="text-[13px] text-[var(--color-text-muted)]">—</span>
                            )}
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span
                              className="badge"
                              style={{
                                background: balanceBadge.bg,
                                color: balanceBadge.color,
                                borderColor: balanceBadge.border,
                              }}
                            >
                              {balanceBadge.label}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span className="text-[12.5px] text-[var(--color-text-muted)]">{formatDate(c.createdAt)}</span>
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/billing/create?customerId=${c._id}`);
                                }}
                                title={t('billing.addBill') || 'Add Bill'}
                                aria-label={`Add Bill — ${c.name}`}
                                className="btn-3d btn-3d--primary btn-3d--sm flex items-center gap-1 px-3"
                                style={{ background: '#4F46E5', color: '#FFFFFF' }}
                              >
                                <FileText size={13} /> {t('billing.addBill') || 'Add Bill'}
                              </button>
                              {c.outstandingBalance > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPaymentTarget(c);
                                  }}
                                  title={t('transactions.receivePayment')}
                                  aria-label={`${t('transactions.receivePayment')} — ${c.name}`}
                                  className="btn-3d btn-3d--primary btn-3d--sm"
                                >
                                  <ArrowDownLeft size={13} /> {t('customers.payNow')}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/customers/${c._id}`);
                                }}
                                title={t('customers.viewDetails')}
                                aria-label={t('customers.viewAria', { name: c.name })}
                                className="icon-btn-3d"
                              >
                                <Eye size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditCustomer(c);
                                  setShowModal(true);
                                }}
                                title={t('customers.editCustomer')}
                                aria-label={t('customers.editAria', { name: c.name })}
                                className="icon-btn-3d"
                                style={{ background: 'var(--success-soft)', color: 'var(--success)' }}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteTarget(c);
                                }}
                                title={t('customers.deleteCustomer')}
                                aria-label={t('customers.deleteAria', { name: c.name })}
                                className="icon-btn-3d"
                                style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
                              >
                                <Trash2 size={15} />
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
              {customers.map((c) => {
                const balanceBadge = getBalanceBadge(c.outstandingBalance);
                return (
                  <div
                    key={c._id}
                    onClick={() => navigate(`/customers/${c._id}`)}
                    className="card-3d space-y-3 cursor-pointer active:scale-[0.99] transition"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="avatar-3d avatar-3d--sm flex-shrink-0"
                        >
                          {c.name?.charAt(0)?.toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-[15px] font-bold text-[var(--color-text-primary)] truncate">{c.name}</h3>
                          <p className="text-[13px] text-[var(--color-text-secondary)] flex items-center gap-1 mt-0.5">
                            <Phone size={12} className={c.phone ? 'text-[var(--success)]' : 'text-[var(--color-text-muted)]'} />
                            {c.phone ? `+91 ${c.phone}` : t('customers.noPhoneNumber')}
                          </p>
                        </div>
                      </div>
                      <span
                        className="badge"
                        style={{
                          background: balanceBadge.bg,
                          color: balanceBadge.color,
                          borderColor: balanceBadge.border,
                        }}
                      >
                        {balanceBadge.label}
                      </span>
                    </div>

                    {(c.address || c.notes) && (
                      <div className="text-[12.5px] text-[var(--color-text-secondary)] space-y-1 pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
                        {c.address && (
                          <p className="flex items-center gap-1.5 truncate">
                            <MapPin size={12} className="text-[var(--color-text-muted)] flex-shrink-0" />
                            <span className="truncate">{c.address}</span>
                          </p>
                        )}
                        {c.notes && <p className="text-[var(--color-text-muted)] line-clamp-1">{c.notes}</p>}
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/billing/create?customerId=${c._id}`);
                        }}
                        className="btn-3d btn-3d--primary flex-1 justify-center py-2 text-[12.5px]"
                        style={{ background: '#4F46E5', color: '#FFFFFF' }}
                      >
                        <FileText size={13} /> {t('billing.addBill') || 'Add Bill'}
                      </button>
                      {c.outstandingBalance > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPaymentTarget(c);
                          }}
                          className="btn-3d btn-3d--primary flex-1 justify-center"
                        >
                          <ArrowDownLeft size={13} /> {t('customers.payNow')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/customers/${c._id}`);
                        }}
                        className="btn-3d btn-3d--ghost flex-1 justify-center"
                      >
                        <Eye size={13} /> {t('customers.view')}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditCustomer(c);
                          setShowModal(true);
                        }}
                        className="btn-3d btn-3d--ghost flex-1 justify-center"
                      >
                        <Pencil size={13} /> {t('common.edit')}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(c);
                        }}
                        className="btn-3d btn-3d--danger flex-1 justify-center"
                        aria-label={t('customers.deleteAria', { name: c.name })}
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
                  {t('customers.showing')} <strong className="text-[var(--color-text-primary)]">{startItem}–{endItem}</strong>{' '}
                  {t('customers.of')}{' '}
                  <strong className="text-[var(--color-text-primary)]">{total}</strong>{' '}
                  {t(total === 1 ? 'customers.customerOne' : 'customers.customerMany')}
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>{t('customers.rows')}</span>
                  <select
                    aria-label={t('customers.perPageAria')}
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      updateQueryParams({ page: 1 });
                      setFetching(true);
                    }}
                    className="select pl-8 pr-8 py-1.5 text-[12.5px] min-w-[60px]"
                  >
                    <option value={5}>5</option>
                    <option value={8}>8</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                  </select>
                </label>
              </div>

              <nav className="flex items-center gap-1" aria-label="Pagination">
                <button
                  type="button"
                  onClick={() => updateQueryParams({ page: 1 })}
                  disabled={page <= 1 || fetching}
                  className="icon-btn-3d"
                  aria-label={t('customers.firstPage')}
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => updateQueryParams({ page: page - 1 })}
                  disabled={page <= 1 || fetching}
                  className="icon-btn-3d"
                  aria-label={t('customers.prevPage')}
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
                      aria-label={t('customers.page', { num: p })}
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
                  className="icon-btn-3d"
                  aria-label={t('customers.nextPage')}
                >
                  <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => updateQueryParams({ page: totalPages })}
                  disabled={page >= totalPages || fetching}
                  className="icon-btn-3d"
                  aria-label={t('customers.lastPage')}
                >
                  <ChevronRight size={14} />
                </button>
              </nav>
            </div>
          </div>
        )}

        {showModal && (
          <CustomerFormModal
            customer={editCustomer}
            onClose={() => {
              setShowModal(false);
              setEditCustomer(null);
            }}
            onSaved={handleSaved}
          />
        )}

        {paymentTarget && (
          <ReceivePaymentModal
            customer={paymentTarget}
            onClose={() => setPaymentTarget(null)}
            onSaved={handlePaymentSaved}
          />
        )}

        {deleteTarget && (
          <ConfirmDeleteModal
            customer={deleteTarget}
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