import {
  ArrowDown,
  ArrowUp,
  BarChart2,
  Calendar,
  ChevronDown,
  Clock,
  Eye,
  IndianRupee,
  Loader2,
  MessageCircle,
  Phone,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  LineChart,
  Line,
  PieChart,
  Pie,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  ReferenceLine,
} from 'recharts';
import { useAuth } from '../context/auth-context';
import { useBusiness } from '../context/business-context';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Toast from '../components/ui/Toast';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import customerService from '../services/customerService';
import reminderService from '../services/reminderService';
import transactionService from '../services/transactionService';
import { getDeduped } from '../services/api';
import { REMINDER_CHANNEL_MAP, REMINDER_STATUS_META, buildSafeWhatsAppUrl, formatISTDateTime } from '../utils/reminders';
import { PAYMENT_METHOD_MAP, TRANSACTION_TYPE_MAP, TRANSACTION_TYPE_OPTIONS, formatINR, getBalanceBadge } from '../utils/transactions';
import { validatePhone } from '../utils/validators';
import StatCard from '../components/ui/StatCard';
import Badge from '../components/ui/Badge';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Select from '../components/ui/Select';
import Tilt3D from '../components/ui/Tilt3D';

const EMPTY_SUMMARY = {
  totalCustomers: 0,
  totalCredit: 0,
  totalPayments: 0,
  outstandingBalance: 0,
  totalTransactions: 0,
};

const EMPTY_REMINDER_COUNTS = {
  total: 0,
  today: 0,
  upcoming: 0,
  overdue: 0,
  completed: 0,
  cancelled: 0,
};

const EMPTY_NUMBERS = {
  totalToReceive: 0,
  advanceHeld: 0,
  netPosition: 0,
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ─── IST Helpers ───────────────────────────────────────────────────────────

function getLocalISTGreeting() {
  const istHour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      hour12: false,
    }).format(new Date())
  );
  if (istHour >= 5 && istHour < 12) {
    return { period: 'morning', emoji: '☀️' };
  }
  if (istHour >= 12 && istHour < 17) {
    return { period: 'noon', emoji: '🌤️' };
  }
  return { period: 'evening', emoji: '🌙' };
}

