import {
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  BookOpen,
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
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-left bg-white rounded-2xl border px-4 py-4 shadow-xs flex items-center gap-3.5 transition ${
        onClick ? 'cursor-pointer hover:border-[#047857]/50' : ''
      } ${active ? 'border-[#047857] bg-[#ECFDF5]/40' : 'border-[#EDEBE8]'}`}
      title={label}
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: `${accent}14`, color: accent }}
      >
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-[20px] font-bold leading-tight text-[#1A1A1A] truncate">{value}</p>
        <p className="text-[12px] text-[#78716C] leading-tight">{label}</p>
        {subtext && <p className="text-[11px] font-medium mt-0.5 truncate" style={{ color: accent }}>{subtext}</p>}
      </div>
    </Tag>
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
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-bold text-[#1A1A1A] tracking-tight">
              {t('transactions.title')}
            </h1>
            <p className="text-[13.5px] text-[#57534E] mt-0.5">
              {t('transactions.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openAddModal('payment')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13.5px] font-semibold rounded-xl border border-[#047857]/30 bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] transition cursor-pointer"
            >
              <ArrowDownLeft size={15} />
              {t('transactions.receivePayment')}
            </button>
            <button
              type="button"
              onClick={() => openAddModal('credit')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl shadow-sm transition hover:brightness-105 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
            >
              <Plus size={16} />
              {t('transactions.addTransaction')}
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <SummaryStatCard
            icon={ArrowUpRight}
            label={t('transactions.totalCreditGiven')}
            value={loading ? '—' : formatINR(overallSummary.totalCredit)}
            accent="#C2410C"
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
            accent="#047857"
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
            accent="#C2410C"
            onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')}
          />
          <SummaryStatCard
            icon={BookOpen}
            label={t('transactions.advanceHeld')}
            value={loading ? '—' : formatINR(numbers.advanceHeld)}
            accent="#047857"
            onClick={() => navigate('/customers?filter=advance&sort=balance_asc')}
          />
        </div>

        {/* Customer-wise Outstanding Balances */}
        {!loading && customerBalances.length > 0 && (
          <div className="bg-white rounded-2xl border border-[#EDEBE8] p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-[#047857]" />
                <h2 className="text-[14.5px] font-bold text-[#1A1A1A]">
                  {t('transactions.customerBalancesTitle')}
                </h2>
              </div>
              {customerFilter && (
                <button
                  type="button"
                  onClick={() => {
                    updateQueryParams({ customerId: '', page: 1 });
                    setFetching(true);
                  }}
                  className="text-[12px] font-semibold text-[#047857] hover:underline"
                >
                  {t('transactions.showAllCustomers')}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {customerBalances.slice(0, 8).map((cb) => {
                const badge = getBalanceBadge(cb.outstandingBalance);
                const isSelected = customerFilter === cb._id;
                return (
                  <div
                    key={cb._id}
                    className={`rounded-xl border p-3 transition flex flex-col justify-between gap-2 ${
                      isSelected
                        ? 'border-[#047857] bg-[#ECFDF5]/60'
                        : 'border-[#EDEBE8] bg-[#FAFAF9] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/customers/${cb._id}`)}
                        className="text-left min-w-0 group"
                      >
                        <p className="text-[13.5px] font-bold text-[#1A1A1A] truncate group-hover:text-[#047857]">
                          {cb.name}
                        </p>
                        <p className="text-[11.5px] text-[#78716C]">
                          {cb.phone ? `+91 ${cb.phone}` : t('transactions.noPhone')}
                        </p>
                      </button>
                      <span
                        className="text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap"
                        style={{ background: badge.bg, color: badge.color, borderColor: badge.border }}
                      >
                        {balanceBadgeText(cb.outstandingBalance)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11.5px] text-[#78716C] pt-1 border-t border-[#EDEBE8]">
                      <span>{t('transactions.creditLabel', { amount: formatINR(cb.totalCredit) })}</span>
                      <span>{t('transactions.paidLabel', { amount: formatINR(cb.totalPayments) })}</span>
                      <button
                        type="button"
                        onClick={() => {
                          updateQueryParams({ customerId: isSelected ? '' : cb._id, page: 1 });
                          setFetching(true);
                        }}
                        className="font-semibold text-[#047857] hover:underline"
                      >
                        {isSelected ? t('transactions.filtered') : t('transactions.filter')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Search & Filters Bar */}
        <div className="bg-white rounded-2xl border border-[#EDEBE8] p-4 shadow-xs space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Search */}
            <div className="md:col-span-4 relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E]" />
              <input
                type="text"
                aria-label={t('transactions.searchAria')}
                placeholder={t('transactions.searchPlaceholder')}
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
                  aria-label={t('transactions.clearSearch')}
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

            {/* Customer Filter */}
            <div className="md:col-span-3 relative">
              <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E] pointer-events-none" />
              <select
                aria-label={t('transactions.filterByCustomer')}
                value={customerFilter}
                onChange={(e) => {
                  updateQueryParams({ customerId: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none transition focus:bg-white focus:border-[#047857]"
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
              <Filter size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E] pointer-events-none" />
              <select
                aria-label={t('transactions.filterByType')}
                value={typeFilter}
                onChange={(e) => {
                  updateQueryParams({ type: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none transition focus:bg-white focus:border-[#047857]"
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
              <ArrowUpDown size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E] pointer-events-none" />
              <select
                aria-label={t('transactions.sortAria')}
                value={sort}
                onChange={(e) => {
                  updateQueryParams({ sort: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none transition focus:bg-white focus:border-[#047857]"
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
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[#57534E]">
                <Calendar size={14} className="text-[#A8A29E]" />
                <select
                  aria-label={t('transactions.datePresetAria')}
                  value={dateRange}
                  onChange={(e) => {
                    updateQueryParams({ dateRange: e.target.value, startDate: '', endDate: '', page: 1 });
                    setFetching(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] text-[12.5px] outline-none focus:border-[#047857]"
                >
                  <option value="all">{t('customers.dateAll')}</option>
                  <option value="today">{t('customers.dateToday')}</option>
                  <option value="7d">{t('customers.dateLast7')}</option>
                  <option value="30d">{t('customers.dateLast30')}</option>
                </select>
              </label>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[#57534E]">
                <span>{t('transactions.from')}</span>
                <input
                  type="date"
                  aria-label={t('transactions.startDate')}
                  value={startDate}
                  onChange={(e) => {
                    updateQueryParams({ startDate: e.target.value, dateRange: 'all', page: 1 });
                    setFetching(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] text-[12.5px] outline-none focus:border-[#047857]"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[#57534E]">
                <span>{t('transactions.to')}</span>
                <input
                  type="date"
                  aria-label={t('transactions.endDate')}
                  value={endDate}
                  onChange={(e) => {
                    updateQueryParams({ endDate: e.target.value, dateRange: 'all', page: 1 });
                    setFetching(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] text-[12.5px] outline-none focus:border-[#047857]"
                />
              </label>
            </div>

            {hasActiveFilters && (
              <div className="flex items-center gap-4 text-[12.5px] text-[#78716C]">
                <span>
                  {t('transactions.filteredNetLabel')}{' '}
                  <strong className="text-[#1A1A1A]">{formatINR(summary.outstandingBalance)}</strong>{' '}
                  {t('transactions.entriesCount', { count: total })}
                </span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 font-semibold text-[#047857] hover:underline"
                >
                  <RotateCcw size={13} />
                  {t('transactions.resetFilters')}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Transaction History — skeleton while loading */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-[#EDEBE8] px-4 divide-y divide-[#F5F5F3]" aria-label={t('transactions.loading')} aria-busy="true">
            {[0, 1, 2, 3, 4].map((i) => <SkeletonRow key={i} />)}
          </div>
        ) : fetchError ? (
          <div className="bg-white rounded-2xl border border-red-200 py-14 px-6 text-center">
            <p className="text-[15px] font-semibold text-[#1A1A1A] mb-1">{t('transactions.loadErrorTitle')}</p>
            <p className="text-[13px] text-[#78716C] mb-5">{fetchError}</p>
            <button
              type="button"
              onClick={triggerReload}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white bg-[#047857]"
            >
              <RotateCcw size={14} />
              {t('transactions.tryAgain')}
            </button>
          </div>
        ) : transactions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#EDEBE8] py-14 px-6 text-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-[#ECFDF5] flex items-center justify-center mx-auto mb-4">
              <BookOpen size={26} className="text-[#047857]" strokeWidth={1.75} />
            </div>
            <h3 className="text-[18px] font-bold text-[#1A1A1A] mb-1.5">
              {hasActiveFilters ? t('transactions.emptyNoMatch') : t('transactions.emptyNone')}
            </h3>
            <p className="text-[13.5px] text-[#78716C] max-w-sm mx-auto mb-6 leading-relaxed">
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
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13.5px] font-semibold border border-[#E7E5E4] text-[#57534E] hover:bg-[#F5F5F3] transition"
              >
                <RotateCcw size={14} />
                {t('transactions.clearFilters')}
              </button>
            ) : customers.length === 0 ? (
              <button
                type="button"
                onClick={() => navigate('/customers')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl transition hover:brightness-105"
                style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
              >
                <Users size={15} />
                {t('transactions.goToCustomers')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAddModal('credit')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl transition hover:brightness-105"
                style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
              >
                <Plus size={15} />
                {t('transactions.recordFirst')}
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
                      {['colCustomer', 'colType', 'colAmount', 'colMethod', 'colDate', 'colDescription', 'colActions'].map((headerKey, idx) => (
                        <th
                          key={headerKey}
                          className={`px-5 py-3.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#78716C] ${
                            idx === 6 ? 'text-right' : 'text-left'
                          }`}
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
                          className={`hover:bg-[#F9F9F8] transition-colors ${
                            i < transactions.length - 1 ? 'border-b border-[#F5F5F3]' : ''
                          }`}
                        >
                          <td className="px-5 py-3.5">
                            {cust ? (
                              <button
                                type="button"
                                onClick={() => navigate(`/customers/${cust._id}`)}
                                className="text-left group"
                              >
                                <p className="text-[14px] font-semibold text-[#1A1A1A] group-hover:text-[#047857]">
                                  {cust.name}
                                </p>
                                <p className="text-[11.5px] text-[#78716C]">
                                  {cust.phone ? `+91 ${cust.phone}` : t('transactions.noPhone')}
                                </p>
                              </button>
                            ) : (
                              <span className="text-[13px] text-[#A8A29E]">{t('transactions.unknownCustomer')}</span>
                            )}
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span
                              className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-bold border"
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
                            <span className="text-[13px] text-[#57534E]">
                              {methodLabel[tx.paymentMethod] || tx.paymentMethod}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span className="text-[12.5px] text-[#57534E]">
                              {formatDisplayDate(tx.transactionDate)}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="text-[13px] text-[#1A1A1A] truncate max-w-[210px]">
                              {tx.description || <span className="text-[#C4C0BB]">—</span>}
                            </p>
                            {tx.notes && (
                              <p className="text-[11.5px] text-[#78716C] truncate max-w-[210px]">{tx.notes}</p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDocTarget(tx)}
                                title={t('documents.transactionDocuments')}
                                aria-label={t('documents.transactionDocuments')}
                                className="p-2 rounded-lg text-[#57534E] bg-[#F5F5F3] hover:bg-[#E7E5E4] transition"
                              >
                                <Paperclip size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditTransaction(tx);
                                  setShowModal(true);
                                }}
                                title={t('transactions.editAria')}
                                aria-label={t('transactions.editAria')}
                                className="p-2 rounded-lg text-[#047857] bg-[#ECFDF5] hover:bg-[#D1FAE5] transition"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(tx)}
                                title={t('transactions.deleteAria')}
                                aria-label={t('transactions.deleteAria')}
                                className="p-2 rounded-lg text-red-600 bg-red-50 hover:bg-red-100 transition"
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
                  <div
                    key={tx._id}
                    className="bg-white rounded-2xl border border-[#EDEBE8] p-4 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => cust && navigate(`/customers/${cust._id}`)}
                          className="text-left"
                        >
                          <p className="text-[15px] font-bold text-[#1A1A1A] truncate">
                            {cust?.name || t('transactions.customerFallback')}
                          </p>
                        </button>
                        <p className="text-[12px] text-[#78716C]">
                          {formatDisplayDate(tx.transactionDate)} ·{' '}
                          {methodLabel[tx.paymentMethod] || tx.paymentMethod}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[16px] font-bold" style={{ color: typeMeta.badgeText }}>
                          {typeMeta.amountPrefix}
                          {formatINR(tx.amount)}
                        </p>
                        <span
                          className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10.5px] font-bold border"
                          style={{
                            background: typeMeta.badgeBg,
                            color: typeMeta.badgeText,
                            borderColor: typeMeta.badgeBorder,
                          }}
                        >
                          {typeShortLabel[tx.type] || typeMeta.shortLabel}
                        </span>
                      </div>
                    </div>

                    {(tx.description || tx.notes) && (
                      <div className="text-[12.5px] text-[#57534E] pt-2 border-t border-[#F5F5F3] space-y-0.5">
                        {tx.description && <p className="font-medium text-[#1A1A1A]">{tx.description}</p>}
                        {tx.notes && <p className="text-[#78716C]">{tx.notes}</p>}
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-2 border-t border-[#F5F5F3]">
                      <button
                        type="button"
                        onClick={() => setDocTarget(tx)}
                        className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold bg-[#F5F5F3] text-[#57534E] flex items-center justify-center gap-1.5"
                      >
                        <Paperclip size={13} /> {t('documents.sectionTitle')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditTransaction(tx);
                          setShowModal(true);
                        }}
                        className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold bg-[#ECFDF5] text-[#047857] flex items-center justify-center gap-1.5"
                      >
                        <Pencil size={13} /> {t('common.edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(tx)}
                        className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold bg-red-50 text-red-600 flex items-center justify-center gap-1.5"
                      >
                        <Trash2 size={13} /> {t('common.delete')}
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
                  {t('transactions.showing')} <strong className="text-[#1A1A1A]">{startItem}–{endItem}</strong>{' '}
                  {t('transactions.of')} <strong className="text-[#1A1A1A]">{total}</strong>{' '}
                  {t(total === 1 ? 'transactions.transactionSingular' : 'transactions.transactionPlural')}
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
                    className="px-2 py-1 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] text-[12.5px] outline-none focus:border-[#047857]"
                  >
                    {[10, 20, 30, 50].map((size) => (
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
                  aria-label={t('transactions.prevPageAria')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] text-[12.5px] font-semibold text-[#57534E] hover:bg-[#F5F5F3] disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <ChevronLeft size={14} />
                  {t('transactions.prev')}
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
                  aria-label={t('transactions.nextPageAria')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] text-[12.5px] font-semibold text-[#57534E] hover:bg-[#F5F5F3] disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  {t('transactions.next')}
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {showModal && (
        <TransactionFormModal
          transaction={editTransaction}
          customers={customers}
          defaultType={defaultModalType}
          onClose={() => {
            setShowModal(false);
            setEditTransaction(null);
          }}
          onSaved={handleSaved}
        />
      )}

      <ConfirmDeleteTransactionModal
        transaction={deleteTarget}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleteLoading) setDeleteTarget(null);
        }}
        loading={deleteLoading}
      />

      {docTarget && (
        <DocumentSectionModal
          context={{
            transaction: docTarget._id,
            customer:
              typeof docTarget.customer === 'object' ? docTarget.customer?._id : docTarget.customer,
          }}
          title={t('documents.transactionDocuments')}
          uploadDefaultType="bill_photo"
          onClose={() => setDocTarget(null)}
        />
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
