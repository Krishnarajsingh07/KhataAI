import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BellRing,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  IndianRupee,
  MessageCircle,
  Phone,
  Plus,
  Receipt,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ReminderFormModal from '../components/reminders/ReminderFormModal';
import TransactionFormModal from '../components/transactions/TransactionFormModal';
import Toast from '../components/ui/Toast';
import Tilt3D from '../components/ui/Tilt3D';
import { useAuth } from '../context/auth-context';
import { useBusiness } from '../context/business-context';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import customerService from '../services/customerService';
import reminderService from '../services/reminderService';
import transactionService from '../services/transactionService';
import { getDeduped } from '../services/api';
import {
  REMINDER_CHANNEL_MAP,
  REMINDER_STATUS_META,
  buildSafeWhatsAppUrl,
  formatISTDateTime,
} from '../utils/reminders';
import {
  PAYMENT_METHOD_MAP,
  TRANSACTION_TYPE_MAP,
  formatINR,
  getBalanceBadge,
} from '../utils/transactions';
import { validatePhone } from '../utils/validators';

const INK  = 'var(--token-ink)';
const TEAL = 'var(--token-teal)';

// Shared pill sizing; the 3D look + press depth come from `.d3-btn`.
const PILL = 'd3-btn px-3.5 py-2 text-[12px]';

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

/*
 * Per-card pastel gradient + icon-chip tint. All hex values now live in
 * index.css as CSS custom properties (--tint-*). The object references
 * those vars so the design system stays a single source of truth.
 */
const CARD_TINTS = {
  blue:    { c1: 'var(--tint-blue-c1)',    c2: 'var(--tint-blue-c2)',    c3: 'var(--tint-blue-c3)',    chip1: 'var(--tint-blue-ch1)',    chip2: 'var(--tint-blue-ch2)',    glow: 'var(--tint-blue-glow)'    },
  coral:   { c1: 'var(--tint-coral-c1)',   c2: 'var(--tint-coral-c2)',   c3: 'var(--tint-coral-c3)',   chip1: 'var(--tint-coral-ch1)',   chip2: 'var(--tint-coral-ch2)',   glow: 'var(--tint-coral-glow)'   },
  mint:    { c1: 'var(--tint-mint-c1)',    c2: 'var(--tint-mint-c2)',    c3: 'var(--tint-mint-c3)',    chip1: 'var(--tint-mint-ch1)',    chip2: 'var(--tint-mint-ch2)',    glow: 'var(--tint-mint-glow)'    },
  violet:  { c1: 'var(--tint-violet-c1)',  c2: 'var(--tint-violet-c2)',  c3: 'var(--tint-violet-c3)',  chip1: 'var(--tint-violet-ch1)',  chip2: 'var(--tint-violet-ch2)',  glow: 'var(--tint-violet-glow)'  },
  emerald: { c1: 'var(--tint-emerald-c1)', c2: 'var(--tint-emerald-c2)', c3: 'var(--tint-emerald-c3)', chip1: 'var(--tint-emerald-ch1)', chip2: 'var(--tint-emerald-ch2)', glow: 'var(--tint-emerald-glow)' },
  sky:     { c1: 'var(--tint-sky-c1)',     c2: 'var(--tint-sky-c2)',     c3: 'var(--tint-sky-c3)',     chip1: 'var(--tint-sky-ch1)',     chip2: 'var(--tint-sky-ch2)',     glow: 'var(--tint-sky-glow)'     },
  rose:    { c1: 'var(--tint-rose-c1)',    c2: 'var(--tint-rose-c2)',    c3: 'var(--tint-rose-c3)',    chip1: 'var(--tint-rose-ch1)',    chip2: 'var(--tint-rose-ch2)',    glow: 'var(--tint-rose-glow)'    },
  teal:    { c1: 'var(--tint-teal-c1)',    c2: 'var(--tint-teal-c2)',    c3: 'var(--tint-teal-c3)',    chip1: 'var(--tint-teal-ch1)',    chip2: 'var(--tint-teal-ch2)',    glow: 'var(--tint-teal-glow)'    },
};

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

