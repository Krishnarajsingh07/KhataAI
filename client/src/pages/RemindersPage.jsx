import {
  AlertCircle,
  ArrowUpDown,
  Ban,
  BellRing,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Filter,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ReminderDetailModal from '../components/reminders/ReminderDetailModal';
import ReminderFormModal from '../components/reminders/ReminderFormModal';
import Toast from '../components/ui/Toast';
import DashboardLayout from '../layouts/DashboardLayout';
import customerService from '../services/customerService';
import reminderService from '../services/reminderService';
import {
  REMINDER_CHANNEL_MAP,
  REMINDER_STATUS_META,
  REMINDER_TYPE_MAP,
  formatISTDate,
  formatISTDateTime,
} from '../utils/reminders';
import { formatINR } from '../utils/transactions';

const EMPTY_SUMMARY = {
  total: 0,
  today: 0,
  upcoming: 0,
  overdue: 0,
  completed: 0,
  cancelled: 0,
};

const SECTION_TABS = [
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'all', label: 'All' },
];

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

function SummaryCard({ icon: Icon, label, value, accent, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-2xl border px-4 py-3.5 shadow-xs flex items-center gap-3 transition cursor-pointer ${
        active
          ? 'bg-[#ECFDF5]/60 border-[#047857]'
          : 'bg-white border-[#EDEBE8] hover:border-[#D6D3D1]'
      }`}
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: `${accent}14`, color: accent }}
      >
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-[20px] font-bold leading-tight text-[#1A1A1A]">{value}</p>
        <p className="text-[12px] text-[#78716C] truncate">{label}</p>
      </div>
    </button>
  );
}

export default function RemindersPage() {
  const navigate = useNavigate();

  const [reminders, setReminders] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [customers, setCustomers] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState('');

  const [section, setSection] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sort, setSort] = useState('scheduled_asc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [refreshTick, setRefreshTick] = useState(0);

  const [showFormModal, setShowFormModal] = useState(false);
  const [editReminder, setEditReminder] = useState(null);
  const [detailReminder, setDetailReminder] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [toast, setToast] = useState(null);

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
  }, [refreshTick]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;

    reminderService
      .getAll({
        section,
        search: debouncedSearch,
        customerId: customerFilter,
        status: statusFilter,
        startDate,
        endDate,
        sort,
        page,
        limit,
      })
      .then((res) => {
        if (cancelled) return;
        setReminders(res.data.reminders || []);
        setSummary(res.data.summary || EMPTY_SUMMARY);
        setTotal(res.data.total ?? res.data.count ?? 0);
        setTotalPages(res.data.totalPages || 1);
        setFetchError('');
      })
      .catch((err) => {
        if (!cancelled) {
          setFetchError(err.response?.data?.message || 'Failed to load reminders.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setFetching(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [section, debouncedSearch, customerFilter, statusFilter, startDate, endDate, sort, page, limit, refreshTick]);

  const triggerReload = () => {
    setFetching(true);
    setRefreshTick((t) => t + 1);
  };

  const hasActiveFilters =
    Boolean(searchInput.trim()) ||
    Boolean(customerFilter) ||
    statusFilter !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    sort !== 'scheduled_asc';

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setCustomerFilter('');
    setStatusFilter('all');
    setStartDate('');
    setEndDate('');
    setSort('scheduled_asc');
    setPage(1);
    setFetching(true);
  };

  const handleSaved = (_saved, isEdit) => {
    setShowFormModal(false);
    setEditReminder(null);
    if (!isEdit) setPage(1);
    triggerReload();
    setToast({
      message: isEdit ? 'Reminder updated successfully.' : 'Reminder scheduled successfully.',
      type: 'success',
    });
  };

  const handleQuickComplete = async (r) => {
    try {
      await reminderService.complete(r._id);
      triggerReload();
      setToast({ message: 'Reminder marked as completed.', type: 'success' });
    } catch (err) {
      setToast({
        message: err.response?.data?.message || 'Could not complete reminder.',
        type: 'error',
      });
    }
  };

  const handleQuickCancel = async (r) => {
    try {
      await reminderService.cancel(r._id);
      triggerReload();
      setToast({ message: 'Reminder cancelled.', type: 'success' });
    } catch (err) {
      setToast({
        message: err.response?.data?.message || 'Could not cancel reminder.',
        type: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await reminderService.delete(deleteTarget._id);
      const deletingLast = reminders.length === 1 && page > 1;
      setDeleteTarget(null);
      setDetailReminder(null);
      if (deletingLast) setPage((p) => p - 1);
      triggerReload();
      setToast({ message: 'Reminder deleted.', type: 'success' });
    } catch (err) {
      setToast({
        message: err.response?.data?.message || 'Failed to delete reminder.',
        type: 'error',
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(total, page * limit);

  return (
    <DashboardLayout breadcrumb="Reminders">
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-bold text-[#1A1A1A] tracking-tight">
              Smart Payment Reminders
            </h1>
            <p className="text-[13.5px] text-[#57534E] mt-0.5">
              Schedule payment follow-ups, track overdue accounts, and prepare customer messages
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditReminder(null);
              setShowFormModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl shadow-sm transition hover:brightness-105 cursor-pointer self-start sm:self-auto"
            style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
          >
            <Plus size={16} />
            Create Reminder
          </button>
        </div>

        {/* 5 Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <SummaryCard
            icon={BellRing}
            label="Total Reminders"
            value={loading ? '—' : summary.total}
            accent="#312E81"
            active={section === 'all'}
            onClick={() => {
              setSection('all');
              setPage(1);
              setFetching(true);
            }}
          />
          <SummaryCard
            icon={Clock}
            label="Today's Reminders"
            value={loading ? '—' : summary.today}
            accent="#047857"
            active={section === 'today'}
            onClick={() => {
              setSection('today');
              setPage(1);
              setFetching(true);
            }}
          />
          <SummaryCard
            icon={Calendar}
            label="Upcoming"
            value={loading ? '—' : summary.upcoming}
            accent="#2563EB"
            active={section === 'upcoming'}
            onClick={() => {
              setSection('upcoming');
              setPage(1);
              setFetching(true);
            }}
          />
          <SummaryCard
            icon={AlertCircle}
            label="Overdue"
            value={loading ? '—' : summary.overdue}
            accent="#C2410C"
            active={section === 'overdue'}
            onClick={() => {
              setSection('overdue');
              setPage(1);
              setFetching(true);
            }}
          />
          <SummaryCard
            icon={CheckCircle2}
            label="Completed"
            value={loading ? '—' : summary.completed}
            accent="#065F46"
            active={section === 'completed'}
            onClick={() => {
              setSection('completed');
              setPage(1);
              setFetching(true);
            }}
          />
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2">
          {SECTION_TABS.map((tab) => {
            const countVal = summary[tab.id] ?? 0;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSection(tab.id);
                  setPage(1);
                  setFetching(true);
                }}
                className={`px-3.5 py-2 rounded-xl text-[13px] font-semibold transition inline-flex items-center gap-2 cursor-pointer ${
                  active
                    ? 'bg-[#047857] text-white shadow-xs'
                    : 'bg-white border border-[#EDEBE8] text-[#57534E] hover:bg-[#FAFAF9]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-[#F5F5F4] text-[#57534E]'
                  }`}
                >
                  {countVal}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-white rounded-2xl border border-[#EDEBE8] p-4 shadow-xs space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E]" />
              <input
                type="text"
                aria-label="Search reminders"
                placeholder="Search customer, phone, or message…"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                  setFetching(true);
                }}
                className="w-full pl-10 pr-9 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none focus:bg-white focus:border-[#047857]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedSearch('');
                    setPage(1);
                    setFetching(true);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A8A29E]"
                >
                  <X size={15} />
                </button>
              )}
            </div>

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
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none focus:border-[#047857]"
              >
                <option value="">All Customers</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 relative">
              <Filter size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E] pointer-events-none" />
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                  setFetching(true);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none focus:border-[#047857]"
              >
                <option value="all">All Statuses</option>
                <option value="scheduled">Scheduled</option>
                <option value="pending">Pending</option>
                <option value="sent">Sent</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="failed">Failed</option>
              </select>
            </div>

            <div className="md:col-span-3 relative">
              <ArrowUpDown size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A8A29E] pointer-events-none" />
              <select
                aria-label="Sort reminders"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                  setFetching(true);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] text-[#1A1A1A] outline-none focus:border-[#047857]"
              >
                <option value="scheduled_asc">Scheduled: Soonest First</option>
                <option value="scheduled_desc">Scheduled: Latest First</option>
                <option value="due_asc">Due Date: Earliest First</option>
                <option value="amount_high">Amount: High to Low</option>
                <option value="amount_low">Amount: Low to High</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5 text-[12.5px] text-[#57534E]">
              <label className="inline-flex items-center gap-2">
                <span>From:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                    setFetching(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] text-[12.5px]"
                />
              </label>
              <label className="inline-flex items-center gap-2">
                <span>To:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                    setFetching(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] text-[12.5px]"
                />
              </label>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#047857] hover:underline"
              >
                <RotateCcw size={13} /> Reset filters
              </button>
            )}
          </div>
        </div>

        {/* List */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-[#EDEBE8] py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 size={28} className="animate-spin text-[#047857]" />
            <p className="text-[13px] text-[#78716C]">Loading reminders…</p>
          </div>
        ) : fetchError ? (
          <div className="bg-white rounded-2xl border border-red-200 py-14 px-6 text-center">
            <p className="text-[15px] font-semibold text-[#1A1A1A] mb-1">Could not load reminders</p>
            <p className="text-[13px] text-[#78716C] mb-5">{fetchError}</p>
            <button
              type="button"
              onClick={triggerReload}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white bg-[#047857]"
            >
              <RotateCcw size={14} /> Try Again
            </button>
          </div>
        ) : reminders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#EDEBE8] py-14 px-6 text-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-[#ECFDF5] flex items-center justify-center mx-auto mb-4">
              <BellRing size={26} className="text-[#047857]" />
            </div>
            <h3 className="text-[18px] font-bold text-[#1A1A1A] mb-1.5">
              {hasActiveFilters ? 'No matching reminders found' : `No ${section === 'all' ? '' : `${section} `}reminders`}
            </h3>
            <p className="text-[13.5px] text-[#78716C] max-w-sm mx-auto mb-6">
              Schedule a payment reminder for customers with an outstanding balance.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditReminder(null);
                setShowFormModal(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
            >
              <Plus size={15} /> Create Reminder
            </button>
          </div>
        ) : (
          <div className={`space-y-3 transition-opacity ${fetching ? 'opacity-65' : 'opacity-100'}`}>
            {reminders.map((r) => {
              const cust = typeof r.customer === 'object' ? r.customer : {};
              const statusMeta = REMINDER_STATUS_META[r.status] || REMINDER_STATUS_META.scheduled;
              const isActive = ['pending', 'scheduled', 'sent'].includes(r.status);
              return (
                <div
                  key={r._id}
                  className="bg-white rounded-2xl border border-[#EDEBE8] p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:border-[#D6D3D1] transition"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => cust._id && navigate(`/customers/${cust._id}`)}
                        className="text-[15.5px] font-bold text-[#1A1A1A] hover:text-[#047857] text-left"
                      >
                        {cust.name || 'Customer'}
                      </button>
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                        style={{
                          background: statusMeta.bg,
                          color: statusMeta.color,
                          borderColor: statusMeta.border,
                        }}
                      >
                        {statusMeta.label}
                      </span>
                      {r.isOverdue && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
                          Overdue {r.overdueDays}d
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#F5F5F4] text-[#57534E]">
                        {REMINDER_CHANNEL_MAP[r.channel]}
                      </span>
                      <span className="text-[11.5px] text-[#78716C]">
                        {REMINDER_TYPE_MAP[r.reminderType]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[#57534E]">
                      <span>
                        Reminder: <strong className="text-[#1A1A1A]">{formatINR(r.amount)}</strong>
                      </span>
                      <span>
                        Remaining Bal: <strong className="text-[#C2410C]">{formatINR(r.remainingBalance)}</strong>
                      </span>
                      <span>
                        Due: <strong>{formatISTDate(r.dueDate)}</strong>
                      </span>
                      <span>
                        Scheduled: <strong>{formatISTDateTime(r.scheduledAt)}</strong>
                      </span>
                    </div>

                    {r.message && (
                      <p className="text-[12.5px] text-[#78716C] line-clamp-1">{r.message}</p>
                    )}
                    {r.autoResolvedReason === 'balance_settled' && (
                      <p className="text-[11.5px] font-medium text-[#047857]">
                        Auto-completed: Customer outstanding balance reached ₹0
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setDetailReminder(r)}
                      title="View details"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-semibold bg-[#FAFAF9] border border-[#E7E5E4] text-[#57534E] hover:bg-[#F5F5F3]"
                    >
                      <Eye size={13} /> Details
                    </button>
                    {r.whatsappUrl && isActive && (
                      <a
                        href={r.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-semibold bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]"
                      >
                        <MessageCircle size={13} /> WhatsApp
                      </a>
                    )}
                    {isActive && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleQuickComplete(r)}
                          title="Mark completed"
                          className="p-2 rounded-xl bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]"
                        >
                          <CheckCircle2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditReminder(r);
                            setShowFormModal(true);
                          }}
                          title="Edit reminder"
                          className="p-2 rounded-xl bg-[#F5F5F4] text-[#57534E] hover:bg-[#E7E5E4]"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickCancel(r)}
                          title="Cancel reminder"
                          className="p-2 rounded-xl bg-amber-50 text-amber-700 hover:bg-amber-100"
                        >
                          <Ban size={14} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(r)}
                      title="Delete reminder"
                      className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Pagination */}
            <div className="bg-white rounded-2xl border border-[#EDEBE8] px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center justify-between sm:justify-start gap-4 text-[12.5px] text-[#78716C]">
                <span>
                  Showing <strong className="text-[#1A1A1A]">{startItem}–{endItem}</strong> of{' '}
                  <strong className="text-[#1A1A1A]">{total}</strong> reminder{total === 1 ? '' : 's'}
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>Rows:</span>
                  <select
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      setPage(1);
                      setFetching(true);
                    }}
                    className="px-2 py-1 rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] text-[12.5px]"
                  >
                    {[10, 20, 30].map((s) => (
                      <option key={s} value={s}>{s}</option>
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
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] text-[12.5px] font-semibold text-[#57534E] disabled:opacity-40"
                >
                  <ChevronLeft size={14} /> Prev
                </button>
                {getPageNumbers(page, totalPages).map((item, idx) =>
                  item === '...' ? (
                    <span key={`e-${idx}`} className="px-2 text-[12.5px] text-[#A8A29E]">…</span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setPage(item);
                        setFetching(true);
                      }}
                      className={`min-w-8 h-8 px-2 rounded-lg text-[12.5px] font-semibold ${
                        item === page ? 'bg-[#047857] text-white' : 'text-[#57534E] hover:bg-[#F5F5F3]'
                      }`}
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
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7E5E4] text-[12.5px] font-semibold text-[#57534E] disabled:opacity-40"
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {showFormModal && (
        <ReminderFormModal
          reminder={editReminder}
          customers={customers}
          onClose={() => {
            setShowFormModal(false);
            setEditReminder(null);
          }}
          onSaved={handleSaved}
        />
      )}

      {detailReminder && (
        <ReminderDetailModal
          reminder={detailReminder}
          onClose={() => setDetailReminder(null)}
          onEdit={(r) => {
            setDetailReminder(null);
            setEditReminder(r);
            setShowFormModal(true);
          }}
          onUpdated={(_updated, msg) => {
            setDetailReminder(null);
            triggerReload();
            setToast({ message: msg, type: 'success' });
          }}
          onDelete={(r) => setDeleteTarget(r)}
        />
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 border border-[#EDEBE8] shadow-2xl">
            <h3 className="text-[17px] font-bold text-[#1A1A1A] mb-2">Delete Reminder</h3>
            <p className="text-[13.5px] text-[#78716C] mb-5">
              Delete this reminder of <strong className="text-[#1A1A1A]">{formatINR(deleteTarget.amount)}</strong> for{' '}
              <strong className="text-[#1A1A1A]">{deleteTarget.customer?.name || 'customer'}</strong>?
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-[#E7E5E4] text-[13px] font-semibold text-[#57534E]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={handleConfirmDelete}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-[13px] font-semibold"
              >
                {deleteLoading ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