function formatISTTodayDate() {
  return new Date().toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatShortDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

// ─── Shared Components ─────────────────────────────────────────────────────

function PanelHeader({ title, subtitle, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-[#C7D2FE] bg-[#EEF2FF]">
      <div>
        <h3 className="text-[15px] font-semibold text-[#1E1B4B]">{title}</h3>
        <p className="text-[12px] text-[#55557A]">{subtitle}</p>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

function GhostButton({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-[#55557A] font-medium text-sm hover:bg-[#EEF2FF] rounded-lg px-3 py-1.5 transition"
    >
      {children}
    </button>
  );
}

function ViewAllButton({ onClick, t }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn-3d text-sm px-3 py-1.5 h-auto min-h-[36px] font-medium"
    >
      {t('common.viewAll')} <ChevronDown size={12} />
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



// ─── Chart Components ──────────────────────────────────────────────────────

const CHART_COLORS = {
  credit: '#4F46E5',
  payment: '#047857',
  outstanding: '#F59E0B',
  grid: '#C7D2FE',
  text: '#55557A',
};

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#FFFFFF] border border-[#C7D2FE] rounded-[10px] p-3 shadow-[0_14px_24px_rgba(49,46,129,0.18)]" style={{ minWidth: 160 }}>
        <p className="text-[12px] font-medium text-[#1E1B4B]">{label}</p>
        {payload.map((entry, index) => (
          <p key={index} className="text-[12px] font-semibold" style={{ color: entry.color }}>
            {entry.name}: {formatINR(entry.value)}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

function MonthlyCreditPaymentChart({ data, loading, t }) {
  if (loading || !data?.length) {
    return (
      <div className="table-card">
        <div className="p-5">
          <h4 className="text-[13px] font-semibold text-[#1E1B4B] mb-1">{t('dashboard.monthlyCreditVsPayment')}</h4>
          <p className="text-[12px] text-[#55557A] mb-4">{t('dashboard.monthlyCreditVsPaymentDesc')}</p>
          <div className="h-[280px] flex items-center justify-center">
            <div className="animate-pulse rounded-lg bg-[#EEF2FF] w-full h-full" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="table-card">
      <div className="p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="text-[13px] font-semibold text-[#1E1B4B]">{t('dashboard.monthlyCreditVsPayment')}</h4>
            <p className="text-[12px] text-[#55557A]">{t('dashboard.monthlyCreditVsPaymentDesc')}</p>
          </div>
        </div>
        <div className="chart-wrapper">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: CHART_COLORS.text }} axisLine={false} tickFormatter={(v) => formatINR(v)} />
              <YAxis type="category" dataKey="month" tick={{ fontSize: 11, fill: CHART_COLORS.text }} axisLine={false} width={60} />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              <Bar dataKey="credit" name={t('dashboard.credit')} fill={CHART_COLORS.credit} radius={[0, 4, 4, 0]} />
              <Bar dataKey="payment" name={t('dashboard.payment')} fill={CHART_COLORS.payment} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function DailyCollectionTrendsChart({ data, loading, t }) {
  if (loading || !data?.length) {
    return (
      <div className="table-card">
        <div className="p-5">
          <h4 className="text-[13px] font-semibold text-[#1E1B4B] mb-1">{t('dashboard.dailyCollectionTrends')}</h4>
          <p className="text-[12px] text-[#55557A] mb-4">{t('dashboard.dailyCollectionTrendsDesc')}</p>
          <div className="h-[280px] flex items-center justify-center">
            <div className="animate-pulse rounded-lg bg-[#EEF2FF] w-full h-full" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="table-card">
      <div className="p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="text-[13px] font-semibold text-[#1E1B4B]">{t('dashboard.dailyCollectionTrends')}</h4>
            <p className="text-[12px] text-[#55557A]">{t('dashboard.dailyCollectionTrendsDesc')}</p>
          </div>
        </div>
        <div className="chart-wrapper">
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: CHART_COLORS.text }} axisLine={false} />
              <YAxis tick={{ fontSize: 11, fill: CHART_COLORS.text }} axisLine={false} tickFormatter={(v) => formatINR(v)} />
              <Tooltip content={<CustomTooltip />} />
              <Line
                type="monotone"
                dataKey="collections"
                stroke={CHART_COLORS.payment}
                strokeWidth={3}
                dot={{ r: 5, fill: CHART_COLORS.payment, stroke: '#FFFFFF', strokeWidth: 2 }}
                activeDot={{ r: 7, fill: CHART_COLORS.payment }}
              />
              <Area type="monotone" dataKey="collections" fill={CHART_COLORS.payment} opacity={0.1} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function TopOutstandingChart({ data, loading, t }) {
  if (loading || !data?.length) {
    return (
      <div className="table-card">
        <div className="p-5 h-[280px] flex flex-col items-center justify-center">
          <h4 className="text-[13px] font-semibold text-[#1E1B4B]">{t('dashboard.topOutstanding')}</h4>
          <p className="text-[12px] text-[#55557A]">{t('dashboard.topOutstandingDesc')}</p>
          <EmptyState icon={Users} title={t('dashboard.noOutstandingCustomers')} body={t('dashboard.noOutstandingCustomersDesc')} className="mt-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="table-card">
      <div className="p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="text-[13px] font-semibold text-[#1E1B4B]">{t('dashboard.topOutstanding')}</h4>
            <p className="text-[12px] text-[#55557A]">{t('dashboard.topOutstandingDesc')}</p>
          </div>
        </div>
        <div className="chart-wrapper h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={2}
                dataKey="outstandingBalance"
                nameKey="name"
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                labelLine={false}
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={['#4F46E5', '#047857', '#F59E0B', '#B91C1C', '#6366F1'][index % 5]} />
                ))}
              </Pie>
              <Tooltip
                content={<CustomTooltip />}
                formatter={(value) => [formatINR(value), '']}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function PaymentCollectionRateGauge({ rate, loading, t }) {
  const displayRate = loading ? 0 : Math.round(rate);
  const gaugeColor = displayRate >= 80 ? '#047857' : displayRate >= 50 ? '#F59E0B' : '#B91C1C';

  return (
    <div className="card-3d p-5 text-center">
      <div className="relative w-40 h-40 mx-auto mb-4">
        <svg viewBox="0 0 160 160" className="w-full h-full transform -rotate-90">
          <circle
            cx="80"
            cy="80"
            r="70"
            fill="none"
            stroke="#C7D2FE"
            strokeWidth="12"
          />
          <circle
            cx="80"
            cy="80"
            r="70"
            fill="none"
            stroke={gaugeColor}
            strokeWidth="12"
            strokeDasharray={`${displayRate * 4.398} 439.8`}
            strokeLinecap="round"
            className="transition-all duration-1000"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center">
            <p className="text-[32px] font-bold text-[#1E1B4B]" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {loading ? '—' : `${displayRate}%`}
            </p>
            <p className="text-[11px] text-[#55557A]">{t('dashboard.collectionRate')}</p>
          </div>
        </div>
      </div>
      <p className="text-center text-[13px] text-[#55557A] max-w-xs mx-auto">{t('dashboard.collectionRateDesc', { rate: displayRate })}</p>
    </div>
  );
}

// ─── Table Components ──────────────────────────────────────────────────────

function TopOutstandingTable({ customers, loading, navigate, t }) {
  const topCustomers = customers
    .filter((c) => (c.outstandingBalance || 0) > 0)
    .sort((a, b) => (b.outstandingBalance || 0) - (a.outstandingBalance || 0))
    .slice(0, 5);

  if (loading) {
    return (
      <div className="table-card p-5">
        <h4 className="text-[13px] font-semibold text-[#1E1B4B] mb-4">{t('dashboard.topOutstanding')}</h4>
        <LoadingRows count={5} />
      </div>
    );
  }

  if (topCustomers.length === 0) {
    return (
      <div className="table-card p-5">
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <EmptyState icon={Users} title={t('dashboard.noOutstandingCustomers')} body={t('dashboard.noOutstandingCustomersDesc')} className="mb-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="table-card">
      <div className="p-4 flex items-center justify-between">
        <h4 className="text-[13px] font-semibold text-[#1E1B4B]">{t('dashboard.topOutstanding')}</h4>
        <ViewAllButton onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')} t={t} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="w-8"></th>
              <th className="px-4 py-3 text-left text-[11px] font-bold text-[#55557A] uppercase tracking-wider bg-[#EEF2FF]">{t('customers.colCustomer')}</th>
              <th className="hidden sm:table-cell px-4 py-3 text-left text-[11px] font-bold text-[#55557A] uppercase tracking-wider bg-[#EEF2FF]">{t('customers.colPhone')}</th>
              <th className="text-right px-4 py-3 text-[11px] font-bold text-[#55557A] uppercase tracking-wider bg-[#EEF2FF]">{t('dashboard.outstanding')}</th>
            </tr>
          </thead>
          <tbody>
            {topCustomers.map((c, i) => (
              <tr key={c._id} onClick={() => navigate(`/customers/${c._id}`)} className="cursor-pointer hover:bg-[#EEF2FF] transition">
                <td className="px-4 py-3 text-center text-[12px] font-medium text-[#55557A]">{i + 1}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center bg-[#EEF2FF] text-[#4F46E5] font-bold text-xs">
                      {c.name?.charAt(0)?.toUpperCase()}
                    </div>
                    <div>
                      <p className="font-medium text-[#1E1B4B] truncate max-w-[180px] text-sm">{c.name}</p>
                      <p className="text-[11px] text-[#55557A] truncate max-w-[180px]">
                        {c.phone ? `+91 ${c.phone}` : t('customers.noPhoneNumber')}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="hidden sm:table-cell px-4 py-3 text-[12px] text-[#55557A]">
                  {c.phone ? `+91 ${c.phone}` : '—'}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold text-[#1E1B4B]">
                  {formatINR(c.outstandingBalance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RecentTransactionsTable({ transactions, loading, customers, navigate, onAddTransaction, t }) {
  if (loading) {
    return (
      <div className="table-card p-5">
        <h4 className="text-[13px] font-semibold text-[#1E1B4B] mb-4">{t('dashboard.recentTransactions')}</h4>
        <LoadingRows count={5} />
      </div>
    );
  }

  const displayTransactions = transactions.slice(0, 5);

  if (displayTransactions.length === 0) {
    return (
      <div className="table-card p-5">
        <div className="flex flex-col items-center justify-between gap-3 mb-4">
          <div>
            <h4 className="text-[13px] font-semibold text-[#1E1B4B]">{t('dashboard.recentTransactions')}</h4>
          </div>
          {customers.length > 0 && (
            <button type="button" onClick={onAddTransaction} className="btn-3d px-4 py-2 text-sm h-auto min-h-[36px]">
              <Plus size={14} /> {t('dashboard.addTransaction')}
            </button>
          )}
        </div>
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <EmptyState
            icon={BarChart2}
            title={t('dashboard.noTransactions')}
            body={t('dashboard.noTransactionsDesc')}
            className="mb-4"
          />
          {customers.length > 0 && (
            <button type="button" onClick={onAddTransaction} className="btn-3d px-4 py-2 text-sm h-auto min-h-[36px]">
              <Plus size={14} /> {t('dashboard.addFirstTransaction')}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="table-card">
      <div className="p-4 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[13px] font-semibold text-[#1E1B4B]">{t('dashboard.recentTransactions')}</h4>
        <div className="flex items-center gap-2">
          {customers.length > 0 && (
            <button type="button" onClick={onAddTransaction} className="btn-3d px-4 py-2 text-sm h-auto min-h-[36px]">
              <Plus size={14} /> {t('dashboard.addTransaction')}
            </button>
          )}
          <ViewAllButton onClick={() => navigate('/transactions')} t={t} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="px-4 py-3 text-left text-[11px] font-bold text-[#55557A] uppercase tracking-wider bg-[#EEF2FF]">{t('transactions.colCustomer')}</th>
              <th className="hidden md:table-cell px-4 py-3 text-left text-[11px] font-bold text-[#55557A] uppercase tracking-wider bg-[#EEF2FF]">{t('transactions.colType')}</th>
              <th className="hidden lg:table-cell px-4 py-3 text-left text-[11px] font-bold text-[#55557A] uppercase tracking-wider bg-[#EEF2FF]">{t('transactions.colMethod')}</th>
              <th className="hidden sm:table-cell px-4 py-3 text-left text-[11px] font-bold text-[#55557A] uppercase tracking-wider bg-[#EEF2FF]">{t('transactions.colDate')}</th>
              <th className="text-right px-4 py-3 text-[11px] font-bold text-[#55557A] uppercase tracking-wider bg-[#EEF2FF]">{t('transactions.colAmount')}</th>
            </tr>
          </thead>
          <tbody>
            {displayTransactions.map((tx) => {
              const meta = TRANSACTION_TYPE_MAP[tx.type] || TRANSACTION_TYPE_OPTIONS[0];
              const cust = typeof tx.customer === 'object' ? tx.customer : null;
              return (
                <tr key={tx._id} onClick={cust ? () => navigate(`/customers/${cust._id}`) : undefined} className={cust ? 'cursor-pointer' : ''}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {cust && (
                        <div className="w-7 h-7 rounded-full flex items-center justify-center bg-[#EEF2FF] text-[#4F46E5] font-bold text-[10px]">
                          {cust.name?.charAt(0)?.toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="font-medium text-[#1E1B4B] truncate max-w-[160px] text-sm">
                          {cust?.name || t('dashboard.customer')}
                        </p>
                        {tx.description && (
                          <p className="text-[11px] text-[#55557A] truncate max-w-[160px]">
                            {tx.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="hidden md:table-cell px-4 py-3">
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold" style={{ background: '#EEF2FF', color: '#4F46E5' }}>
                      {meta.shortLabel}
                    </span>
                  </td>
                  <td className="hidden lg:table-cell px-4 py-3 text-[12px] text-[#55557A]">
                    {PAYMENT_METHOD_MAP[tx.paymentMethod] || tx.paymentMethod}
                  </td>
                  <td className="hidden sm:table-cell px-4 py-3 text-[12px] text-[#55557A]">
                    {formatShortDate(tx.transactionDate)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-[#1E1B4B]" style={{ color: meta.badgeText }}>
                    {meta.amountPrefix}{formatINR(tx.amount)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Reminders ─────────────────────────────────────────────────────────────

function UpcomingReminders({ reminders, loading, onCreateReminder, onViewAll, navigate, t }) {
  const upcoming = reminders
    .filter((r) => r.status === 'scheduled' || r.status === 'pending')
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))
    .slice(0, 5);

  if (loading) {
    return (
      <div className="table-card p-5">
        <h4 className="text-[13px] font-semibold text-[#1E1B4B] mb-4">{t('dashboard.upcomingReminders')}</h4>
        <LoadingRows count={3} />
      </div>
    );
  }

  return (
    <div className="table-card">
      <div className="p-4 flex items-center justify-between gap-2">
        <h4 className="text-[13px] font-semibold text-[#1E1B4B]">{t('dashboard.upcomingReminders')}</h4>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onCreateReminder} className="btn-3d px-4 py-2 text-sm h-auto min-h-[36px]">
            <Plus size={14} /> {t('dashboard.createReminder')}
          </button>
          <ViewAllButton onClick={onViewAll} t={t} />
        </div>
      </div>
      {upcoming.length === 0 ? (
        <div className="p-5 flex flex-col items-center justify-center text-center">
          <EmptyState
            icon={Clock}
            title={t('dashboard.noUpcomingReminders')}
            body={t('dashboard.noUpcomingRemindersDesc')}
            className="mb-4"
          />
          <button type="button" onClick={onCreateReminder} className="btn-3d px-4 py-2 text-sm h-auto min-h-[36px]">
            <Plus size={14} /> {t('dashboard.createReminder')}
          </button>
        </div>
      ) : (
        <div className="p-4 border-t border-[#C7D2FE] space-y-2">
          {upcoming.map((r) => {
            const meta = REMINDER_STATUS_META[r.status] || REMINDER_STATUS_META.scheduled;
            const cust = typeof r.customer === 'object' ? r.customer : null;
            return (
              <div
                key={r._id}
                className="flex items-center justify-between gap-3 p-3 rounded-lg hover:bg-[#EEF2FF] transition cursor-pointer"
                onClick={cust ? () => navigate(`/customers/${cust._id}`) : undefined}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {cust && (
                      <span className="font-medium text-[#1E1B4B] truncate">{cust.name}</span>
                    )}
                    <span
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold"
                      style={{ background: meta.bg, color: meta.color, border: `1px solid ${meta.border}` }}
                    >
                      {meta.label}
                    </span>
                    {r.isOverdue && (
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold" style={{ background: 'var(--danger-soft)', color: '#B91C1C', border: '1px solid #FECACA' }}>
                        {t('dashboard.overdue')}
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] text-[#55557A] mt-1 truncate">
                    {REMINDER_CHANNEL_MAP[r.channel]} · {t('dashboard.scheduled')} {formatISTDateTime(r.scheduledAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-[#1E1B4B] text-sm">
                    {formatINR(r.amount)}
                  </span>
                  {cust && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); navigate(`/customers/${cust._id}`); }}
                      className="p-1.5 text-[#55557A] hover:text-[#4F46E5] rounded hover:bg-[#EEF2FF] transition"
                      aria-label={t('customers.viewDetails')}
                    >
                      <Eye size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Summary Cards Row ─────────────────────────────────────────────────────

function SummaryCardsRow({ summary, numbers, reminderCounts, loading, error, navigate, t }) {
  return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          icon={Users}
          label={t('dashboard.totalCustomers')}
          value={loading || error ? '—' : summary.totalCustomers ?? 0}
          desc={t('dashboard.totalCustomersDesc')}
          onClick={() => navigate('/customers')}
        />
        <StatCard
          icon={TrendingUp}
          label={t('dashboard.totalOutstanding')}
          value={loading || error ? '—' : formatINR(summary.outstandingBalance)}
          desc={t('dashboard.totalOutstandingDesc')}
          accent="due"
          onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')}
        />
        <StatCard
          icon={ArrowDown}
          label={t('dashboard.totalPayments')}
          value={loading || error ? '—' : formatINR(summary.totalPayments)}
          desc={t('dashboard.totalPaymentsDesc')}
          accent="received"
          onClick={() => navigate('/transactions?type=payment')}
        />
        <StatCard
          icon={ArrowUp}
          label={t('dashboard.totalCredit')}
          value={loading || error ? '—' : formatINR(summary.totalCredit)}
          desc={t('dashboard.totalCreditDesc')}
          onClick={() => navigate('/transactions?type=credit')}
        />
        <StatCard
          icon={IndianRupee}
          label={t('dashboard.totalToReceive')}
          value={loading || error ? '—' : formatINR(numbers.totalToReceive)}
          desc={t('dashboard.totalToReceiveDesc')}
          accent="due"
          onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')}
        />
        <StatCard
          icon={BarChart2}
          label={t('dashboard.advanceHeld')}
          value={loading || error ? '—' : formatINR(numbers.advanceHeld)}
          desc={t('dashboard.advanceHeldDesc')}
          onClick={() => navigate('/customers?filter=advance&sort=balance_asc')}
        />
        <StatCard
          icon={TrendingUp}
          label={t('dashboard.netPosition')}
          value={loading || error ? '—' : formatINR(numbers.netPosition)}
          desc={t('dashboard.netPositionDesc')}
          onClick={() => navigate('/analytics')}
        />
        <StatCard
          icon={Clock}
          label={t('dashboard.todaysReminders')}
          value={loading || error ? '—' : reminderCounts.today}
          desc={t('dashboard.todaysRemindersDesc')}
          onClick={() => navigate('/reminders?section=today')}
        />
      </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { version, activeBusinessId } = useBusiness();
  const navigate = useNavigate();

  const [customers, setCustomers] = useState([]);
  const [customerCount, setCustomerCount] = useState(0);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [numbers, setNumbers] = useState(EMPTY_NUMBERS);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [reminderCounts, setReminderCounts] = useState(EMPTY_REMINDER_COUNTS);
  const [greetingData, setGreetingData] = useState(null);
  const [recentReminders, setRecentReminders] = useState([]);
  const [monthlyChartData, setMonthlyChartData] = useState([]);
  const [dailyChartData, setDailyChartData] = useState([]);
  const [collectionRate, setCollectionRate] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const [showTxModal, setShowTxModal] = useState(false);
  const [showRemModal, setShowRemModal] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      // Do not request any business-scoped data until a business is selected.
      // Firing while activeBizId is empty sends no x-business-id header, so the
      // backend requireBusinessScope middleware returns HTTP 400.
      if (!activeBusinessId) return;
      try {
        const results = await Promise.allSettled([
          getDeduped('/customers'),
          getDeduped('/transactions/summary'),
          getDeduped('/transactions/numbers'),
          getDeduped('/reminders/dashboard-summary', { params: { syncGreeting: 'true' } }),
          getDeduped('/analytics/monthly-credit-payment'),
          getDeduped('/analytics/daily-collections'),
          getDeduped('/analytics/collection-rate'),
        ]);

        if (cancelled) return;

        const [custResult, sumResult, numResult, remResult, monthlyResult, dailyResult, rateResult] = results;

        if (custResult.status === 'fulfilled') {
          setCustomerCount(custResult.value.data.count ?? 0);
          setCustomers(custResult.value.data.customers || []);
        }
        if (sumResult.status === 'fulfilled') {
          setSummary(sumResult.value.data.summary || EMPTY_SUMMARY);
          setRecentTransactions(sumResult.value.data.recentTransactions || []);
        }
        if (numResult.status === 'fulfilled') {
          setNumbers(numResult.value.data.numbers || EMPTY_NUMBERS);
        }
        if (remResult.status === 'fulfilled') {
          setReminderCounts(remResult.value.data.counts || EMPTY_REMINDER_COUNTS);
          setGreetingData(remResult.value.data.greeting || null);
          setRecentReminders(remResult.value.data.recentActivity || []);
        }
        if (monthlyResult.status === 'fulfilled') {
          setMonthlyChartData(monthlyResult.value.data.monthly || []);
        }
        if (dailyResult.status === 'fulfilled') {
          setDailyChartData(dailyResult.value.data.daily || []);
        }
        if (rateResult.status === 'fulfilled') {
          setCollectionRate(rateResult.value.data.rate || 0);
        }

        setError(false);
      } catch (err) {
        if (!cancelled) {
          console.error('[Dashboard] fetchData error:', err);
          setError(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchData();

    return () => {
      cancelled = true;
    };
  }, [refreshTick, version, activeBusinessId]);

  const handleTransactionSaved = () => {
    setShowTxModal(false);
    setRefreshTick((n) => n + 1);
    setToast({ message: t('dashboard.toastTransactionRecorded'), type: 'success' });
  };

  const handleReminderSaved = () => {
    setShowRemModal(false);
    setRefreshTick((n) => n + 1);
    setToast({ message: t('dashboard.toastReminderScheduled'), type: 'success' });
  };

  const fallbackGreeting = getLocalISTGreeting();
  const greeting = greetingData || fallbackGreeting;
  const greetingPeriod = greeting.period || 'morning';
  const greetingTitle =
    greetingPeriod === 'noon'
      ? t('dashboard.greetingNoonTitle')
      : greetingPeriod === 'evening'
        ? t('dashboard.greetingEveningTitle')
        : t('dashboard.greetingMorningTitle');
  const greetingHeadline =
    greetingPeriod === 'noon'
      ? t('dashboard.greetingNoonHeadline')
      : greetingPeriod === 'evening'
        ? t('dashboard.greetingEveningHeadline')
        : t('dashboard.greetingMorningHeadline');

  const tileStyle = {
    background: '#FFFFFF',
    boxShadow: 'inset 0 1px 0 #FFFFFF, 0 12px 22px -18px rgba(49,46,129,0.1)',
    borderRadius: '18px',
    border: '1px solid #C7D2FE',
  };

  const highlightTileClass =
    'px-4 py-3 w-full text-left cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]/60 group';

  return (
    <DashboardLayout showVoiceBar>
      <div className="space-y-6">
        {/* IST Time-based Greeting Banner */}
        <div className="card-3d p-5 sm:p-6 rounded-[18px]">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-[26px] sm:text-[30px] font-bold leading-tight text-[#1E1B4B]">
                {greetingTitle}, {user?.name?.split(' ')[0]} {' '}
                <span className="select-none">{greeting.emoji}</span>
              </h1>
              <p className="text-[14px] font-medium mt-1 text-[#4F46E5]">{greetingHeadline}</p>
              <p className="text-[12.5px] mt-0.5 text-[#55557A]">{formatISTTodayDate()} (IST)</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowRemModal(true)}
                className="btn-3d px-4 py-2 text-sm h-auto min-h-[36px] font-medium"
              >
                <Clock size={16} /> {t('dashboard.createReminder')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/reminders')}
                className="btn-3d px-4 py-2 text-sm h-auto min-h-[36px] font-medium border border-[#C7D2FE] bg-[#FFFFFF] text-[#1E1B4B]"
              >
                {t('dashboard.openReminders')} <ChevronDown size={14} />
              </button>
            </div>
          </div>

          {/* Contextual IST Highlight Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-[#C7D2FE]">
            <button
              type="button"
              onClick={() => navigate('/reminders?section=today')}
              className={highlightTileClass}
              style={tileStyle}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium truncate text-[#55557A]">
                  {greetingPeriod === 'noon' ? t('dashboard.remainingRemindersToday') : t('dashboard.todaysReminders')}
                </p>
                <ChevronDown size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition text-[#4F46E5]" />
              </div>
              <p className="text-[20px] font-bold mt-1 text-[#1E1B4B]">
                {loading ? '—' : greeting.todaysRemindersCount ?? reminderCounts.today}
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                navigate(
                  greetingPeriod === 'noon'
                    ? '/transactions?type=payment&dateRange=today'
                    : '/customers?filter=pending_payments&sort=balance_desc'
                )
              }
              className={highlightTileClass}
              style={tileStyle}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium truncate text-[#55557A]">
                  {greetingPeriod === 'noon' ? t('dashboard.paymentsReceivedToday') : t('dashboard.pendingCustomerPayments')}
                </p>
                <ChevronDown size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition text-[#047857]" />
              </div>
              <p className="text-[20px] font-bold mt-1 text-[#047857]">
                {loading
                  ? '—'
                  : greetingPeriod === 'noon'
                    ? formatINR(greeting.paymentsReceivedToday ?? 0)
                    : greeting.pendingCustomerPaymentsCount ?? 0}
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/reminders?section=overdue')}
              className={highlightTileClass}
              style={tileStyle}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium truncate text-[#55557A]">
                  {t('dashboard.overdueAccounts')}
                </p>
                <ChevronDown size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition text-[#B91C1C]" />
              </div>
              <p className="text-[20px] font-bold mt-1 text-[#B91C1C]">
                {loading ? '—' : greeting.overdueAccountsCount ?? reminderCounts.overdue}
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')}
              className={highlightTileClass}
              style={tileStyle}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium truncate text-[#55557A]">
                  {greetingPeriod === 'noon' ? t('dashboard.pendingFollowUps') : t('dashboard.totalOutstandingAmount')}
                </p>
                <ChevronDown size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition text-[#4F46E5]" />
              </div>
              <p className="text-[20px] font-bold mt-1 text-[#1E1B4B]">
                {loading
                  ? '—'
                  : greetingPeriod === 'noon'
                    ? greeting.pendingCustomerPaymentsCount ?? 0
                    : formatINR(greeting.totalOutstandingAmount ?? summary.outstandingBalance)}
              </p>
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <SummaryCardsRow
          summary={summary}
          numbers={numbers}
          reminderCounts={reminderCounts}
          loading={loading}
          error={error}
          navigate={navigate}
          t={t}
        />

        {/* Charts Row */}
        <div className="grid lg:grid-cols-2 gap-5">
          <MonthlyCreditPaymentChart
            data={monthlyChartData}
            loading={loading}
            t={t}
          />
          <DailyCollectionTrendsChart
            data={dailyChartData}
            loading={loading}
            t={t}
          />
        </div>

        {/* Tables Row */}
        <div className="grid lg:grid-cols-2 gap-5">
          <TopOutstandingTable
            customers={customers}
            loading={loading}
            navigate={navigate}
            t={t}
          />
          <RecentTransactionsTable
            transactions={recentTransactions}
            loading={loading}
            customers={customers}
            navigate={navigate}
            onAddTransaction={() => setShowTxModal(true)}
            t={t}
          />
        </div>

        {/* Bottom Row: Collection Stats, Reminders, Collection Rate */}
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="card-3d p-5 flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 rounded-[14px] flex items-center justify-center mb-3 bg-[#EEF2FF] text-[#4F46E5] shadow-[0_4px_0_rgba(49,46,129,0.25)]">
                  <BarChart2 size={24} />
                </div>
                <p className="text-[28px] font-bold text-[#1E1B4B]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {loading ? '—' : summary.totalTransactions || 0}
                </p>
                <p className="text-[13px] text-[#55557A] mt-1">{t('dashboard.totalTransactions')}</p>
                <p className="text-[12px] text-[#55557A] mt-2 max-w-xs">{t('dashboard.totalTransactionsDesc')}</p>
              </div>
              <div className="card-3d p-5 flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 rounded-[14px] flex items-center justify-center mb-3 bg-[var(--primary-soft)] text-[#047857] shadow-[0_4px_0_rgba(4,120,87,0.25)]">
                  <IndianRupee size={24} />
                </div>
                <p className="text-[28px] font-bold text-[#1E1B4B]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {loading ? '—' : formatINR(numbers.totalToReceive)}
                </p>
                <p className="text-[13px] text-[#55557A] mt-1">{t('dashboard.totalToReceive')}</p>
                <p className="text-[12px] text-[#55557A] mt-2 max-w-xs">{t('dashboard.totalToReceiveDesc')}</p>
              </div>
              <div className="card-3d p-5 flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 rounded-[14px] flex items-center justify-center mb-3 bg-[#FFFBEB] text-[#F59E0B] shadow-[0_4px_0_rgba(245,158,11,0.25)]">
                  <Clock size={24} />
                </div>
                <p className="text-[28px] font-bold text-[#1E1B4B]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {loading ? '—' : reminderCounts.total}
                </p>
                <p className="text-[13px] text-[#55557A] mt-1">{t('dashboard.totalReminders')}</p>
                <p className="text-[12px] text-[#55557A] mt-2 max-w-xs">{t('dashboard.totalRemindersDesc')}</p>
              </div>
              <div className="card-3d p-5 flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 rounded-[14px] flex items-center justify-center mb-3 bg-[#EEF2FF] text-[#4F46E5] shadow-[0_4px_0_rgba(49,46,129,0.25)]">
                  <Users size={24} />
                </div>
                <p className="text-[28px] font-bold text-[#1E1B4B]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {loading ? '—' : summary.totalCustomers || 0}
                </p>
                <p className="text-[13px] text-[#55557A] mt-1">{t('dashboard.totalCustomers')}</p>
                <p className="text-[12px] text-[#55557A] mt-2 max-w-xs">{t('dashboard.totalCustomersDesc')}</p>
              </div>
            </div>

            <UpcomingReminders
              reminders={recentReminders}
              loading={loading}
              onCreateReminder={() => setShowRemModal(true)}
              onViewAll={() => navigate('/reminders')}
              navigate={navigate}
              t={t}
            />
          </div>

          <div className="space-y-5">
            <PaymentCollectionRateGauge
              rate={collectionRate}
              loading={loading}
              t={t}
            />
            <div className="card-3d p-5">
              <h4 className="text-[13px] font-semibold text-[#1E1B4B] mb-3">{t('dashboard.quickActions')}</h4>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowTxModal(true)}
                  className="btn-3d w-full justify-start px-4 py-2.5 text-sm h-auto min-h-[36px] font-medium"
                >
                  <Plus size={16} /> {t('dashboard.recordTransaction')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowRemModal(true)}
                  className="btn-3d w-full justify-start px-4 py-2.5 text-sm h-auto min-h-[36px] font-medium border border-[#C7D2FE] bg-[#FFFFFF] text-[#1E1B4B]"
                >
                  <Clock size={16} /> {t('dashboard.createReminder')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/customers')}
                  className="btn-3d w-full justify-start px-4 py-2.5 text-sm h-auto min-h-[36px] font-medium border border-[#C7D2FE] bg-[#FFFFFF] text-[#1E1B4B]"
                >
                  <Users size={16} /> {t('dashboard.addCustomer')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/analytics')}
                  className="btn-3d w-full justify-start px-4 py-2.5 text-sm h-auto min-h-[36px] font-medium text-[#55557A] hover:text-[#4F46E5]"
                >
                  <BarChart2 size={16} /> {t('dashboard.viewAnalytics')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showTxModal && (
        <TransactionFormModal
          customers={customers}
          onClose={() => setShowTxModal(false)}
          onSaved={handleTransactionSaved}
        />
      )}

      {showRemModal && (
        <ReminderFormModal
          customers={customers}
          onClose={() => setShowRemModal(false)}
          onSaved={handleReminderSaved}
        />
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