// ─── Summary Card (tilting 3D surface) ─────────────────────────────────────

function SummaryCard({ icon: Icon, label, value, tint, onClick, actionHint, tooltip }) {
  const [showTooltip, setShowTooltip] = useState(false);
 
  const interactiveProps = onClick
    ? {
        role: 'button',
        tabIndex: 0,
        onClick,
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        },
        'aria-label': actionHint ? `${label} — ${actionHint}` : label,
        title: actionHint || label,
      }
    : {};

  return (
    <Tilt3D
      className={`d3-card ${onClick ? 'cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4338CA]/60' : ''}`}
      style={{
        '--c1': tint.c1,
        '--c2': tint.c2,
        '--c3': tint.c3,
        '--chip-1': tint.chip1,
        '--chip-2': tint.chip2,
        '--chip-glow': tint.glow,
      }}
      {...interactiveProps}
      onMouseEnter={tooltip ? () => setShowTooltip(true) : undefined}
      onMouseLeave={tooltip ? () => setShowTooltip(false) : undefined}
    >
      <div className="relative z-10">
        <div className="flex items-start justify-between gap-2">
          <div className="d3-chip">
            <Icon size={21} />
          </div>
          {onClick && (
            <span
              className="w-7 h-7 rounded-full flex items-center justify-center opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all"
              style={{
                background: 'rgba(255,255,255,0.8)',
                color: tint.chip2,
                boxShadow: 'inset 0 1px 0 #fff, 0 4px 10px -6px rgba(30,27,51,0.5)',
              }}
              aria-hidden="true"
            >
              <ArrowRight size={13} />
            </span>
          )}
        </div>
        <p className="d3-metric text-[25px] sm:text-[28px] mt-3.5 truncate" style={{ color: INK }}>
          {value != null ? value : <span className="d3-skel h-8 w-20 inline-block" />}
        </p>
        <p className="text-[12.5px] font-medium mt-1.5" style={{ color: '#5B6178' }}>
          {label}
        </p>
      </div>
      {tooltip && showTooltip && (
        <div
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 text-[11.5px] font-medium text-white rounded-lg shadow-lg whitespace-nowrap z-20"
          style={{ background: 'rgba(30,27,51,0.95)', boxShadow: '0 8px 24px -8px rgba(30,27,51,0.4)' }}
        >
          {tooltip}
          <div
            className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0"
            style={{ borderLeft: '6px solid transparent', borderRight: '6px solid transparent', borderTop: '6px solid rgba(30,27,51,0.95)' }}
          />
        </div>
      )}
    </Tilt3D>
  );
}

// ─── Section header (shared by every dashboard panel) ─────────────────────

function PanelHeader({ title, subtitle, children }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
      style={{
        borderBottom: '1px solid #EEF0FA',
        background: 'linear-gradient(180deg, rgba(248,249,254,0.9), rgba(255,255,255,0))',
      }}
    >
      <div>
        <h3 className="text-[17px] font-semibold" style={{ color: INK }}>{title}</h3>
        <p className="text-[12.5px]" style={{ color: '#7C8299' }}>{subtitle}</p>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

// Ghost ("View All") button — outlined, still gets press depth from `.d3-btn`.
function GhostButton({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="d3-btn px-3 py-2 text-[12px]"
      style={{
        color: '#4B5169',
        background: 'linear-gradient(160deg, #FFFFFF, #F1F3FB)',
        boxShadow: 'inset 0 1px 0 #fff, 0 8px 16px -12px rgba(90,94,140,0.9)',
      }}
    >
      {children}
    </button>
  );
}

// ─── Loading / empty state helpers ─────────────────────────────────────────

function RowsSkeleton() {
  return (
    <div className="p-5 space-y-3" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="d3-skel h-12" />
      ))}
    </div>
  );
}

