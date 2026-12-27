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
    <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-[var(--color-border)] bg-[var(--color-bg)]">
      <div>
        <h3 className="text-[15px] font-semibold text-[var(--color-text-primary)]">{title}</h3>
        <p className="text-[12px] text-[var(--color-text-muted)]">{subtitle}</p>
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
      className="btn btn-ghost btn-sm"
      style={{ color: 'var(--color-text-secondary)' }}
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
      className="btn btn-secondary btn-sm"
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

function MetricCard({
  icon: Icon,
  label,
  value,
  metricColor = 'var(--primary)',
  metricIconBg = 'var(--primary-soft)',
  metricIconColor = 'var(--primary)',
  trend,
  trendLabel,
  description,
  onClick,
  tooltip,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`metric-card ${onClick ? 'cursor-pointer' : ''}`}
      style={{ '--metric-color': metricColor, '--metric-icon-bg': metricIconBg, '--metric-icon-color': metricIconColor }}
      disabled={!onClick}
    >
      <div className="metric-header">
        <div className="metric-icon" style={{ background: metricIconBg, color: metricIconColor }}>
          <Icon size={22} />
        </div>
        {trend !== undefined && (
          <div className={`metric-trend ${trend >= 0 ? 'positive' : 'negative'}`}>
            <span>{trend >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}</span>
            <span>{Math.abs(trend)}%</span>
          </div>
        )}
      </div>
      <div className="metric-value" style={{ color: 'var(--color-text-primary)' }}>
        {value != null ? value : <span className="skeleton skeleton-title" />}
      </div>
      <p className="metric-label">{label}</p>
      {description && <p className="metric-description">{description}</p>}
      {trendLabel && <p className="metric-description" style={{ color: trend >= 0 ? 'var(--success-text)' : 'var(--danger-text)' }}>{trendLabel}</p>}
      {tooltip && <div className="absolute top-4 right-4 text-[var(--color-text-muted)]" style={{ fontSize: '10px' }}>{tooltip}</div>}
    </button>
  );
}

// ─── Chart Components ──────────────────────────────────────────────────────

const CHART_COLORS = {
  credit: '#7C3AED',
  payment: '#059669',
  outstanding: '#D97706',
  grid: '#E8D9F5',
  text: '#8A8FA8',
};

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-3 shadow-xl" style={{ minWidth: 160 }}>
        <p className="text-[12px] font-medium text-[var(--color-text-primary)]">{label}</p>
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
      <div className="chart-container">
        <div className="chart-header">
          <div>
            <h4 className="chart-title">{t('dashboard.monthlyCreditVsPayment')}</h4>
            <p className="chart-subtitle">{t('dashboard.monthlyCreditVsPaymentDesc')}</p>
          </div>
        </div>
        <div className="chart-wrapper">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={Array.from({ length: 6 }, (_, i) => ({ month: MONTHS[i], credit: 0, payment: 0 }))}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: CHART_COLORS.text }} axisLine={false} />
              <YAxis tick={{ fontSize: 11, fill: CHART_COLORS.text }} axisLine={false} tickFormatter={(v) => formatINR(v)} />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              <Bar dataKey="credit" name={t('dashboard.credit')} fill={CHART_COLORS.credit} radius={[4, 4, 0, 0]} />
              <Bar dataKey="payment" name={t('dashboard.payment')} fill={CHART_COLORS.payment} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  }

  return (
    <div className="chart-container">
      <div className="chart-header">
        <div>
          <h4 className="chart-title">{t('dashboard.monthlyCreditVsPayment')}</h4>
          <p className="chart-subtitle">{t('dashboard.monthlyCreditVsPaymentDesc')}</p>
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
  );
}

