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
import { useAuth } from '../context/auth-context';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import customerService from '../services/customerService';
import reminderService from '../services/reminderService';
import transactionService from '../services/transactionService';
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

const INDIGO = '#312E81';
const TEAL = '#0F766E';
const PILL = 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] font-semibold text-white whitespace-nowrap shadow-md';
const PILL_BG = { background: INDIGO };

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

// ─── Summary Card ──────────────────────────────────────────────────────────

function SummaryCard({ icon: Icon, label, value, color }) {
  return (
    <div
      className="rounded-2xl overflow-hidden border border-stone-200 px-4 pb-4 pt-0"
      style={{
        background: `linear-gradient(135deg, #FFFFFF, ${color}14)`,
        borderTop: `3px solid ${color}80`,
        boxShadow: `0 4px 14px ${color}1A`,
      }}
    >
      <div className="w-10 h-10 rounded-b-xl flex items-center justify-center -ml-4 px-2" style={{ background: `${color}1F` }}>
        <Icon size={19} color={color} />
      </div>
      <p className="text-[24px] sm:text-[26px] font-bold leading-none mt-2.5 text-stone-900 truncate">{value}</p>
      <p className="text-[13px] text-stone-700 mt-1">{label}</p>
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
    <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs p-5">
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-stone-100">
        <div>
          <h3 className="text-[17px] font-semibold text-stone-900">{t('dashboard.chartTitle')}</h3>
          <p className="text-[12.5px] text-stone-500">{t('dashboard.chartSubtitle')}</p>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700">
          {t('common.comingSoon')}
        </span>
      </div>

      <div
        className="relative h-32 mt-2"
        style={{ backgroundImage: 'radial-gradient(#CBD5E1 1px, transparent 1px)', backgroundSize: '10px 10px' }}
      >
        <svg viewBox="0 0 1200 130" preserveAspectRatio="none" className="w-full h-full block" role="img" aria-label={t('dashboard.chartSampleAria')}>
          <defs>
            <linearGradient id="cashFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={INDIGO} stopOpacity="0.35" />
              <stop offset="100%" stopColor={INDIGO} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${curve} L1200,130 L0,130 Z`} fill="url(#cashFill)" />
          <path d={curve} fill="none" stroke={INDIGO} strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </svg>
        {dots.map(([left, top]) => (
          <span
            key={left}
            className="absolute w-3 h-3 rounded-full -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${left}%`, top: `${top}%`, background: TEAL }}
          />
        ))}
      </div>

      <div className="relative h-7 border-y border-stone-100 text-[12px] text-stone-500">
        {months.map((m, i) => (
          <span key={m} className="absolute top-1 -translate-x-1/2" style={{ left: `${[8, 25, 42, 58, 75, 92][i]}%` }}>{m}</span>
        ))}
      </div>

      <div className="flex flex-col items-center text-center pt-4 pb-1 px-5">
        <BarChart3 size={24} className="text-stone-300 mb-1.5" />
        <p className="text-[13.5px] font-semibold text-stone-700">{t('dashboard.chartAnalyticsTitle')}</p>
        <p className="text-[12px] text-stone-500 max-w-xs">
          {t('dashboard.chartAnalyticsSubtitle')}
        </p>
      </div>
    </div>
  );
}

// ─── Recent Reminder Activity ──────────────────────────────────────────────

