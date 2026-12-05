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
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ConfirmDeleteTransactionModal from '../components/transactions/ConfirmDeleteTransactionModal';
import TransactionFormModal from '../components/transactions/TransactionFormModal';
import Toast from '../components/ui/Toast';
import DashboardLayout from '../layouts/DashboardLayout';
import customerService from '../services/customerService';
import transactionService from '../services/transactionService';
import {
  PAYMENT_METHOD_MAP,
  TRANSACTION_TYPE_MAP,
  TRANSACTION_TYPE_OPTIONS,
  formatINR,
  getBalanceBadge,
} from '../utils/transactions';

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

function SummaryStatCard({ icon: Icon, label, value, subtext, accent }) {
  return (
    <div className="bg-white rounded-2xl border border-[#EDEBE8] px-4 py-4 shadow-xs flex items-center gap-3.5">
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: `${accent}14`, color: accent }}
      >
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-[20px] font-bold leading-tight text-[#1A1A1A] truncate">{value}</p>
        <p className="text-[12px] text-[#78716C] truncate">{label}</p>
        {subtext && <p className="text-[11px] font-medium mt-0.5 truncate" style={{ color: accent }}>{subtext}</p>}
      </div>
    </div>
  );
}

export default function TransactionsPage() {
  const navigate = useNavigate();

  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [overallSummary, setOverallSummary] = useState(EMPTY_SUMMARY);
  const [customerBalances, setCustomerBalances] = useState([]);
  const [customers, setCustomers] = useState([]);

  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [refreshTick, setRefreshTick] = useState(0);

  const [showModal, setShowModal] = useState(false);
  const [defaultModalType, setDefaultModalType] = useState('credit');
  const [editTransaction, setEditTransaction] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [toast, setToast] = useState(null);

  // Load customers dropdown once
  useEffect(() => {
    let cancelled = false;
    customerService
      .getAll({ sort: 'name_asc' })
      .then((res) => {
        if (!cancelled) setCustomers(res.data.customers || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Load paginated transactions + overall summary & customer balances
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      transactionService.getAll({
        search: debouncedSearch,
        customerId: customerFilter,
        type: typeFilter,
        startDate,
        endDate,
        sort,
        page,
        limit,
      }),
      transactionService.getSummary(),
    ])
      .then(([listRes, sumRes]) => {
        if (cancelled) return;
        setTransactions(listRes.data.transactions || []);
        setTotal(listRes.data.total ?? listRes.data.count ?? 0);
        setTotalPages(listRes.data.totalPages || 1);
        setSummary(listRes.data.summary || EMPTY_SUMMARY);
        setOverallSummary(sumRes.data.summary || EMPTY_SUMMARY);
        setCustomerBalances(sumRes.data.customerBalances || []);
        setFetchError('');
      })
      .catch((err) => {
        if (cancelled) return;
        setFetchError(err.response?.data?.message || 'Failed to load transactions. Please try again.');
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        setFetching(false);
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedSearch, customerFilter, typeFilter, startDate, endDate, sort, page, limit, refreshTick]);

  const hasActiveFilters =
    Boolean(searchInput.trim()) ||
    Boolean(customerFilter) ||
    typeFilter !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    sort !== 'newest';

  const triggerReload = () => {
    setFetching(true);
    setRefreshTick((t) => t + 1);
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setCustomerFilter('');
    setTypeFilter('all');
    setStartDate('');
    setEndDate('');
    setSort('newest');
    setPage(1);
    setFetching(true);
  };

  const handleSaved = (_saved, isEdit) => {
    setShowModal(false);
    setEditTransaction(null);
    if (!isEdit) setPage(1);
    triggerReload();
    setToast({
      message: isEdit ? 'Transaction updated successfully.' : 'Transaction recorded successfully.',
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
      if (deletingLastOnPage) setPage((p) => p - 1);
      triggerReload();
      setToast({ message: 'Transaction deleted successfully.', type: 'success' });
    } catch (err) {
      setToast({
        message: err.response?.data?.message || 'Failed to delete transaction.',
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
  const netBadge = getBalanceBadge(overallSummary.outstandingBalance);

  return (
    <DashboardLayout breadcrumb="Transactions">
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-bold text-[#1A1A1A] tracking-tight">
              Transactions &amp; Credit Ledger
            </h1>
            <p className="text-[13.5px] text-[#57534E] mt-0.5">
              Track udhaar given, payments received, purchases, and customer balances
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openAddModal('payment')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13.5px] font-semibold rounded-xl border border-[#047857]/30 bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] transition cursor-pointer"
            >
              <ArrowDownLeft size={15} />
              Receive Payment
            </button>
            <button
              type="button"
              onClick={() => openAddModal('credit')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl shadow-sm transition hover:brightness-105 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
            >
              <Plus size={16} />
              Add Transaction
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <SummaryStatCard
            icon={ArrowUpRight}
            label="Total Credit Given"
            value={loading ? '—' : formatINR(overallSummary.totalCredit)}
            accent="#C2410C"
          />
          <SummaryStatCard
            icon={ArrowDownLeft}
            label="Total Payments Received"
            value={loading ? '—' : formatINR(overallSummary.totalPayments)}
            accent="#047857"
          />
          <SummaryStatCard
            icon={IndianRupee}
            label="Outstanding Balance"
            value={loading ? '—' : formatINR(overallSummary.outstandingBalance)}
            subtext={loading ? '' : netBadge.label}
            accent={overallSummary.outstandingBalance > 0 ? '#C2410C' : '#047857'}
          />
          <SummaryStatCard
            icon={Receipt}
            label="Total Transactions"
            value={loading ? '—' : overallSummary.totalTransactions}
            accent="#312E81"
          />
        </div>

        {/* Customer-wise Outstanding Balances */}
        {!loading && customerBalances.length > 0 && (
          <div className="bg-white rounded-2xl border border-[#EDEBE8] p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-[#047857]" />
                <h2 className="text-[14.5px] font-bold text-[#1A1A1A]">
                  Customer-Wise Outstanding Balances
                </h2>
              </div>
              {customerFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomerFilter('');
                    setPage(1);
                    setFetching(true);
                  }}
                  className="text-[12px] font-semibold text-[#047857] hover:underline"
                >
                  Show all customers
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
                          {cb.phone ? `+91 ${cb.phone}` : 'No phone'}
                        </p>
                      </button>
                      <span
                        className="text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap"
                        style={{ background: badge.bg, color: badge.color, borderColor: badge.border }}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11.5px] text-[#78716C] pt-1 border-t border-[#EDEBE8]">
                      <span>Credit: {formatINR(cb.totalCredit)}</span>
                      <span>Paid: {formatINR(cb.totalPayments)}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomerFilter(isSelected ? '' : cb._id);
                          setPage(1);
                          setFetching(true);
                        }}
                        className="font-semibold text-[#047857] hover:underline"
                      >
                        {isSelected ? 'Filtered' : 'Filter'}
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
                aria-label="Search transactions"
                placeholder="Search customer, description, notes…"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                  setFetching(true);
                }}
                className="w-full pl-10 pr-9 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] placeholder:text-[#A8A29E] outline-none transition focus:bg-white focus:border-[#047857] focus:ring-3 focus:ring-[#047857]/10"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedSearch('');
                    setPage(1);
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
                aria-label="Filter by customer"
                value={customerFilter}
                onChange={(e) => {
                  setCustomerFilter(e.target.value);
                  setPage(1);
                  setFetching(true);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none transition focus:bg-white focus:border-[#047857]"
              >
                <option value="">All Customers</option>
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
                aria-label="Filter by transaction type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                  setFetching(true);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none transition focus:bg-white focus:border-[#047857]"
              >
                <option value="all">All Types</option>
                {TRANSACTION_TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort */}
            <div className="md:col-span-3 relative">
              <ArrowUpDown size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E] pointer-events-none" />
              <select
                aria-label="Sort transactions"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                  setFetching(true);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none transition focus:bg-white focus:border-[#047857]"
              >
                <option value="newest">Date: Newest First</option>
                <option value="oldest">Date: Oldest First</option>
                <option value="amount_high">Amount: High to Low</option>
                <option value="amount_low">Amount: Low to High</option>
              </select>
            </div>
          </div>

          {/* Date Range Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[#57534E]">
                <Calendar size={14} className="text-[#A8A29E]" />
                <span>From:</span>
                <input
                  type="date"
                  aria-label="Start date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                    setFetching(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] text-[12.5px] outline-none focus:border-[#047857]"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[#57534E]">
                <span>To:</span>
                <input
                  type="date"
                  aria-label="End date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                    setFetching(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] text-[12.5px] outline-none focus:border-[#047857]"
                />
              </label>
            </div>

            {hasActiveFilters && (
              <div className="flex items-center gap-4 text-[12.5px] text-[#78716C]">
                <span>
                  Filtered net: <strong className="text-[#1A1A1A]">{formatINR(summary.outstandingBalance)}</strong> ({total} entries)
                </span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 font-semibold text-[#047857] hover:underline"
                >
                  <RotateCcw size={13} />
                  Reset filters
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Transaction History */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-[#EDEBE8] py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 size={28} className="animate-spin text-[#047857]" />
            <p className="text-[13px] text-[#78716C]">Loading transactions…</p>
          </div>
        ) : fetchError ? (
          <div className="bg-white rounded-2xl border border-red-200 py-14 px-6 text-center">
            <p className="text-[15px] font-semibold text-[#1A1A1A] mb-1">Could not load transactions</p>
            <p className="text-[13px] text-[#78716C] mb-5">{fetchError}</p>
            <button
              type="button"
              onClick={triggerReload}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white bg-[#047857]"
            >
              <RotateCcw size={14} />
              Try Again
            </button>
          </div>
        ) : transactions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#EDEBE8] py-14 px-6 text-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-[#ECFDF5] flex items-center justify-center mx-auto mb-4">
              <BookOpen size={26} className="text-[#047857]" strokeWidth={1.75} />
            </div>
            <h3 className="text-[18px] font-bold text-[#1A1A1A] mb-1.5">
              {hasActiveFilters ? 'No matching transactions found' : 'No transactions recorded yet'}
            </h3>
            <p className="text-[13.5px] text-[#78716C] max-w-sm mx-auto mb-6 leading-relaxed">
              {hasActiveFilters
                ? 'Try clearing or adjusting your search and filter criteria.'
                : customers.length === 0
                  ? 'Add a customer first, then record credit (udhaar) and payments.'
                  : 'Record your first credit or payment entry to automatically calculate customer balances.'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13.5px] font-semibold border border-[#E7E5E4] text-[#57534E] hover:bg-[#F5F5F3] transition"
              >
                <RotateCcw size={14} />
                Clear Filters
              </button>
            ) : customers.length === 0 ? (
              <button
                type="button"
                onClick={() => navigate('/customers')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl transition hover:brightness-105"
                style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
              >
                <Users size={15} />
                Go to Customers
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAddModal('credit')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl transition hover:brightness-105"
                style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
              >
                <Plus size={15} />
                Record First Transaction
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
                      {['Customer', 'Type', 'Amount', 'Method', 'Date', 'Description', 'Actions'].map((h, idx) => (
                        <th
                          key={h}
                          className={`px-5 py-3.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#78716C] ${
                            idx === 6 ? 'text-right' : 'text-left'
                          }`}
                        >
                          {h}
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
                                  {cust.phone ? `+91 ${cust.phone}` : 'No phone'}
                                </p>
                              </button>
                            ) : (
                              <span className="text-[13px] text-[#A8A29E]">Unknown customer</span>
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
                              {typeMeta.shortLabel}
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
                              {PAYMENT_METHOD_MAP[tx.paymentMethod] || tx.paymentMethod}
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
                                onClick={() => {
                                  setEditTransaction(tx);
                                  setShowModal(true);
                                }}
                                title="Edit transaction"
                                aria-label="Edit transaction"
                                className="p-2 rounded-lg text-[#047857] bg-[#ECFDF5] hover:bg-[#D1FAE5] transition"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(tx)}
                                title="Delete transaction"
                                aria-label="Delete transaction"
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
                            {cust?.name || 'Customer'}
                          </p>
                        </button>
                        <p className="text-[12px] text-[#78716C]">
                          {formatDisplayDate(tx.transactionDate)} ·{' '}
                          {PAYMENT_METHOD_MAP[tx.paymentMethod] || tx.paymentMethod}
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
                          {typeMeta.shortLabel}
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
                        onClick={() => {
                          setEditTransaction(tx);
                          setShowModal(true);
                        }}
                        className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold bg-[#ECFDF5] text-[#047857] flex items-center justify-center gap-1.5"
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(tx)}
                        className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold bg-red-50 text-red-600 flex items-center justify-center gap-1.5"
                      >
                        <Trash2 size={13} /> Delete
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
                  Showing <strong className="text-[#1A1A1A]">{startItem}–{endItem}</strong> of{' '}
                  <strong className="text-[#1A1A1A]">{total}</strong> transaction{total === 1 ? '' : 's'}
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>Rows:</span>
                  <select
                    aria-label="Transactions per page"
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      setPage(1);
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
                    setPage((p) => Math.max(1, p - 1));
                    setFetching(true);
                  }}
                  aria-label="Previous page"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] text-[12.5px] font-semibold text-[#57534E] hover:bg-[#F5F5F3] disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <ChevronLeft size={14} />
                  Prev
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
                          setPage(item);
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
                    setPage((p) => Math.min(totalPages, p + 1));
                    setFetching(true);
                  }}
                  aria-label="Next page"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] text-[12.5px] font-semibold text-[#57534E] hover:bg-[#F5F5F3] disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  Next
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

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