function DailyCollectionTrendsChart({ data, loading, t }) {
  if (loading || !data?.length) {
    return (
      <div className="chart-container">
        <div className="chart-header">
          <div>
            <h4 className="chart-title">{t('dashboard.dailyCollectionTrends')}</h4>
            <p className="chart-subtitle">{t('dashboard.dailyCollectionTrendsDesc')}</p>
          </div>
        </div>
        <div className="chart-wrapper">
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={Array.from({ length: 7 }, (_, i) => ({ day: MONTHS[i].slice(0, 3), collections: 0 }))}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: CHART_COLORS.text }} axisLine={false} />
              <YAxis tick={{ fontSize: 11, fill: CHART_COLORS.text }} axisLine={false} tickFormatter={(v) => formatINR(v)} />
              <Tooltip content={<CustomTooltip />} />
              <Line
                type="monotone"
                dataKey="collections"
                stroke={CHART_COLORS.payment}
                strokeWidth={3}
                dot={{ r: 5, fill: CHART_COLORS.payment, stroke: 'white', strokeWidth: 2 }}
                activeDot={{ r: 7, fill: CHART_COLORS.payment }}
              />
              <Area type="monotone" dataKey="collections" fill={CHART_COLORS.payment} opacity={0.1} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  }

  return (
    <div className="chart-container">
      <div className="chart-header">
        <div>
          <h4 className="chart-title">{t('dashboard.dailyCollectionTrends')}</h4>
          <p className="chart-subtitle">{t('dashboard.dailyCollectionTrendsDesc')}</p>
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
              dot={{ r: 5, fill: CHART_COLORS.payment, stroke: 'white', strokeWidth: 2 }}
              activeDot={{ r: 7, fill: CHART_COLORS.payment }}
            />
            <Area type="monotone" dataKey="collections" fill={CHART_COLORS.payment} opacity={0.1} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function TopOutstandingChart({ data, loading, t }) {
  if (loading || !data?.length) {
    return (
      <div className="chart-container">
        <div className="chart-header">
          <div>
            <h4 className="chart-title">{t('dashboard.topOutstanding')}</h4>
            <p className="chart-subtitle">{t('dashboard.topOutstandingDesc')}</p>
          </div>
        </div>
        <div className="chart-wrapper h-[280px] flex items-center justify-center">
          <EmptyState
            icon={Users}
            title={t('dashboard.noOutstandingCustomers')}
            body={t('dashboard.noOutstandingCustomersDesc')}
            className="w-full"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="chart-container">
      <div className="chart-header">
        <div>
          <h4 className="chart-title">{t('dashboard.topOutstanding')}</h4>
          <p className="chart-subtitle">{t('dashboard.topOutstandingDesc')}</p>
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
                <Cell key={`cell-${index}`} fill={`hsl(${(index * 45) % 360}, 65%, 55%)`} />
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
  );
}

function PaymentCollectionRateGauge({ rate, loading, t }) {
  const displayRate = loading ? 0 : Math.round(rate);
  const gaugeColor = displayRate >= 80 ? 'var(--success)' : displayRate >= 50 ? 'var(--warning)' : 'var(--danger)';

  return (
    <div className="card">
      <div className="card-content flex flex-col items-center justify-center py-10">
        <div className="relative w-40 h-40 mb-6">
          <svg viewBox="0 0 160 160" className="w-full h-full transform -rotate-90">
            <circle
              cx="80"
              cy="80"
              r="70"
              fill="none"
              stroke="var(--color-border)"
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
              <p className="text-[32px] font-bold text-[var(--color-text-primary)]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {loading ? '—' : `${displayRate}%`}
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">{t('dashboard.collectionRate')}</p>
            </div>
          </div>
        </div>
        <p className="text-center text-[13px] text-[var(--color-text-secondary)] max-w-xs">
          {t('dashboard.collectionRateDesc', { rate: displayRate })}
        </p>
      </div>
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
      <div className="card">
        <div className="card-header">
          <h4 className="card-title">{t('dashboard.topOutstanding')}</h4>
        </div>
        <div className="table-container">
          <LoadingRows count={5} />
        </div>
      </div>
    );
  }

  if (topCustomers.length === 0) {
    return (
      <div className="card">
        <div className="card-header">
          <h4 className="card-title">{t('dashboard.topOutstanding')}</h4>
        </div>
        <div className="card-content">
          <EmptyState
            icon={Users}
            title={t('dashboard.noOutstandingCustomers')}
            body={t('dashboard.noOutstandingCustomersDesc')}
            className="py-8"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <h4 className="card-title">{t('dashboard.topOutstanding')}</h4>
        <ViewAllButton onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')} t={t} />
      </div>
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th className="w-8"></th>
              <th>{t('customers.colCustomer')}</th>
              <th className="hidden sm:table-cell">{t('customers.colPhone')}</th>
              <th className="text-right">{t('dashboard.outstanding')}</th>
            </tr>
          </thead>
          <tbody>
            {topCustomers.map((c, i) => (
              <tr key={c._id} onClick={() => navigate(`/customers/${c._id}`)} className="cursor-pointer">
                <td className="text-center text-[12px] font-medium text-[var(--color-text-muted)]">{i + 1}</td>
                <td>
                  <div className="flex items-center gap-3">
                    <div className="avatar avatar-sm" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                      {c.name?.charAt(0)?.toUpperCase()}
                    </div>
                    <div>
                      <p className="font-medium text-[var(--color-text-primary)] truncate max-w-[180px]">{c.name}</p>
                      <p className="text-[11px] text-[var(--color-text-muted)] truncate max-w-[180px]">
                        {c.phone ? `+91 ${c.phone}` : t('customers.noPhoneNumber')}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="hidden sm:table-cell text-[13px] text-[var(--color-text-secondary)]">
                  {c.phone ? `+91 ${c.phone}` : '—'}
                </td>
                <td className="text-right font-mono font-semibold text-[var(--color-text-primary)]">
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
      <div className="card">
        <div className="card-header">
          <h4 className="card-title">{t('dashboard.recentTransactions')}</h4>
        </div>
        <div className="table-container">
          <LoadingRows count={5} />
        </div>
      </div>
    );
  }

  const displayTransactions = transactions.slice(0, 5);

  if (displayTransactions.length === 0) {
    return (
      <div className="card">
        <div className="card-header">
          <h4 className="card-title">{t('dashboard.recentTransactions')}</h4>
          {customers.length > 0 && (
            <button type="button" onClick={onAddTransaction} className="btn btn-primary btn-sm">
              <Plus size={14} /> {t('dashboard.addTransaction')}
            </button>
          )}
        </div>
        <div className="card-content">
          <EmptyState
            icon={BarChart2}
            title={t('dashboard.noTransactions')}
            body={t('dashboard.noTransactionsDesc')}
            action={
              customers.length > 0 && (
                <button type="button" onClick={onAddTransaction} className="btn btn-primary">
                  <Plus size={14} /> {t('dashboard.addFirstTransaction')}
                </button>
              )
            }
            className="py-8"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <h4 className="card-title">{t('dashboard.recentTransactions')}</h4>
        <div className="flex items-center gap-2">
          {customers.length > 0 && (
            <button type="button" onClick={onAddTransaction} className="btn btn-primary btn-sm">
              <Plus size={14} /> {t('dashboard.addTransaction')}
            </button>
          )}
          <ViewAllButton onClick={() => navigate('/transactions')} t={t} />
        </div>
      </div>
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>{t('transactions.colCustomer')}</th>
              <th className="hidden md:table-cell">{t('transactions.colType')}</th>
              <th className="hidden lg:table-cell">{t('transactions.colMethod')}</th>
              <th className="hidden sm:table-cell">{t('transactions.colDate')}</th>
              <th className="text-right">{t('transactions.colAmount')}</th>
            </tr>
          </thead>
          <tbody>
            {displayTransactions.map((tx) => {
              const meta = TRANSACTION_TYPE_MAP[tx.type] || TRANSACTION_TYPE_OPTIONS[0];
              const cust = typeof tx.customer === 'object' ? tx.customer : null;
              return (
                <tr key={tx._id} onClick={cust ? () => navigate(`/customers/${cust._id}`) : undefined} className={cust ? 'cursor-pointer' : ''}>
                  <td>
                    <div className="flex items-center gap-2">
                      {cust && (
                        <div className="avatar avatar-xs" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                          {cust.name?.charAt(0)?.toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="font-medium text-[var(--color-text-primary)] truncate max-w-[160px]">
                          {cust?.name || t('dashboard.customer')}
                        </p>
                        {tx.description && (
                          <p className="text-[11px] text-[var(--color-text-muted)] truncate max-w-[160px]">
                            {tx.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="hidden md:table-cell">
                    <span className="badge" style={{
                      background: meta.badgeBg,
                      color: meta.badgeText,
                      borderColor: meta.badgeBorder,
                    }}>
                      {meta.shortLabel}
                    </span>
                  </td>
                  <td className="hidden lg:table-cell text-[12px] text-[var(--color-text-secondary)]">
                    {PAYMENT_METHOD_MAP[tx.paymentMethod] || tx.paymentMethod}
                  </td>
                  <td className="hidden sm:table-cell text-[12px] text-[var(--color-text-muted)]">
                    {formatShortDate(tx.transactionDate)}
                  </td>
                  <td className="text-right font-mono text-[var(--color-text-primary)]" style={{ color: meta.badgeText }}>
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
      <div className="card">
        <div className="card-header">
          <h4 className="card-title">{t('dashboard.upcomingReminders')}</h4>
        </div>
        <div className="p-5 space-y-3">
          <LoadingRows count={3} />
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <h4 className="card-title">{t('dashboard.upcomingReminders')}</h4>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onCreateReminder} className="btn btn-primary btn-sm">
            <Plus size={14} /> {t('dashboard.createReminder')}
          </button>
          <ViewAllButton onClick={onViewAll} t={t} />
        </div>
      </div>
      {upcoming.length === 0 ? (
        <div className="card-content">
          <EmptyState
            icon={Clock}
            title={t('dashboard.noUpcomingReminders')}
            body={t('dashboard.noUpcomingRemindersDesc')}
            action={
              <button type="button" onClick={onCreateReminder} className="btn btn-primary">
                <Plus size={14} /> {t('dashboard.createReminder')}
              </button>
            }
            className="py-8"
          />
        </div>
      ) : (
        <div className="p-5 space-y-3 border-t border-[var(--color-border)]">
          {upcoming.map((r) => {
            const meta = REMINDER_STATUS_META[r.status] || REMINDER_STATUS_META.scheduled;
            const cust = typeof r.customer === 'object' ? r.customer : null;
            return (
              <div
                key={r._id}
                className="flex items-center justify-between gap-3 p-3 rounded-lg hover:bg-[var(--color-surface-hover)] transition"
                onClick={cust ? () => navigate(`/customers/${cust._id}`) : undefined}
                style={{ cursor: cust ? 'pointer' : 'default' }}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {cust && (
                      <span className="font-medium text-[var(--color-text-primary)] truncate">{cust.name}</span>
                    )}
                    <span
                      className="badge"
                      style={{
                        background: meta.bg,
                        color: meta.color,
                        borderColor: meta.border,
                      }}
                    >
                      {meta.label}
                    </span>
                    {r.isOverdue && (
                      <span className="badge badge-danger">{t('dashboard.overdue')}</span>
                    )}
                  </div>
                  <p className="text-[12px] text-[var(--color-text-muted)] mt-1 truncate">
                    {REMINDER_CHANNEL_MAP[r.channel]} · {t('dashboard.scheduled')} {formatISTDateTime(r.scheduledAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                    {formatINR(r.amount)}
                  </span>
                  {cust && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); navigate(`/customers/${cust._id}`); }}
                      className="icon-btn icon-btn-sm"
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
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricCard
        icon={Users}
        label={t('dashboard.totalCustomers')}
        value={loading || error ? '—' : summary.totalCustomers ?? 0}
        metricColor="var(--primary)"
        metricIconBg="var(--primary-soft)"
        metricIconColor="var(--primary)"
        description={t('dashboard.totalCustomersDesc')}
        onClick={() => navigate('/customers')}
      />
      <MetricCard
        icon={TrendingUp}
        label={t('dashboard.totalOutstanding')}
        value={loading || error ? '—' : formatINR(summary.outstandingBalance)}
        metricColor="var(--warning)"
        metricIconBg="var(--warning-soft)"
        metricIconColor="var(--warning)"
        description={t('dashboard.totalOutstandingDesc')}
        onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')}
      />
      <MetricCard
        icon={ArrowDown}
        label={t('dashboard.totalPayments')}
        value={loading || error ? '—' : formatINR(summary.totalPayments)}
        metricColor="var(--success)"
        metricIconBg="var(--success-soft)"
        metricIconColor="var(--success)"
        description={t('dashboard.totalPaymentsDesc')}
        onClick={() => navigate('/transactions?type=payment')}
      />
      <MetricCard
        icon={ArrowUp}
        label={t('dashboard.totalCredit')}
        value={loading || error ? '—' : formatINR(summary.totalCredit)}
        metricColor="var(--info)"
        metricIconBg="var(--info-soft)"
        metricIconColor="var(--info)"
        description={t('dashboard.totalCreditDesc')}
        onClick={() => navigate('/transactions?type=credit')}
      />
      <MetricCard
        icon={IndianRupee}
        label={t('dashboard.totalToReceive')}
        value={loading || error ? '—' : formatINR(numbers.totalToReceive)}
        metricColor="var(--warning)"
        metricIconBg="var(--warning-soft)"
        metricIconColor="var(--warning)"
        description={t('dashboard.totalToReceiveDesc')}
        onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')}
      />
      <MetricCard
        icon={BarChart2}
        label={t('dashboard.advanceHeld')}
        value={loading || error ? '—' : formatINR(numbers.advanceHeld)}
        metricColor="var(--success)"
        metricIconBg="var(--success-soft)"
        metricIconColor="var(--success)"
        description={t('dashboard.advanceHeldDesc')}
        onClick={() => navigate('/customers?filter=advance&sort=balance_asc')}
      />
      <MetricCard
        icon={TrendingUp}
        label={t('dashboard.netPosition')}
        value={loading || error ? '—' : formatINR(numbers.netPosition)}
        metricColor={numbers.netPosition >= 0 ? 'var(--success)' : 'var(--danger)'}
        metricIconBg={numbers.netPosition >= 0 ? 'var(--success-soft)' : 'var(--danger-soft)'}
        metricIconColor={numbers.netPosition >= 0 ? 'var(--success)' : 'var(--danger)'}
        description={t('dashboard.netPositionDesc')}
        onClick={() => navigate('/analytics')}
        tooltip={t('dashboard.netPositionTooltip')}
      />
      <MetricCard
        icon={Clock}
        label={t('dashboard.todaysReminders')}
        value={loading || error ? '—' : reminderCounts.today}
        metricColor="var(--success)"
        metricIconBg="var(--success-soft)"
        metricIconColor="var(--success)"
        description={t('dashboard.todaysRemindersDesc')}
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
        const [custRes, sumRes, numRes, remRes, monthlyRes, dailyRes, rateRes] = await Promise.all([
          getDeduped('/customers'),
          getDeduped('/transactions/summary'),
          getDeduped('/transactions/numbers'),
          getDeduped('/reminders/dashboard-summary', { params: { syncGreeting: 'true' } }),
          getDeduped('/analytics/monthly-credit-payment'),
          getDeduped('/analytics/daily-collections'),
          getDeduped('/analytics/collection-rate'),
        ]);

        if (cancelled) return;

        setCustomerCount(custRes.data.count ?? 0);
        setCustomers(custRes.data.customers || []);
        setSummary(sumRes.data.summary || EMPTY_SUMMARY);
        setNumbers(numRes.data.numbers || EMPTY_NUMBERS);
        setRecentTransactions(sumRes.data.recentTransactions || []);
        setReminderCounts(remRes.data.counts || EMPTY_REMINDER_COUNTS);
        setGreetingData(remRes.data.greeting || null);
        setRecentReminders(remRes.data.recentActivity || []);
        setMonthlyChartData(monthlyRes.data.monthly || []);
        setDailyChartData(dailyRes.data.daily || []);
        setCollectionRate(rateRes.data.rate || 0);
        setError(false);
      } catch (err) {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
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
    background: 'linear-gradient(150deg, var(--color-surface), var(--color-bg))',
    boxShadow: 'inset 0 1px 0 var(--color-surface), 0 12px 22px -18px rgba(90,94,140,0.1)',
    borderRadius: 'var(--radius-xl)',
    border: '1px solid var(--color-border)',
  };

  const highlightTileClass =
    'px-4 py-3 w-full text-left cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/60 group';

  return (
    <DashboardLayout showVoiceBar>
      <div className="space-y-5">
        {/* IST Time-based Greeting Banner */}
        <div
          className="card p-5 sm:p-6"
          style={{
            background: 'linear-gradient(135deg, var(--primary-soft) 0%, var(--color-surface) 55%, var(--success-soft) 100%)',
            border: '1px solid var(--color-border)',
          }}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-[26px] sm:text-[30px] font-bold leading-tight text-[var(--color-text-primary)]">
                {greetingTitle}, {user?.name?.split(' ')[0]} {' '}
                <span className="select-none">{greeting.emoji}</span>
              </h1>
              <p className="text-[14px] font-medium mt-1 text-[var(--primary)]">{greetingHeadline}</p>
              <p className="text-[12.5px] mt-0.5 text-[var(--color-text-muted)]">{formatISTTodayDate()} (IST)</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowRemModal(true)}
                className="btn btn-primary"
              >
                <Clock size={16} /> {t('dashboard.createReminder')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/reminders')}
                className="btn btn-secondary"
              >
                {t('dashboard.openReminders')} <ChevronDown size={14} />
              </button>
            </div>
          </div>

          {/* Contextual IST Highlight Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => navigate('/reminders?section=today')}
              className={highlightTileClass}
              style={tileStyle}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium truncate text-[var(--color-text-muted)]">
                  {greetingPeriod === 'noon' ? t('dashboard.remainingRemindersToday') : t('dashboard.todaysReminders')}
                </p>
                <ChevronDown size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition text-[var(--primary)]" />
              </div>
              <p className="text-[20px] font-bold mt-1 text-[var(--color-text-primary)]">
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
                <p className="text-[11px] font-medium truncate text-[var(--color-text-muted)]">
                  {greetingPeriod === 'noon' ? t('dashboard.paymentsReceivedToday') : t('dashboard.pendingCustomerPayments')}
                </p>
                <ChevronDown size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition text-[var(--success)]" />
              </div>
              <p className="text-[20px] font-bold mt-1 text-[var(--success)]">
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
                <p className="text-[11px] font-medium truncate text-[var(--color-text-muted)]">
                  {t('dashboard.overdueAccounts')}
                </p>
                <ChevronDown size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition text-[var(--danger)]" />
              </div>
              <p className="text-[20px] font-bold mt-1 text-[var(--danger)]">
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
                <p className="text-[11px] font-medium truncate text-[var(--color-text-muted)]">
                  {greetingPeriod === 'noon' ? t('dashboard.pendingFollowUps') : t('dashboard.totalOutstandingAmount')}
                </p>
                <ChevronDown size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition text-[var(--primary)]" />
              </div>
              <p className="text-[20px] font-bold mt-1 text-[var(--color-text-primary)]">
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="card">
                <div className="card-content flex flex-col items-center justify-center py-8 text-center">
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                    <BarChart2 size={28} />
                  </div>
                  <p className="text-[28px] font-bold text-[var(--color-text-primary)]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {loading ? '—' : summary.totalTransactions || 0}
                  </p>
                  <p className="text-[13px] text-[var(--color-text-muted)] mt-1">{t('dashboard.totalTransactions')}</p>
                  <p className="text-[12px] text-[var(--color-text-muted)] mt-2 max-w-xs">{t('dashboard.totalTransactionsDesc')}</p>
                </div>
              </div>
              <div className="card">
                <div className="card-content flex flex-col items-center justify-center py-8 text-center">
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
                    <IndianRupee size={28} />
                  </div>
                  <p className="text-[28px] font-bold text-[var(--color-text-primary)]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {loading ? '—' : formatINR(numbers.totalToReceive)}
                  </p>
                  <p className="text-[13px] text-[var(--color-text-muted)] mt-1">{t('dashboard.totalToReceive')}</p>
                  <p className="text-[12px] text-[var(--color-text-muted)] mt-2 max-w-xs">{t('dashboard.totalToReceiveDesc')}</p>
                </div>
              </div>
              <div className="card">
                <div className="card-content flex flex-col items-center justify-center py-8 text-center">
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
                    <Clock size={28} />
                  </div>
                  <p className="text-[28px] font-bold text-[var(--color-text-primary)]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {loading ? '—' : reminderCounts.total}
                  </p>
                  <p className="text-[13px] text-[var(--color-text-muted)] mt-1">{t('dashboard.totalReminders')}</p>
                  <p className="text-[12px] text-[var(--color-text-muted)] mt-2 max-w-xs">{t('dashboard.totalRemindersDesc')}</p>
                </div>
              </div>
              <div className="card">
                <div className="card-content flex flex-col items-center justify-center py-8 text-center">
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
                    <Users size={28} />
                  </div>
                  <p className="text-[28px] font-bold text-[var(--color-text-primary)]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {loading ? '—' : summary.totalCustomers || 0}
                  </p>
                  <p className="text-[13px] text-[var(--color-text-muted)] mt-1">{t('dashboard.totalCustomers')}</p>
                  <p className="text-[12px] text-[var(--color-text-muted)] mt-2 max-w-xs">{t('dashboard.totalCustomersDesc')}</p>
                </div>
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
            <div className="card">
              <div className="card-header">
                <h4 className="card-title">{t('dashboard.quickActions')}</h4>
              </div>
              <div className="card-content space-y-3">
                <button
                  type="button"
                  onClick={() => setShowTxModal(true)}
                  className="btn btn-primary w-full justify-start"
                >
                  <Plus size={16} /> {t('dashboard.recordTransaction')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowRemModal(true)}
                  className="btn btn-secondary w-full justify-start"
                >
                  <Clock size={16} /> {t('dashboard.createReminder')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/customers')}
                  className="btn btn-outline w-full justify-start"
                >
                  <Users size={16} /> {t('dashboard.addCustomer')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/analytics')}
                  className="btn btn-ghost w-full justify-start"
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