function EmptyState({ icon: Icon, tint, title, body, action }) {
  return (
    <div className="flex flex-col items-center py-9 px-5 text-center">
      <div
        className="d3-float w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
        style={{
          background: `linear-gradient(150deg, ${tint.chip1}, ${tint.chip2})`,
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.45), 0 16px 26px -12px ${tint.glow}`,
        }}
      >
        <Icon size={28} color="#fff" />
      </div>
      <h4 className="text-[15px] font-bold" style={{ color: INK }}>{title}</h4>
      <p className="text-[13px] max-w-xs mt-1 mb-4" style={{ color: '#6B7189' }}>{body}</p>
      {action}
    </div>
  );
}

// ─── Cash Flow Chart (sample shape until analytics day) ────────────────────

function CashFlowChart() {
  const { t } = useTranslation();
  const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dots = [[8, 80], [25, 71], [42, 43], [58, 23], [81, 49], [99.5, 11]];
  const curve = 'M0,104 C40,108 70,110 96,110 C170,110 240,104 300,96 C380,84 440,68 504,56 C570,46 630,38 696,31 C730,28 760,27 790,28 C870,30 920,66 972,66 C1040,66 1120,36 1200,14';

  return (
    <div className="d3-panel overflow-hidden">
      <PanelHeader title={t('dashboard.chartTitle')} subtitle={t('dashboard.chartSubtitle')}>
        <span className="d3-btn px-3 py-1.5 text-[11px]" style={{ background: '#EDEFF9', color: '#6B7189' }}>
          {t('common.comingSoon')}
        </span>
      </PanelHeader>

      <div className="p-5">
        <div
          className="relative h-32 rounded-2xl"
          style={{
            backgroundImage: 'radial-gradient(#C7CCE4 1px, transparent 1px)',
            backgroundSize: '10px 10px',
            boxShadow: 'inset 0 2px 8px rgba(90,94,140,0.12), inset 0 -2px 6px rgba(255,255,255,0.9)',
          }}
        >
          <svg viewBox="0 0 1200 130" preserveAspectRatio="none" className="w-full h-full block" role="img" aria-label={t('dashboard.chartSampleAria')}>
            <defs>
              <linearGradient id="cashFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#4F46E5" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${curve} L1200,130 L0,130 Z`} fill="url(#cashFill)" />
            <path d={curve} fill="none" stroke="#4F46E5" strokeWidth="3" vectorEffect="non-scaling-stroke" />
          </svg>
          {dots.map(([left, top]) => (
            <span
              key={left}
              className="absolute w-3 h-3 rounded-full -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${left}%`, top: `${top}%`, background: TEAL, boxShadow: '0 4px 10px -2px rgba(13,148,136,0.8)' }}
            />
          ))}
        </div>

        <div className="relative h-7 text-[12px]" style={{ color: '#9AA0B8' }}>
          {months.map((m, i) => (
            <span key={m} className="absolute top-1 -translate-x-1/2" style={{ left: `${[8, 25, 42, 58, 75, 92][i]}%` }}>{m}</span>
          ))}
        </div>

        <div className="flex flex-col items-center text-center pt-4 pb-1 px-5">
          <BarChart3 size={24} style={{ color: '#B9BFD6' }} className="mb-1.5" />
          <p className="text-[13.5px] font-semibold" style={{ color: '#4B5169' }}>{t('dashboard.chartAnalyticsTitle')}</p>
          <p className="text-[12px] max-w-xs" style={{ color: '#7C8299' }}>
            {t('dashboard.chartAnalyticsSubtitle')}
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Recent Reminder Activity ──────────────────────────────────────────────

function RecentReminderActivity({ items, loading, onCreateReminder, onViewAll, onOpenCustomer }) {
  const { t } = useTranslation();
  return (
    <div className="d3-panel overflow-hidden">
      <PanelHeader title={t('dashboard.remindersTitle')} subtitle={t('dashboard.remindersSubtitle')}>
        <button type="button" onClick={onCreateReminder} className={`${PILL} d3-btn-teal`}>
          <BellRing size={13} /> {t('dashboard.createReminder')}
        </button>
        <GhostButton onClick={onViewAll}>
          {t('dashboard.viewAll')} <ArrowRight size={13} />
        </GhostButton>
      </PanelHeader>

      {loading ? (
        <RowsSkeleton />
      ) : items.length === 0 ? (
        <EmptyState
          icon={BellRing}
          tint={CARD_TINTS.emerald}
          title={t('dashboard.remindersEmptyTitle')}
          body={t('dashboard.remindersEmptyBody')}
          action={
            <button type="button" onClick={onCreateReminder} className={`${PILL} d3-btn-teal`}>
              <Plus size={14} /> {t('dashboard.createReminder')}
            </button>
          }
        />
      ) : (
        <div>
          {items.map((r) => {
            const meta = REMINDER_STATUS_META[r.status] || REMINDER_STATUS_META.scheduled;
            const cust = typeof r.customer === 'object' ? r.customer : null;
            return (
              <div key={r._id} className="px-5 py-3.5 flex items-center justify-between gap-3 transition" style={{ borderTop: '1px solid #F2F4FC' }}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => cust && onOpenCustomer(cust._id)}
                      className="text-[14px] font-semibold hover:underline truncate"
                      style={{ color: INK }}
                    >
                      {cust?.name || t('dashboard.customer')}
                    </button>
                    <span
                      className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                      style={{
                        background: meta.bg,
                        color: meta.color,
                        boxShadow: `inset 0 0 0 1px ${meta.border}`,
                      }}
                    >
                      {meta.label}
                    </span>
                    {r.isOverdue && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold" style={{ background: '#FFECEF', color: '#B91C1C', boxShadow: 'inset 0 0 0 1px #FECDD3' }}>
                        {t('dashboard.remindersOverdueDays', { days: r.overdueDays })}
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] truncate mt-0.5" style={{ color: '#8A8FA8' }}>
                    {REMINDER_CHANNEL_MAP[r.channel]} · {t('dashboard.remindersScheduledLabel')} {formatISTDateTime(r.scheduledAt)}
                  </p>
                </div>
                <span className="d3-metric text-[15px] whitespace-nowrap" style={{ color: INK }}>
                  {formatINR(r.amount)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Recent Transactions ───────────────────────────────────────────────────

function RecentTransactions({
  transactions,
  loading,
  error,
  hasCustomers,
  onAddTransaction,
  onViewAll,
  onOpenCustomer,
}) {
  const { t } = useTranslation();
  return (
    <div className="d3-panel overflow-hidden">
      <PanelHeader title={t('dashboard.txTitle')} subtitle={t('dashboard.txSubtitle')}>
        {hasCustomers && (
          <button type="button" onClick={onAddTransaction} className={`${PILL} d3-btn-teal`}>
            <Plus size={14} /> {t('dashboard.txRecordEntry')}
          </button>
        )}
        <GhostButton onClick={onViewAll}>
          {t('dashboard.viewAll')} <ArrowRight size={13} />
        </GhostButton>
      </PanelHeader>

      {loading ? (
        <RowsSkeleton />
      ) : error ? (
        <p className="py-10 text-center text-[13.5px]" style={{ color: '#8A8FA8' }}>
          {t('dashboard.txError')}
        </p>
      ) : transactions.length === 0 ? (
        <EmptyState
          icon={Receipt}
          tint={CARD_TINTS.teal}
          title={t('dashboard.txEmptyTitle')}
          body={hasCustomers ? t('dashboard.txEmptyBody') : t('dashboard.txEmptyBodyNoCustomer')}
          action={
            hasCustomers && (
              <button type="button" onClick={onAddTransaction} className={`${PILL} d3-btn-teal`}>
                <Plus size={14} /> {t('dashboard.txAddFirst')}
              </button>
            )
          }
        />
      ) : (
        <div>
          {transactions.map((tx) => {
            const meta = TRANSACTION_TYPE_MAP[tx.type] || TRANSACTION_TYPE_MAP.credit;
            const cust = typeof tx.customer === 'object' ? tx.customer : null;
            return (
              <div
                key={tx._id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 transition"
                style={{ borderTop: '1px solid #F2F4FC' }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => cust && onOpenCustomer(cust._id)}
                      className="text-[14px] font-semibold hover:underline truncate"
                      style={{ color: INK }}
                    >
                      {cust?.name || t('dashboard.customer')}
                    </button>
                    <span
                      className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                      style={{
                        background: meta.badgeBg,
                        color: meta.badgeText,
                        boxShadow: `inset 0 0 0 1px ${meta.badgeBorder}`,
                      }}
                    >
                      {meta.shortLabel}
                    </span>
                  </div>
                  <p className="text-[12px] truncate mt-0.5" style={{ color: '#8A8FA8' }}>
                    {formatShortDate(tx.transactionDate)} ·{' '}
                    {PAYMENT_METHOD_MAP[tx.paymentMethod] || tx.paymentMethod}
                    {tx.description ? ` · ${tx.description}` : ''}
                  </p>
                </div>
                <span className="d3-metric text-[15px] whitespace-nowrap" style={{ color: meta.badgeText }}>
                  {meta.amountPrefix}
                  {formatINR(tx.amount)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Recent Customer Ledger ────────────────────────────────────────────────

function RecentLedger({ customers, loading, error, onAddCustomer, onOpenCustomer }) {
  const { t } = useTranslation();
  let message = null;
  if (loading) message = t('dashboard.ledgerLoading');
  else if (error) message = t('dashboard.ledgerError');

  return (
    <div className="d3-panel overflow-hidden">
      <PanelHeader title={t('dashboard.ledgerTitle')} subtitle={t('dashboard.ledgerSubtitle')}>
        <button type="button" onClick={onAddCustomer} className={`${PILL} d3-btn-primary`}>
          <Plus size={14} /> {t('dashboard.ledgerAddCustomer')}
        </button>
      </PanelHeader>

      {message ? (
        <p className="py-12 text-center text-[13.5px]" style={{ color: '#8A8FA8', borderTop: '1px solid #F2F4FC' }}>{message}</p>
      ) : customers.length === 0 ? (
        <div style={{ borderTop: '1px solid #F2F4FC' }}>
          <EmptyState
            icon={BookOpen}
            tint={CARD_TINTS.violet}
            title={t('dashboard.ledgerEmptyTitle')}
            body={t('dashboard.ledgerEmptyBody')}
            action={
              <button type="button" onClick={onAddCustomer} className={`${PILL} d3-btn-teal`}>
                <Plus size={14} /> {t('dashboard.ledgerAddFirst')}
              </button>
            }
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-[12px]" style={{ borderTop: '1px solid #F2F4FC', color: '#9AA0B8' }}>
                {['ledgerColCustomer', 'ledgerColPhone', 'ledgerColBalance', 'ledgerColReminders'].map((headerKey) => (
                  <th key={headerKey} className="px-5 py-2.5 font-medium">{t(`dashboard.${headerKey}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {customers.slice(0, 5).map((c) => {
                const hasPhone = validatePhone(c.phone);
                const link = hasPhone
                  ? buildSafeWhatsAppUrl(c.phone, t('dashboard.whatsAppMessage', { name: c.name || '' }))
                  : null;
                const badge = getBalanceBadge(c.outstandingBalance);
                return (
                  <tr key={c._id} className="text-[14px]" style={{ borderTop: '1px solid #F2F4FC' }}>
                    <td className="px-5 py-3 font-medium" style={{ color: INK }}>
                      <button
                        type="button"
                        onClick={() => onOpenCustomer(c._id)}
                        className="hover:underline text-left font-semibold"
                        style={{ color: INK }}
                      >
                        {c.name}
                      </button>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap" style={{ color: '#7C8299' }}>
                      {hasPhone ? `+91 ${c.phone}` : t('dashboard.phoneNotAvailable')}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-bold"
                        style={{
                          background: badge.bg,
                          color: badge.color,
                          boxShadow: `inset 0 0 0 1px ${badge.border}`,
                        }}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled
                          title={t('common.comingSoon')}
                          className="d3-btn d3-btn-primary px-3 py-2 text-[12px]"
                        >
                          <Phone size={13} /> {t('dashboard.aiAutoCall')}
                        </button>
                        {link ? (
                          <a href={link} target="_blank" rel="noopener noreferrer" className={`${PILL} d3-btn-primary`}>
                            <MessageCircle size={13} /> {t('dashboard.whatsAppReminder')}
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled
                            title={t('dashboard.phoneNotAvailable')}
                            className="d3-btn px-3 py-2 text-[12px]"
                            style={{ background: '#EDEFF9', color: '#9AA0B8' }}
                          >
                            <MessageCircle size={13} /> {t('dashboard.phoneNotAvailable')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {customers.length > 5 && (
            <p className="py-3 text-center text-[12.5px]" style={{ color: '#8A8FA8', borderTop: '1px solid #F2F4FC' }}>
              {t('dashboard.moreCustomers', { count: customers.length - 5 })}
            </p>
          )}
        </div>
      )}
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

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const [showTxModal, setShowTxModal] = useState(false);
  const [showRemModal, setShowRemModal] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      getDeduped('/customers'),
      getDeduped('/transactions/summary'),
      getDeduped('/transactions/numbers'),
      getDeduped('/reminders/dashboard-summary', { params: { syncGreeting: 'true' } }),
    ])
      .then(([custRes, sumRes, numRes, remRes]) => {
        if (cancelled) return;
        setCustomerCount(custRes.data.count ?? 0);
        setCustomers(custRes.data.customers || []);
        setSummary(sumRes.data.summary || EMPTY_SUMMARY);
        setNumbers(numRes.data.numbers || EMPTY_NUMBERS);
        setRecentTransactions(sumRes.data.recentTransactions || []);
        setReminderCounts(remRes.data.counts || EMPTY_REMINDER_COUNTS);
        setGreetingData(remRes.data.greeting || null);
        setRecentReminders(remRes.data.recentActivity || []);
        setError(false);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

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

  // The four contextual IST highlight tiles share this raised-surface style.
  const tileStyle = {
    background: 'linear-gradient(150deg, #FFFFFF, #F1F4FE)',
    boxShadow: 'inset 0 1px 0 #FFFFFF, 0 12px 22px -18px rgba(90,94,140,0.95)',
    borderRadius: 14,
  };

  const highlightTileClass =
    'px-3.5 py-2.5 w-full text-left cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:brightness-[1.01] active:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4338CA]/60 group';

  return (
    <DashboardLayout showVoiceBar>
      <div className="space-y-5">
        {/* IST Time-based Good Morning / Good Noon / Good Evening Summary Banner */}
        <div
          className="d3-panel p-5 sm:p-6"
          style={{ background: 'linear-gradient(135deg, #EEF1FF 0%, #FFFFFF 55%, #E8FBF3 100%)' }}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-[26px] sm:text-[30px] font-bold leading-tight" style={{ color: INK }}>
                {greetingTitle}, {user?.name?.split(' ')[0]}{' '}
                <span className="select-none">{greeting.emoji}</span>
              </h1>
              <p className="text-[14px] font-medium mt-1" style={{ color: '#4338CA' }}>{greetingHeadline}</p>
              <p className="text-[12.5px] mt-0.5" style={{ color: '#7C8299' }}>{formatISTTodayDate()} (IST)</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowRemModal(true)}
                className="d3-btn d3-btn-teal px-4 py-2.5 text-[13.5px]"
              >
                <BellRing size={15} />
                {t('dashboard.createReminder')}
              </button>
              <GhostButton onClick={() => navigate('/reminders')}>
                {t('dashboard.openReminders')} <ArrowRight size={14} />
              </GhostButton>
            </div>
          </div>

          {/* Contextual IST Morning / Noon Highlights (Interactive) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4" style={{ borderTop: '1px solid #E4E8F8' }}>
            <button
              type="button"
              onClick={() => navigate('/reminders?section=today')}
              className={highlightTileClass}
              style={tileStyle}
            >
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[11.5px] font-medium truncate" style={{ color: '#7C8299' }}>
                  {greetingPeriod === 'noon' ? t('dashboard.remainingRemindersToday') : t('dashboard.todaysReminders')}
                </p>
                <ArrowRight size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition" style={{ color: '#4338CA' }} />
              </div>
              <p className="d3-metric text-[18px] mt-0.5" style={{ color: INK }}>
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
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[11.5px] font-medium truncate" style={{ color: '#7C8299' }}>
                  {greetingPeriod === 'noon' ? t('dashboard.paymentsReceivedToday') : t('dashboard.pendingCustomerPayments')}
                </p>
                <ArrowRight size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition" style={{ color: '#047857' }} />
              </div>
              <p className="d3-metric text-[18px] mt-0.5" style={{ color: '#047857' }}>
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
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[11.5px] font-medium truncate" style={{ color: '#7C8299' }}>
                  {t('dashboard.overdueAccounts')}
                </p>
                <ArrowRight size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition" style={{ color: '#C2410C' }} />
              </div>
              <p className="d3-metric text-[18px] mt-0.5" style={{ color: '#C2410C' }}>
                {loading ? '—' : greeting.overdueAccountsCount ?? reminderCounts.overdue}
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')}
              className={highlightTileClass}
              style={tileStyle}
            >
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[11.5px] font-medium truncate" style={{ color: '#7C8299' }}>
                  {greetingPeriod === 'noon' ? t('dashboard.pendingFollowUps') : t('dashboard.totalOutstandingAmount')}
                </p>
                <ArrowRight size={12} className="flex-shrink-0 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition" style={{ color: '#4338CA' }} />
              </div>
              <p className="d3-metric text-[18px] mt-0.5" style={{ color: INK }}>
                {loading
                  ? '—'
                  : greetingPeriod === 'noon'
                    ? greeting.pendingCustomerPaymentsCount ?? 0
                    : formatINR(greeting.totalOutstandingAmount ?? summary.outstandingBalance)}
              </p>
            </button>
          </div>
        </div>

        {/* Financial KPIs (Interactive) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SummaryCard
            icon={Users}
            label={t('dashboard.kpiTotalCustomers')}
            value={loading || error ? '—' : summary.totalCustomers ?? customerCount}
            tint={CARD_TINTS.blue}
            onClick={() => navigate('/customers')}
            actionHint={t('dashboard.viewAll')}
          />
          <SummaryCard
            icon={TrendingUp}
            label={t('dashboard.kpiTotalOutstandingCredit')}
            value={loading || error ? '—' : formatINR(summary.outstandingBalance)}
            tint={CARD_TINTS.coral}
            onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')}
            actionHint={t('dashboard.pendingCustomerPayments')}
          />
          <SummaryCard
            icon={ArrowDownLeft}
            label={t('dashboard.kpiTotalPaymentsReceived')}
            value={loading || error ? '—' : formatINR(summary.totalPayments)}
            tint={CARD_TINTS.mint}
            onClick={() => navigate('/transactions?type=payment')}
            actionHint={t('dashboard.viewAll')}
          />
          <SummaryCard
            icon={ArrowUpRight}
            label={t('dashboard.kpiTotalCreditGiven')}
            value={loading || error ? '—' : formatINR(summary.totalCredit)}
            tint={CARD_TINTS.violet}
            onClick={() => navigate('/transactions?type=credit')}
            actionHint={t('dashboard.viewAll')}
          />
          <SummaryCard
            icon={IndianRupee}
            label={t('dashboard.kpiTotalToReceive')}
            value={loading || error ? '—' : formatINR(numbers.totalToReceive)}
            tint={CARD_TINTS.coral}
            onClick={() => navigate('/customers?filter=pending_payments&sort=balance_desc')}
            actionHint={t('dashboard.viewAll')}
          />
          <SummaryCard
            icon={BookOpen}
            label={t('dashboard.kpiAdvanceHeld')}
            value={loading || error ? '—' : formatINR(numbers.advanceHeld)}
            tint={CARD_TINTS.mint}
            onClick={() => navigate('/customers?filter=advance&sort=balance_asc')}
            actionHint={t('dashboard.viewAll')}
          />
          <SummaryCard
            icon={TrendingUp}
            label={t('dashboard.kpiNetPosition')}
            value={loading || error ? '—' : formatINR(numbers.netPosition)}
            tint={numbers.netPosition >= 0 ? CARD_TINTS.emerald : CARD_TINTS.rose}
            onClick={() => navigate('/analytics')}
            actionHint={t('dashboard.viewAll')}
            tooltip={t('dashboard.kpiNetPositionTooltip')}
          />
        </div>

        {/* Reminder KPIs (Interactive) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SummaryCard
            icon={Clock}
            label={t('dashboard.todaysReminders')}
            value={loading || error ? '—' : reminderCounts.today}
            tint={CARD_TINTS.emerald}
            onClick={() => navigate('/reminders?section=today')}
            actionHint={t('dashboard.openReminders')}
          />
          <SummaryCard
            icon={Calendar}
            label={t('dashboard.kpiUpcomingReminders')}
            value={loading || error ? '—' : reminderCounts.upcoming}
            tint={CARD_TINTS.sky}
            onClick={() => navigate('/reminders?section=upcoming')}
            actionHint={t('dashboard.openReminders')}
          />
          <SummaryCard
            icon={AlertCircle}
            label={t('dashboard.kpiOverduePayments')}
            value={loading || error ? '—' : reminderCounts.overdue}
            tint={CARD_TINTS.rose}
            onClick={() => navigate('/reminders?section=overdue')}
            actionHint={t('dashboard.openReminders')}
          />
          <SummaryCard
            icon={CheckCircle2}
            label={t('dashboard.kpiCompletedReminders')}
            value={loading || error ? '—' : reminderCounts.completed}
            tint={CARD_TINTS.teal}
            onClick={() => navigate('/reminders?section=completed')}
            actionHint={t('dashboard.openReminders')}
          />
        </div>

        <RecentReminderActivity
          items={recentReminders}
          loading={loading}
          onCreateReminder={() => setShowRemModal(true)}
          onViewAll={() => navigate('/reminders')}
          onOpenCustomer={(custId) => navigate(`/customers/${custId}`)}
        />

        <RecentTransactions
          transactions={recentTransactions}
          loading={loading}
          error={error}
          hasCustomers={customers.length > 0}
          onAddTransaction={() => setShowTxModal(true)}
          onViewAll={() => navigate('/transactions')}
          onOpenCustomer={(custId) => navigate(`/customers/${custId}`)}
        />

        <RecentLedger
          customers={customers}
          loading={loading}
          error={error}
          onAddCustomer={() => navigate('/customers')}
          onOpenCustomer={(custId) => navigate(`/customers/${custId}`)}
        />

        <CashFlowChart />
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