function RecentReminderActivity({ items, loading, onCreateReminder, onViewAll, onOpenCustomer }) {
  const { t } = useTranslation();
  return (
    <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-stone-100">
        <div>
          <h3 className="text-[17px] font-semibold text-stone-900">{t('dashboard.remindersTitle')}</h3>
          <p className="text-[12.5px] text-stone-500">{t('dashboard.remindersSubtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onCreateReminder} className={PILL} style={{ background: '#047857' }}>
            <BellRing size={13} /> {t('dashboard.createReminder')}
          </button>
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-semibold border border-stone-200 text-stone-700 hover:bg-stone-50 transition"
          >
            {t('dashboard.viewAll')} <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {loading ? (
        <p className="py-10 text-center text-[13.5px] text-stone-500">{t('dashboard.remindersLoading')}</p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center py-8 px-5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center mb-3">
            <BellRing size={22} color="#047857" />
          </div>
          <h4 className="text-[15px] font-bold text-stone-900">{t('dashboard.remindersEmptyTitle')}</h4>
          <p className="text-[13px] text-stone-600 max-w-xs mt-1 mb-4">
            {t('dashboard.remindersEmptyBody')}
          </p>
          <button type="button" onClick={onCreateReminder} className={PILL} style={{ background: '#047857' }}>
            <Plus size={14} /> {t('dashboard.createReminder')}
          </button>
        </div>
      ) : (
        <div className="divide-y divide-stone-100">
          {items.map((r) => {
            const meta = REMINDER_STATUS_META[r.status] || REMINDER_STATUS_META.scheduled;
            const cust = typeof r.customer === 'object' ? r.customer : null;
            return (
              <div key={r._id} className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-stone-50 transition">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => cust && onOpenCustomer(cust._id)}
                      className="text-[14px] font-semibold text-stone-900 hover:text-emerald-700 truncate"
                    >
                      {cust?.name || t('dashboard.customer')}
                    </button>
                    <span
                      className="px-2 py-0.5 rounded-full text-[11px] font-bold border"
                      style={{ background: meta.bg, color: meta.color, borderColor: meta.border }}
                    >
                      {meta.label}
                    </span>
                    {r.isOverdue && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
                        {t('dashboard.remindersOverdueDays', { days: r.overdueDays })}
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] text-stone-500 truncate mt-0.5">
                    {REMINDER_CHANNEL_MAP[r.channel]} · {t('dashboard.remindersScheduledLabel')} {formatISTDateTime(r.scheduledAt)}
                  </p>
                </div>
                <span className="text-[15px] font-bold text-stone-900 whitespace-nowrap">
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
    <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-stone-100">
        <div>
          <h3 className="text-[17px] font-semibold text-stone-900">{t('dashboard.txTitle')}</h3>
          <p className="text-[12.5px] text-stone-500">{t('dashboard.txSubtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          {hasCustomers && (
            <button type="button" onClick={onAddTransaction} className={PILL} style={{ background: TEAL }}>
              <Plus size={14} /> {t('dashboard.txRecordEntry')}
            </button>
          )}
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-semibold border border-stone-200 text-stone-700 hover:bg-stone-50 transition"
          >
            {t('dashboard.viewAll')} <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {loading ? (
        <p className="py-10 text-center text-[13.5px] text-stone-500">{t('dashboard.txLoading')}</p>
      ) : error ? (
        <p className="py-10 text-center text-[13.5px] text-stone-500">
          {t('dashboard.txError')}
        </p>
      ) : transactions.length === 0 ? (
        <div className="flex flex-col items-center py-8 px-5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center mb-3">
            <Receipt size={22} color={TEAL} />
          </div>
          <h4 className="text-[15px] font-bold text-stone-900">{t('dashboard.txEmptyTitle')}</h4>
          <p className="text-[13px] text-stone-600 max-w-xs mt-1 mb-4">
            {hasCustomers
              ? t('dashboard.txEmptyBody')
              : t('dashboard.txEmptyBodyNoCustomer')}
          </p>
          {hasCustomers && (
            <button type="button" onClick={onAddTransaction} className={PILL} style={{ background: TEAL }}>
              <Plus size={14} /> {t('dashboard.txAddFirst')}
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-stone-100">
          {transactions.map((tx) => {
            const meta = TRANSACTION_TYPE_MAP[tx.type] || TRANSACTION_TYPE_MAP.credit;
            const cust = typeof tx.customer === 'object' ? tx.customer : null;
            return (
              <div
                key={tx._id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-stone-50 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => cust && onOpenCustomer(cust._id)}
                      className="text-[14px] font-semibold text-stone-900 hover:text-emerald-700 truncate"
                    >
                      {cust?.name || t('dashboard.customer')}
                    </button>
                    <span
                      className="px-2 py-0.5 rounded-full text-[11px] font-bold border"
                      style={{
                        background: meta.badgeBg,
                        color: meta.badgeText,
                        borderColor: meta.badgeBorder,
                      }}
                    >
                      {meta.shortLabel}
                    </span>
                  </div>
                  <p className="text-[12px] text-stone-500 truncate mt-0.5">
                    {formatShortDate(tx.transactionDate)} ·{' '}
                    {PAYMENT_METHOD_MAP[tx.paymentMethod] || tx.paymentMethod}
                    {tx.description ? ` · ${tx.description}` : ''}
                  </p>
                </div>
                <span className="text-[15px] font-bold whitespace-nowrap" style={{ color: meta.badgeText }}>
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
    <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div>
          <h3 className="text-[17px] font-semibold text-stone-900">{t('dashboard.ledgerTitle')}</h3>
          <p className="text-[12.5px] text-stone-500">{t('dashboard.ledgerSubtitle')}</p>
        </div>
        <button type="button" onClick={onAddCustomer} className={PILL} style={PILL_BG}>
          <Plus size={14} /> {t('dashboard.ledgerAddCustomer')}
        </button>
      </div>

      {message ? (
        <p className="py-12 text-center text-[13.5px] text-stone-500 border-t border-stone-100">{message}</p>
      ) : customers.length === 0 ? (
        <div className="flex flex-col items-center py-6 px-5 text-center border-t border-stone-100">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 flex items-center justify-center mb-3">
            <BookOpen size={24} color={TEAL} />
          </div>
          <h4 className="text-[16px] font-bold text-stone-900">{t('dashboard.ledgerEmptyTitle')}</h4>
          <p className="text-[13.5px] text-stone-600 max-w-xs mb-4">
            {t('dashboard.ledgerEmptyBody')}
          </p>
          <button type="button" onClick={onAddCustomer} className={PILL} style={{ background: TEAL }}>
            <Plus size={14} /> {t('dashboard.ledgerAddFirst')}
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-t border-stone-100 text-left text-[12px] text-stone-400">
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
                  <tr key={c._id} className="border-t border-stone-100 hover:bg-stone-50 text-[14px]">
                    <td className="px-5 py-3 font-medium text-stone-900">
                      <button
                        type="button"
                        onClick={() => onOpenCustomer(c._id)}
                        className="hover:text-emerald-700 text-left font-semibold"
                      >
                        {c.name}
                      </button>
                    </td>
                    <td className="px-5 py-3 text-stone-500 whitespace-nowrap">
                      {hasPhone ? `+91 ${c.phone}` : t('dashboard.phoneNotAvailable')}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-bold border"
                        style={{
                          background: badge.bg,
                          color: badge.color,
                          borderColor: badge.border,
                        }}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex gap-2">
                        <button type="button" disabled title={t('common.comingSoon')} className={`${PILL} opacity-50 cursor-not-allowed`} style={PILL_BG}>
                          <Phone size={13} /> {t('dashboard.aiAutoCall')}
                        </button>
                        {link ? (
                          <a href={link} target="_blank" rel="noopener noreferrer" className={PILL} style={PILL_BG}>
                            <MessageCircle size={13} /> {t('dashboard.whatsAppReminder')}
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled
                            title={t('dashboard.phoneNotAvailable')}
                            className={`${PILL} opacity-50 cursor-not-allowed`}
                            style={{ background: '#78716C' }}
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
            <p className="py-3 text-center text-[12.5px] text-stone-500 border-t border-stone-100">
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
  const navigate = useNavigate();

  const [customers, setCustomers] = useState([]);
  const [customerCount, setCustomerCount] = useState(0);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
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
      customerService.getAll(),
      transactionService.getSummary(),
      reminderService.getDashboardSummary({ syncGreeting: true }),
    ])
      .then(([custRes, sumRes, remRes]) => {
        if (cancelled) return;
        setCustomerCount(custRes.data.count ?? 0);
        setCustomers(custRes.data.customers || []);
        setSummary(sumRes.data.summary || EMPTY_SUMMARY);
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
  }, [refreshTick]);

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

  return (
    <DashboardLayout showVoiceBar>
      <div className="space-y-5">
        {/* IST Time-based Good Morning / Good Noon / Good Evening Summary Banner */}
        <div
          className="rounded-2xl border border-emerald-200/70 p-5 sm:p-6 shadow-xs"
          style={{ background: 'linear-gradient(135deg, #ECFDF5 0%, #FFFFFF 60%, #FEF9EE 100%)' }}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-[26px] sm:text-[30px] font-bold text-stone-900 leading-tight">
                {greetingTitle}, {user?.name?.split(' ')[0]}{' '}
                <span className="select-none">{greeting.emoji}</span>
              </h1>
              <p className="text-[14px] font-medium text-emerald-900 mt-1">{greetingHeadline}</p>
              <p className="text-[12.5px] text-stone-600 mt-0.5">{formatISTTodayDate()} (IST)</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowRemModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13.5px] font-semibold text-white shadow-sm hover:brightness-105 transition cursor-pointer"
                style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
              >
                <BellRing size={15} />
                {t('dashboard.createReminder')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/reminders')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-[13.5px] font-semibold bg-white border border-stone-200 text-stone-700 hover:bg-stone-50 transition cursor-pointer"
              >
                {t('dashboard.openReminders')} <ArrowRight size={14} />
              </button>
            </div>
          </div>

          {/* Contextual IST Morning / Noon Highlights */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-emerald-200/60">
            <div className="rounded-xl bg-white/85 border border-stone-200/80 px-3.5 py-2.5">
              <p className="text-[11.5px] text-stone-500 font-medium">
                {greetingPeriod === 'noon' ? t('dashboard.remainingRemindersToday') : t('dashboard.todaysReminders')}
              </p>
              <p className="text-[18px] font-bold text-stone-900 mt-0.5">
                {loading ? '—' : greeting.todaysRemindersCount ?? reminderCounts.today}
              </p>
            </div>
            <div className="rounded-xl bg-white/85 border border-stone-200/80 px-3.5 py-2.5">
              <p className="text-[11.5px] text-stone-500 font-medium">
                {greetingPeriod === 'noon' ? t('dashboard.paymentsReceivedToday') : t('dashboard.pendingCustomerPayments')}
              </p>
              <p className="text-[18px] font-bold text-emerald-700 mt-0.5">
                {loading
                  ? '—'
                  : greetingPeriod === 'noon'
                    ? formatINR(greeting.paymentsReceivedToday ?? 0)
                    : greeting.pendingCustomerPaymentsCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-white/85 border border-stone-200/80 px-3.5 py-2.5">
              <p className="text-[11.5px] text-stone-500 font-medium">{t('dashboard.overdueAccounts')}</p>
              <p className="text-[18px] font-bold text-orange-700 mt-0.5">
                {loading ? '—' : greeting.overdueAccountsCount ?? reminderCounts.overdue}
              </p>
            </div>
            <div className="rounded-xl bg-white/85 border border-stone-200/80 px-3.5 py-2.5">
              <p className="text-[11.5px] text-stone-500 font-medium">
                {greetingPeriod === 'noon' ? t('dashboard.pendingFollowUps') : t('dashboard.totalOutstandingAmount')}
              </p>
              <p className="text-[18px] font-bold text-stone-900 mt-0.5">
                {loading
                  ? '—'
                  : greetingPeriod === 'noon'
                    ? greeting.pendingCustomerPaymentsCount ?? 0
                    : formatINR(greeting.totalOutstandingAmount ?? summary.outstandingBalance)}
              </p>
            </div>
          </div>
        </div>

        {/* Financial KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SummaryCard
            icon={Users}
            label={t('dashboard.kpiTotalCustomers')}
            value={loading || error ? '—' : summary.totalCustomers ?? customerCount}
            color="#2563EB"
          />
          <SummaryCard
            icon={TrendingUp}
            label={t('dashboard.kpiTotalOutstandingCredit')}
            value={loading || error ? '—' : formatINR(summary.outstandingBalance)}
            color="#C2410C"
          />
          <SummaryCard
            icon={ArrowDownLeft}
            label={t('dashboard.kpiTotalPaymentsReceived')}
            value={loading || error ? '—' : formatINR(summary.totalPayments)}
            color="#047857"
          />
          <SummaryCard
            icon={ArrowUpRight}
            label={t('dashboard.kpiTotalCreditGiven')}
            value={loading || error ? '—' : formatINR(summary.totalCredit)}
            color="#4338CA"
          />
        </div>

        {/* Reminder KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SummaryCard
            icon={Clock}
            label={t('dashboard.todaysReminders')}
            value={loading || error ? '—' : reminderCounts.today}
            color="#047857"
          />
          <SummaryCard
            icon={Calendar}
            label={t('dashboard.kpiUpcomingReminders')}
            value={loading || error ? '—' : reminderCounts.upcoming}
            color="#2563EB"
          />
          <SummaryCard
            icon={AlertCircle}
            label={t('dashboard.kpiOverduePayments')}
            value={loading || error ? '—' : reminderCounts.overdue}
            color="#DC2626"
          />
          <SummaryCard
            icon={CheckCircle2}
            label={t('dashboard.kpiCompletedReminders')}
            value={loading || error ? '—' : reminderCounts.completed}
            color="#065F46"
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
