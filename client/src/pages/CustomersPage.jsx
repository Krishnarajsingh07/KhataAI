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
  Filter,
  IndianRupee,
  Loader2,
  Mail,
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
import { SkeletonRow } from '../components/ui/Skeleton';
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
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-left bg-white rounded-2xl border px-4 py-3.5 shadow-xs flex items-center gap-3.5 transition ${
        onClick ? 'cursor-pointer hover:border-[#047857]/50' : ''
      } ${active ? 'border-[#047857] bg-[#ECFDF5]/40' : 'border-[#EDEBE8]'}`}
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: `${accent}14`, color: accent }}
      >
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-[20px] font-bold leading-tight text-[#1A1A1A] truncate">{value}</p>
        <p className="text-[12px] text-[#78716C] truncate">{label}</p>
      </div>
    </Tag>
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
      <div className="space-y-5">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-bold text-[#1A1A1A] tracking-tight">
              {t('nav.customers')}
            </h1>
            <p className="text-[13.5px] text-[#57534E] mt-0.5">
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
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl shadow-sm transition hover:brightness-105 cursor-pointer self-start sm:self-auto"
            style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
          >
            <Plus size={16} />
            {t('customers.addCustomer')}
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <StatCard
            icon={Users}
            label={t('customers.statTotal')}
            value={loading ? '—' : stats.totalAll}
            accent="#047857"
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
            accent="#C2410C"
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
            accent="#047857"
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
            accent="#4338CA"
            active={false}
            onClick={() => navigate('/analytics')}
          />
        </div>

        {/* Search, Filter & Sort Bar */}
        <div className="bg-white rounded-2xl border border-[#EDEBE8] p-4 shadow-xs space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Search */}
            <div className="md:col-span-5 relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E]" />
              <input
                type="text"
                aria-label={t('customers.searchAria')}
                placeholder={t('customers.searchPlaceholder')}
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setFetching(true);
                }}
                className="w-full pl-10 pr-9 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] placeholder:text-[#A8A29E] outline-none transition focus:bg-white focus:border-[#047857] focus:ring-3 focus:ring-[#047857]/10"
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
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A8A29E] hover:text-[#57534E]"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {/* Balance & Details Filter */}
            <div className="md:col-span-3 relative">
              <Filter size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E] pointer-events-none" />
              <select
                aria-label={t('customers.filterAria')}
                value={filter}
                onChange={(e) => {
                  updateQueryParams({ filter: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="w-full min-w-[140px] pl-9 pr-8 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none transition focus:bg-white focus:border-[#047857]"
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
              <Calendar size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E] pointer-events-none" />
              <select
                aria-label={t('customers.dateFilterAria')}
                value={dateRange}
                onChange={(e) => {
                  updateQueryParams({ dateRange: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="w-full min-w-[140px] pl-9 pr-8 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none transition focus:bg-white focus:border-[#047857]"
              >
                <option value="all">{t('customers.dateAll')}</option>
                <option value="today">{t('customers.dateToday')}</option>
                <option value="7d">{t('customers.dateLast7')}</option>
                <option value="30d">{t('customers.dateLast30')}</option>
              </select>
            </div>

            {/* Sort */}
            <div className="md:col-span-2 relative">
              <ArrowUpDown size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E] pointer-events-none" />
              <select
                aria-label={t('customers.sortAria')}
                value={sort}
                onChange={(e) => {
                  updateQueryParams({ sort: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="w-full min-w-[140px] pl-9 pr-8 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none transition focus:bg-white focus:border-[#047857]"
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
            <div className="flex items-center justify-between pt-1 text-[12.5px] text-[#78716C]">
              <span>
                {t('customers.showing')} <strong className="text-[#1A1A1A]">{total}</strong>{' '}
                {t(total === 1 ? 'customers.matchingResultOne' : 'customers.matchingResultMany')}
              </span>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 font-semibold text-[#047857] hover:underline"
              >
                <RotateCcw size={13} />
                {t('customers.resetFilters')}
              </button>
            </div>
          )}
        </div>

        {/* Main Content — skeleton while loading, error card on failure, list when ready */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-[#EDEBE8] px-4 divide-y divide-[#F5F5F3]" aria-label={t('customers.loading')} aria-busy="true">
            {[0, 1, 2, 3, 4].map((i) => <SkeletonRow key={i} />)}
          </div>
        ) : fetchError ? (
          <div className="bg-white rounded-2xl border border-red-200 py-14 px-6 text-center">
            <p className="text-[15px] font-semibold text-[#1A1A1A] mb-1">{t('customers.loadErrorTitle')}</p>
            <p className="text-[13px] text-[#78716C] mb-5">{fetchError}</p>
            <button
              type="button"
              onClick={triggerReload}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white"
              style={{ background: '#047857' }}
            >
              <RotateCcw size={14} />
              {t('customers.tryAgain')}
            </button>
          </div>
        ) : customers.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#EDEBE8] py-14 px-6 text-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-[#ECFDF5] flex items-center justify-center mx-auto mb-4">
              <BookOpen size={26} className="text-[#047857]" strokeWidth={1.75} />
            </div>
            <h3 className="text-[18px] font-bold text-[#1A1A1A] mb-1.5">
              {hasActiveFilters ? t('customers.noMatchTitle') : t('customers.noCustomersTitle')}
            </h3>
            <p className="text-[13.5px] text-[#78716C] max-w-sm mx-auto mb-6 leading-relaxed">
              {hasActiveFilters ? t('customers.noMatchBody') : t('customers.noCustomersBody')}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13.5px] font-semibold border border-[#E7E5E4] text-[#57534E] hover:bg-[#F5F5F3] transition"
              >
                <RotateCcw size={14} />
                {t('customers.clearFilters')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditCustomer(null);
                  setShowModal(true);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl transition hover:brightness-105"
                style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
              >
                <Plus size={15} />
                {t('customers.addFirst')}
              </button>
            )}
          </div>
        ) : (
          <div className={`space-y-4 transition-opacity ${fetching ? 'opacity-65' : 'opacity-100'}`}>
            {/* Desktop Table */}
            <div className="hidden md:block bg-white rounded-2xl border border-[#EDEBE8] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[#F5F5F3] bg-[#FAFAF9]">
                      {['colCustomer', 'colPhone', 'colEmail', 'colBalance', 'colCreated', 'colActions'].map((headerKey, idx) => (
                        <th
                          key={headerKey}
                          className={`px-5 py-3.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#78716C] ${
                            idx === 5 ? 'text-right' : 'text-left'
                          }`}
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
                        className={`cursor-pointer transition-colors hover:bg-[#F9F9F8] ${
                          i < customers.length - 1 ? 'border-b border-[#F5F5F3]' : ''
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div
                              className="w-9 h-9 rounded-full flex items-center justify-center text-[13px] font-bold text-white flex-shrink-0"
                              style={{ background: 'linear-gradient(135deg, #047857, #059669)' }}
                            >
                              {c.name?.charAt(0)?.toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-[14px] font-semibold text-[#1A1A1A] truncate max-w-[200px]">
                                {c.name}
                              </p>
                              {(c.address || c.notes) && (
                                <p className="text-[11.5px] text-[#78716C] truncate max-w-[200px]">
                                  {c.address || c.notes}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {c.phone ? (
                            <span className="text-[13.5px] text-[#57534E] inline-flex items-center gap-1.5">
                              <Phone size={13} className="text-[#047857]" />
                              +91 {c.phone}
                            </span>
                          ) : (
                            <span className="text-[13px] text-[#C4C0BB]">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className={`text-[13.5px] ${c.email ? 'text-[#57534E]' : 'text-[#C4C0BB]'}`}>
                            {c.email || '—'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-bold border"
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
                          <span className="text-[12.5px] text-[#78716C]">{formatDate(c.createdAt)}</span>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {c.outstandingBalance > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPaymentTarget(c);
                                }}
                                title={t('transactions.receivePayment')}
                                aria-label={`${t('transactions.receivePayment')} — ${c.name}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] transition"
                              >
                                <ArrowDownLeft size={13} />
                                {t('customers.payNow')}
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
                              className="p-2 rounded-lg text-[#57534E] hover:bg-[#F5F5F3] hover:text-[#1A1A1A] transition"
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
                              className="p-2 rounded-lg text-[#047857] bg-[#ECFDF5] hover:bg-[#D1FAE5] transition"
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
                              className="p-2 rounded-lg text-red-600 bg-red-50 hover:bg-red-100 transition"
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
                  className="bg-white rounded-2xl border border-[#EDEBE8] p-4 shadow-xs space-y-3 cursor-pointer active:scale-[0.99] transition"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center text-[14px] font-bold text-white flex-shrink-0"
                        style={{ background: 'linear-gradient(135deg, #047857, #059669)' }}
                      >
                        {c.name?.charAt(0)?.toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-bold text-[#1A1A1A] truncate">{c.name}</h3>
                        <p className="text-[13px] text-[#57534E] flex items-center gap-1 mt-0.5">
                          <Phone size={12} className={c.phone ? 'text-[#047857]' : 'text-[#A8A29E]'} />
                          {c.phone ? `+91 ${c.phone}` : t('customers.noPhoneNumber')}
                        </p>
                      </div>
                    </div>
                    <span
                      className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap"
                      style={{
                        background: balanceBadge.bg,
                        color: balanceBadge.color,
                        borderColor: balanceBadge.border,
                      }}
                    >
                      {balanceBadge.label}
                    </span>
                  </div>

                  {(c.email || c.address || c.notes) && (
                    <div className="text-[12.5px] text-[#57534E] space-y-1 pt-2 border-t border-[#F5F5F3]">
                      {c.email && (
                        <p className="flex items-center gap-1.5 truncate">
                          <Mail size={12} className="text-[#A8A29E] flex-shrink-0" />
                          <span className="truncate">{c.email}</span>
                        </p>
                      )}
                      {c.address && (
                        <p className="flex items-center gap-1.5 truncate">
                          <MapPin size={12} className="text-[#A8A29E] flex-shrink-0" />
                          <span className="truncate">{c.address}</span>
                        </p>
                      )}
                      {c.notes && <p className="text-[#78716C] line-clamp-1">{c.notes}</p>}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-2 border-t border-[#F5F5F3]">
                    {c.outstandingBalance > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPaymentTarget(c);
                        }}
                        className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold bg-[#047857] text-white flex items-center justify-center gap-1"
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
                      className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold bg-[#FAFAF9] text-[#57534E] border border-[#E7E5E4] flex items-center justify-center gap-1.5"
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
                      className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold bg-[#ECFDF5] text-[#047857] flex items-center justify-center gap-1.5"
                    >
                      <Pencil size={13} /> {t('common.edit')}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(c);
                      }}
                      className="py-2 px-3 rounded-xl text-[12.5px] font-semibold bg-red-50 text-red-600 flex items-center justify-center"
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
            <div className="bg-white rounded-2xl border border-[#EDEBE8] px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center justify-between sm:justify-start gap-4 text-[12.5px] text-[#78716C]">
                <span>
                  {t('customers.showing')} <strong className="text-[#1A1A1A]">{startItem}–{endItem}</strong>{' '}
                  {t('customers.of')}{' '}
                  <strong className="text-[#1A1A1A]">{total}</strong>{' '}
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
                    className="px-2 py-1 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] text-[12.5px] outline-none focus:border-[#047857]"
                  >
                    {[8, 12, 20, 50].map((size) => (
                      <option key={size} value={size}>{size}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex items-center justify-center sm:justify-end gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    updateQueryParams({ page: Math.max(1, page - 1) });
                    setFetching(true);
                  }}
                  aria-label={t('customers.prevPageAria')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] text-[12.5px] font-semibold text-[#57534E] hover:bg-[#F5F5F3] disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <ChevronLeft size={14} />
                  {t('customers.prev')}
                </button>

                {getPageNumbers(page, totalPages).map((item, idx) =>
                  item === '...' ? (
                    <span key={`ellipsis-${idx}`} className="px-2 text-[12.5px] text-[#A8A29E]">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        if (item !== page) {
                          updateQueryParams({ page: item });
                          setFetching(true);
                        }
                      }}
                      className={`min-w-8 h-8 px-2 rounded-lg text-[12.5px] font-semibold transition ${
                        item === page
                          ? 'text-white shadow-xs'
                          : 'text-[#57534E] hover:bg-[#F5F5F3] border border-transparent'
                      }`}
                      style={item === page ? { background: '#047857' } : undefined}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    updateQueryParams({ page: Math.min(totalPages, page + 1) });
                    setFetching(true);
                  }}
                  aria-label={t('customers.nextPageAria')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] text-[12.5px] font-semibold text-[#57534E] hover:bg-[#F5F5F3] disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  {t('customers.next')}
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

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

      <ConfirmDeleteModal
        customer={deleteTarget}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleteLoading) setDeleteTarget(null);
        }}
        loading={deleteLoading}
      />

      {paymentTarget && (
        <ReceivePaymentModal
          customer={paymentTarget}
          outstandingBalance={paymentTarget.outstandingBalance}
          onClose={() => setPaymentTarget(null)}
          onSaved={handlePaymentSaved}
        />
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
