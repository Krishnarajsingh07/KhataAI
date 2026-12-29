import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpDown,
  Ban,
  BellRing,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Filter,
  Loader2,
  MessageCircle,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  User,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ReminderDetailModal from '../components/reminders/ReminderDetailModal';
import ReminderFormModal from '../components/reminders/ReminderFormModal';
import ReceivePaymentModal from '../components/transactions/ReceivePaymentModal';
import Toast from '../components/ui/Toast';
import { useBusiness } from '../context/business-context';
import DashboardLayout from '../layouts/DashboardLayout';
import { useTranslation } from '../i18n/language-context';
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

const VALID_SECTIONS = new Set(['all', 'today', 'upcoming', 'overdue', 'completed', 'cancelled']);
const VALID_STATUSES = new Set(['all', 'scheduled', 'pending', 'sent', 'completed', 'cancelled', 'failed']);
const VALID_REM_SORTS = new Set(['scheduled_asc', 'scheduled_desc', 'due_asc', 'amount_high', 'amount_low', 'newest']);

const EMPTY_SUMMARY = {
  total: 0,
  today: 0,
  upcoming: 0,
  overdue: 0,
  completed: 0,
  cancelled: 0,
};

const SECTION_TABS = [
  { id: 'today', labelKey: 'reminders.sectionToday' },
  { id: 'upcoming', labelKey: 'reminders.sectionUpcoming' },
  { id: 'overdue', labelKey: 'reminders.sectionOverdue' },
  { id: 'completed', labelKey: 'reminders.sectionCompleted' },
  { id: 'cancelled', labelKey: 'reminders.sectionCancelled' },
  { id: 'all', labelKey: 'common.all' },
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
  const chipVariant = accent === 'var(--success)' ? 'green' : accent === 'var(--warning)' ? 'orange' : accent === 'var(--info)' ? 'blue' : 'purple';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`card-3d flex flex-col gap-3 ${onClick ? 'cursor-pointer' : ''} ${active ? 'border-[var(--ds-emerald)] ring-2 ring-[var(--ds-emerald)]' : ''}`}
      title={label}
      style={{ padding: '24px', minHeight: '150px' }}
    >
      <div className={`chip-3d chip-3d--${chipVariant}`}>
        <Icon size={20} />
      </div>
      <div className="min-w-0">
        <p className="text-[15px] font-medium text-[var(--ds-muted)]" style={{ marginTop: '12px' }}>{label}</p>
        <p className="text-[32px] font-bold text-[var(--ds-ink)]" style={{ fontVariantNumeric: 'tabular-nums', marginTop: '12px', marginBottom: '0' }}>{value}</p>
      </div>
    </button>
  );
}

const AUTOMATION_LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'हिंदी' },
  { value: 'hinglish', label: 'Hinglish' },
  { value: 'mr', label: 'मराठी' },
  { value: 'gu', label: 'ગુજરાતી' },
];

const AUTO_FIELD_CLS =
  'px-2.5 py-1.5 text-[12.5px] rounded-lg border border-[var(--border)] bg-white text-[var(--text)] outline-none focus:border-[#047857]';

function AutomationField({ label, children }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-[var(--muted)]">{label}</span>
      {children}
    </label>
  );
}

function ChannelSelect({ value, onChange, t }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={AUTO_FIELD_CLS}>
      <option value="in_app">{t('reminders.channelInAppShort')}</option>
      <option value="whatsapp">{t('reminders.channelWhatsApp')}</option>
      <option value="sms">{t('reminders.channelSmsShort')}</option>
      <option value="email">{t('reminders.channelEmailShort')}</option>
    </select>
  );
}

function TriggerCard({ title, enabled, onToggle, children }) {
  return (
    <div
      className={`rounded-xl border p-3 space-y-2.5 ${
        enabled ? 'border-[#A7F3D0] bg-[var(--primary-soft)]/40' : 'border-[var(--border)] bg-white'
      }`}
    >
      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onToggle(e.target.checked)}
          className="w-4 h-4 accent-[#047857]"
        />
        <span className="text-[13px] font-semibold text-[var(--text)]">{title}</span>
      </label>
      {enabled && <div className="flex flex-wrap items-end gap-3 pl-6">{children}</div>}
    </div>
  );
}

function AutomationPanel({ onToast }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState('');
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [schedule, setSchedule] = useState(null);

  useEffect(() => {
    let cancelled = false;
    reminderService
      .getSchedule()
      .then((res) => {
        if (!cancelled) setSchedule(res.data.schedule);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err.response?.data?.message || t('reminders.automationLoadError'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  const patch = (p) => setSchedule((s) => ({ ...s, ...p }));
  const patchTrigger = (key, p) => setSchedule((s) => ({ ...s, [key]: { ...s[key], ...p } }));

  const handleSave = async () => {
    if (!schedule) return;
    setSaving(true);
    setNotice('');
    const trigger = (x) => ({
      enabled: x.enabled,
      offsetDays: x.offsetDays,
      channel: x.channel,
      timeOfDay: x.timeOfDay,
    });
    try {
      const res = await reminderService.updateSchedule({
        enabled: schedule.enabled,
        beforeDue: trigger(schedule.beforeDue),
        onDue: trigger(schedule.onDue),
        afterDue: trigger(schedule.afterDue),
        dailyOverdue: trigger(schedule.dailyOverdue),
        weeklyFollowUp: {
          enabled: schedule.weeklyFollowUp.enabled,
          intervalDays: schedule.weeklyFollowUp.intervalDays,
          channel: schedule.weeklyFollowUp.channel,
          timeOfDay: schedule.weeklyFollowUp.timeOfDay,
        },
        defaultLanguage: schedule.defaultLanguage,
        quietHours: schedule.quietHours,
      });
      setSchedule(res.data.schedule);
      setNotice(res.data.message);
      onToast({ message: t('reminders.automationSaved'), type: 'success' });
    } catch (err) {
      setNotice(err.response?.data?.message || t('reminders.automationSaveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleRun = async (dryRun) => {
    setRunning(dryRun ? 'dry' : 'live');
    setNotice('');
    try {
      const res = await reminderService.runAutomation({ dryRun });
      setNotice(res.data.message);
      if (!dryRun) {
        setSchedule((s) => ({
          ...s,
          lastRunAt: new Date().toISOString(),
          lastRunCreated: res.data.created,
        }));
      }
    } catch (err) {
      setNotice(err.response?.data?.message || t('reminders.automationSaveError'));
    } finally {
      setRunning('');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[var(--border)] shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#312E81]/10 text-[#312E81] flex-shrink-0">
            <Zap size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-bold text-[var(--text)]">{t('reminders.automationTitle')}</p>
            <p className="text-[12px] text-[var(--muted)] truncate">{t('reminders.automationSubtitle')}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          {schedule?.enabled && (
            <span className="hidden sm:inline px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--primary-soft)] text-[#047857] border border-[#A7F3D0]">
              {t('reminders.automationOn')}
            </span>
          )}
          <ChevronDown
            size={18}
            className={`text-[var(--muted)] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-4 space-y-3 border-t border-[var(--border)]">
          {loading ? (
            <div className="flex items-center gap-2 text-[12.5px] text-[var(--muted)] py-4">
              <Loader2 size={15} className="animate-spin" /> {t('reminders.loading')}
            </div>
          ) : loadError ? (
            <p className="text-[12.5px] text-red-600 py-2">{loadError}</p>
          ) : schedule ? (
            <>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedule.enabled}
                  onChange={(e) => patch({ enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#047857]"
                />
                <span className="text-[13px] font-semibold text-[var(--text)]">
                  {t('reminders.automationEnable')}
                </span>
              </label>

              {notice && (
                <div className="px-3 py-2 rounded-xl bg-[var(--surface)] text-[12px] text-[var(--muted)]">{notice}</div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <TriggerCard
                  title={t('reminders.automationBeforeDue')}
                  enabled={schedule.beforeDue.enabled}
                  onToggle={(v) => patchTrigger('beforeDue', { enabled: v })}
                >
                  <AutomationField label={t('reminders.automationDaysBefore')}>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={Math.abs(schedule.beforeDue.offsetDays)}
                      onChange={(e) =>
                        patchTrigger('beforeDue', { offsetDays: -Math.abs(Number(e.target.value) || 0) })
                      }
                      className={`${AUTO_FIELD_CLS} w-20`}
                    />
                  </AutomationField>
                  <AutomationField label={t('reminders.automationTime')}>
                    <input
                      type="time"
                      value={schedule.beforeDue.timeOfDay}
                      onChange={(e) => patchTrigger('beforeDue', { timeOfDay: e.target.value })}
                      className={AUTO_FIELD_CLS}
                    />
                  </AutomationField>
                  <AutomationField label={t('reminders.automationChannel')}>
                    <ChannelSelect
                      value={schedule.beforeDue.channel}
                      onChange={(v) => patchTrigger('beforeDue', { channel: v })}
                      t={t}
                    />
                  </AutomationField>
                </TriggerCard>

                <TriggerCard
                  title={t('reminders.automationOnDue')}
                  enabled={schedule.onDue.enabled}
                  onToggle={(v) => patchTrigger('onDue', { enabled: v })}
                >
                  <AutomationField label={t('reminders.automationTime')}>
                    <input
                      type="time"
                      value={schedule.onDue.timeOfDay}
                      onChange={(e) => patchTrigger('onDue', { timeOfDay: e.target.value })}
                      className={AUTO_FIELD_CLS}
                    />
                  </AutomationField>
                  <AutomationField label={t('reminders.automationChannel')}>
                    <ChannelSelect
                      value={schedule.onDue.channel}
                      onChange={(v) => patchTrigger('onDue', { channel: v })}
                      t={t}
                    />
                  </AutomationField>
                </TriggerCard>

                <TriggerCard
                  title={t('reminders.automationAfterDue')}
                  enabled={schedule.afterDue.enabled}
                  onToggle={(v) => patchTrigger('afterDue', { enabled: v })}
                >
                  <AutomationField label={t('reminders.automationDaysAfter')}>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={Math.abs(schedule.afterDue.offsetDays)}
                      onChange={(e) =>
                        patchTrigger('afterDue', { offsetDays: Math.abs(Number(e.target.value) || 0) })
                      }
                      className={`${AUTO_FIELD_CLS} w-20`}
                    />
                  </AutomationField>
                  <AutomationField label={t('reminders.automationTime')}>
                    <input
                      type="time"
                      value={schedule.afterDue.timeOfDay}
                      onChange={(e) => patchTrigger('afterDue', { timeOfDay: e.target.value })}
                      className={AUTO_FIELD_CLS}
                    />
                  </AutomationField>
                  <AutomationField label={t('reminders.automationChannel')}>
                    <ChannelSelect
                      value={schedule.afterDue.channel}
                      onChange={(v) => patchTrigger('afterDue', { channel: v })}
                      t={t}
                    />
                  </AutomationField>
                </TriggerCard>

                <TriggerCard
                  title={t('reminders.automationDailyOverdue')}
                  enabled={schedule.dailyOverdue.enabled}
                  onToggle={(v) => patchTrigger('dailyOverdue', { enabled: v })}
                >
                  <AutomationField label={t('reminders.automationTime')}>
                    <input
                      type="time"
                      value={schedule.dailyOverdue.timeOfDay}
                      onChange={(e) => patchTrigger('dailyOverdue', { timeOfDay: e.target.value })}
                      className={AUTO_FIELD_CLS}
                    />
                  </AutomationField>
                  <AutomationField label={t('reminders.automationChannel')}>
                    <ChannelSelect
                      value={schedule.dailyOverdue.channel}
                      onChange={(v) => patchTrigger('dailyOverdue', { channel: v })}
                      t={t}
                    />
                  </AutomationField>
                </TriggerCard>
              </div>

              <TriggerCard
                title={t('reminders.automationWeeklyFollowUp')}
                enabled={schedule.weeklyFollowUp.enabled}
                onToggle={(v) => patchTrigger('weeklyFollowUp', { enabled: v })}
              >
                <AutomationField label={t('reminders.automationEveryDays')}>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={schedule.weeklyFollowUp.intervalDays}
                    onChange={(e) =>
                      patchTrigger('weeklyFollowUp', {
                        intervalDays: Math.min(30, Math.max(1, Number(e.target.value) || 1)),
                      })
                    }
                    className={`${AUTO_FIELD_CLS} w-20`}
                  />
                </AutomationField>
                <AutomationField label={t('reminders.automationTime')}>
                  <input
                    type="time"
                    value={schedule.weeklyFollowUp.timeOfDay}
                    onChange={(e) => patchTrigger('weeklyFollowUp', { timeOfDay: e.target.value })}
                    className={AUTO_FIELD_CLS}
                  />
                </AutomationField>
                <AutomationField label={t('reminders.automationChannel')}>
                  <ChannelSelect
                    value={schedule.weeklyFollowUp.channel}
                    onChange={(v) => patchTrigger('weeklyFollowUp', { channel: v })}
                    t={t}
                  />
                </AutomationField>
              </TriggerCard>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <AutomationField label={t('reminders.automationLanguage')}>
                  <select
                    value={schedule.defaultLanguage}
                    onChange={(e) => patch({ defaultLanguage: e.target.value })}
                    className={AUTO_FIELD_CLS}
                  >
                    {AUTOMATION_LANGUAGES.map((l) => (
                      <option key={l.value} value={l.value}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </AutomationField>
                <div className="md:col-span-2 rounded-xl border border-[var(--border)] p-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={schedule.quietHours.enabled}
                      onChange={(e) =>
                        patch({ quietHours: { ...schedule.quietHours, enabled: e.target.checked } })
                      }
                      className="w-4 h-4 accent-[#047857]"
                    />
                    <span className="text-[13px] font-semibold text-[var(--text)]">
                      {t('reminders.automationQuietHours')}
                    </span>
                  </label>
                  {schedule.quietHours.enabled && (
                    <div className="flex flex-wrap items-end gap-3 pl-6 mt-2.5">
                      <AutomationField label={t('reminders.automationQuietFrom')}>
                        <input
                          type="time"
                          value={schedule.quietHours.start}
                          onChange={(e) =>
                            patch({ quietHours: { ...schedule.quietHours, start: e.target.value } })
                          }
                          className={AUTO_FIELD_CLS}
                        />
                      </AutomationField>
                      <AutomationField label={t('reminders.automationQuietTo')}>
                        <input
                          type="time"
                          value={schedule.quietHours.end}
                          onChange={(e) =>
                            patch({ quietHours: { ...schedule.quietHours, end: e.target.value } })
                          }
                          className={AUTO_FIELD_CLS}
                        />
                      </AutomationField>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11.5px] text-[var(--muted)]">
                  {t('reminders.automationLastRun')}{' '}
                  <strong>
                    {schedule.lastRunAt
                      ? formatISTDateTime(schedule.lastRunAt)
                      : t('reminders.automationNeverRun')}
                  </strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={Boolean(running) || saving}
                    onClick={() => handleRun(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface)] disabled:opacity-50 cursor-pointer"
                  >
                    {running === 'dry' ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
                    {t('reminders.automationRunDry')}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(running) || saving}
                    onClick={() => handleRun(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold bg-white border border-[#A7F3D0] text-[#047857] hover:bg-[var(--primary-soft)] disabled:opacity-50 cursor-pointer"
                  >
                    {running === 'live' ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                    {t('reminders.automationRunNow')}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white bg-[#047857] hover:bg-[#065F46] disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                    {t('reminders.automationSave')}
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default function RemindersPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { version, activeBusinessId } = useBusiness();

  const rawSection = searchParams.get('section') || 'all';
  const rawSearch = searchParams.get('search') || '';
  const customerFilter = searchParams.get('customerId') || searchParams.get('customer') || '';
  const rawStatus = searchParams.get('status') || 'all';
  const startDate = searchParams.get('startDate') || '';
  const endDate = searchParams.get('endDate') || '';
  const rawSort = searchParams.get('sort') || 'scheduled_asc';

  const section = VALID_SECTIONS.has(rawSection) ? rawSection : 'all';
  const statusFilter = VALID_STATUSES.has(rawStatus) ? rawStatus : 'all';
  const sort = VALID_REM_SORTS.has(rawSort) ? rawSort : 'scheduled_asc';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const [reminders, setReminders] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [customers, setCustomers] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState('');

  const [searchInput, setSearchInput] = useState(rawSearch);
  const [limit, setLimit] = useState(10);
  const [refreshTick, setRefreshTick] = useState(0);

  const [showFormModal, setShowFormModal] = useState(false);
  const [editReminder, setEditReminder] = useState(null);
  const [detailReminder, setDetailReminder] = useState(null);
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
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
          (k === 'section' && v === 'all') ||
          (k === 'status' && v === 'all') ||
          (k === 'sort' && v === 'scheduled_asc') ||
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
  }, [refreshTick, version, activeBusinessId, customerFilter, updateQueryParams]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === rawSearch) return undefined;
    const timer = setTimeout(() => {
      updateQueryParams({ search: trimmed, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, rawSearch, updateQueryParams]);

  useEffect(() => {
    let cancelled = false;

    reminderService
      .getAll({
        section,
        search: rawSearch,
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
          setFetchError(err.response?.data?.message || t('reminders.loadError'));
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
  }, [section, rawSearch, customerFilter, statusFilter, startDate, endDate, sort, page, limit, refreshTick, t, version, activeBusinessId]);

  const triggerReload = () => {
    setFetching(true);
    setRefreshTick((t) => t + 1);
  };

  const hasActiveFilters =
    section !== 'all' ||
    Boolean(searchInput.trim() || rawSearch) ||
    Boolean(customerFilter) ||
    statusFilter !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    sort !== 'scheduled_asc';

  const handleResetFilters = () => {
    setSearchInput('');
    setSearchParams({}, { replace: true });
    setFetching(true);
  };

  const handleSaved = (_saved, isEdit) => {
    setShowFormModal(false);
    setEditReminder(null);
    if (!isEdit) updateQueryParams({ page: 1 });
    triggerReload();
    setToast({
      message: isEdit ? t('reminders.toastUpdated') : t('reminders.toastScheduled'),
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

  const handleQuickComplete = async (r) => {
    try {
      await reminderService.complete(r._id);
      triggerReload();
      setToast({ message: t('reminders.toastCompleted'), type: 'success' });
    } catch (err) {
      setToast({
        message: err.response?.data?.message || t('reminders.errorComplete'),
        type: 'error',
      });
    }
  };

  const handleQuickCancel = async (r) => {
    try {
      await reminderService.cancel(r._id);
      triggerReload();
      setToast({ message: t('reminders.toastCancelled'), type: 'success' });
    } catch (err) {
      setToast({
        message: err.response?.data?.message || t('reminders.errorCancel'),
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
      if (deletingLast) updateQueryParams({ page: page - 1 });
      triggerReload();
      setToast({ message: t('reminders.toastDeleted'), type: 'success' });
    } catch (err) {
      setToast({
        message: err.response?.data?.message || t('reminders.errorDelete'),
        type: 'error',
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(total, page * limit);

  const statusLabel = {
    scheduled: t('reminders.statusScheduled'),
    pending: t('reminders.statusPending'),
    sent: t('reminders.statusSent'),
    completed: t('reminders.statusCompleted'),
    cancelled: t('reminders.statusCancelled'),
    failed: t('reminders.statusFailed'),
  };
  const channelLabel = {
    in_app: t('reminders.channelInAppFull'),
    whatsapp: t('reminders.channelWhatsApp'),
    sms: t('reminders.channelSmsFull'),
    email: t('reminders.channelEmailFull'),
  };
  const typeLabel = {
    payment_reminder: t('reminders.typePaymentReminder'),
    overdue_reminder: t('reminders.typeOverdueReminder'),
    follow_up: t('reminders.typeFollowUp'),
  };
  const sectionLabel = {
    today: t('reminders.sectionToday'),
    upcoming: t('reminders.sectionUpcoming'),
    overdue: t('reminders.sectionOverdue'),
    completed: t('reminders.sectionCompleted'),
    cancelled: t('reminders.sectionCancelled'),
  };

  return (
    <DashboardLayout breadcrumb={t('nav.reminders')}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-bold text-[var(--text)] tracking-tight">
              {t('reminders.title')}
            </h1>
            <p className="text-[13.5px] text-[var(--muted)] mt-0.5">
              {t('reminders.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditReminder(null);
              setShowFormModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl shadow-sm transition hover:brightness-105 cursor-pointer self-start sm:self-auto"
            style={{ background: 'linear-gradient(135deg, #312E81, #4F46E5)' }}
          >
            <Plus size={16} />
            {t('reminders.createReminder')}
          </button>
        </div>

        <AutomationPanel onToast={setToast} />

        {/* 5 Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <SummaryCard
            icon={BellRing}
            label={t('reminders.totalReminders')}
            value={loading ? '—' : summary.total}
            accent="#312E81"
            active={section === 'all'}
            onClick={() => {
              updateQueryParams({ section: 'all', page: 1 });
              setFetching(true);
            }}
          />
          <SummaryCard
            icon={Clock}
            label={t('reminders.todayReminders')}
            value={loading ? '—' : summary.today}
            accent="#047857"
            active={section === 'today'}
            onClick={() => {
              updateQueryParams({ section: 'today', page: 1 });
              setFetching(true);
            }}
          />
          <SummaryCard
            icon={Calendar}
            label={t('reminders.sectionUpcoming')}
            value={loading ? '—' : summary.upcoming}
            accent="#2563EB"
            active={section === 'upcoming'}
            onClick={() => {
              updateQueryParams({ section: 'upcoming', page: 1 });
              setFetching(true);
            }}
          />
          <SummaryCard
            icon={AlertCircle}
            label={t('reminders.sectionOverdue')}
            value={loading ? '—' : summary.overdue}
            accent="#C2410C"
            active={section === 'overdue'}
            onClick={() => {
              updateQueryParams({ section: 'overdue', page: 1 });
              setFetching(true);
            }}
          />
          <SummaryCard
            icon={CheckCircle2}
            label={t('reminders.sectionCompleted')}
            value={loading ? '—' : summary.completed}
            accent="#065F46"
            active={section === 'completed'}
            onClick={() => {
              updateQueryParams({ section: 'completed', page: 1 });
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
                  updateQueryParams({ section: tab.id, page: 1 });
                  setFetching(true);
                }}
                className={`px-3.5 py-2 rounded-xl text-[13px] font-semibold transition inline-flex items-center gap-2 cursor-pointer ${
                  active
                    ? 'bg-[#4F46E5] text-white shadow-xs'
                    : 'bg-white border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface)]'
                }`}
              >
                <span>{t(tab.labelKey)}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-[#F5F5F4] text-[var(--muted)]'
                  }`}
                >
                  {countVal}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-white rounded-2xl border border-[var(--border)] p-4 shadow-xs space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <input
                type="text"
                aria-label={t('reminders.searchAria')}
                placeholder={t('reminders.searchPlaceholder')}
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setFetching(true);
                }}
                className="w-full pl-10 pr-9 py-2.5 text-[13.5px] rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] outline-none focus:bg-white focus:border-[#047857]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    updateQueryParams({ search: '', page: 1 });
                    setFetching(true);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="md:col-span-3 relative">
              <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
              <select
                aria-label={t('reminders.filterByCustomer')}
                value={customerFilter}
                onChange={(e) => {
                  updateQueryParams({ customerId: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] outline-none focus:border-[#047857]"
              >
                <option value="">{t('reminders.allCustomers')}</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 relative">
              <Filter size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
              <select
                aria-label={t('reminders.filterByStatus')}
                value={statusFilter}
                onChange={(e) => {
                  updateQueryParams({ status: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] outline-none focus:border-[#047857]"
              >
                <option value="all">{t('reminders.allStatuses')}</option>
                <option value="scheduled">{t('reminders.statusScheduled')}</option>
                <option value="pending">{t('reminders.statusPending')}</option>
                <option value="sent">{t('reminders.statusSent')}</option>
                <option value="completed">{t('reminders.statusCompleted')}</option>
                <option value="cancelled">{t('reminders.statusCancelled')}</option>
                <option value="failed">{t('reminders.statusFailed')}</option>
              </select>
            </div>

            <div className="md:col-span-3 relative">
              <ArrowUpDown size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
              <select
                aria-label={t('reminders.sortAria')}
                value={sort}
                onChange={(e) => {
                  updateQueryParams({ sort: e.target.value, page: 1 });
                  setFetching(true);
                }}
                className="w-full pl-9 pr-3 py-2.5 text-[13.5px] rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] outline-none focus:border-[#047857]"
              >
                <option value="scheduled_asc">{t('reminders.sortScheduledSoonest')}</option>
                <option value="scheduled_desc">{t('reminders.sortScheduledLatest')}</option>
                <option value="due_asc">{t('reminders.sortDueEarliest')}</option>
                <option value="amount_high">{t('reminders.sortAmountHigh')}</option>
                <option value="amount_low">{t('reminders.sortAmountLow')}</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5 text-[12.5px] text-[var(--muted)]">
              <label className="inline-flex items-center gap-2">
                <span>{t('reminders.from')}</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    updateQueryParams({ startDate: e.target.value, page: 1 });
                    setFetching(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[12.5px]"
                />
              </label>
              <label className="inline-flex items-center gap-2">
                <span>{t('reminders.to')}</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    updateQueryParams({ endDate: e.target.value, page: 1 });
                    setFetching(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[12.5px]"
                />
              </label>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#047857] hover:underline"
              >
                <RotateCcw size={13} /> {t('reminders.resetFilters')}
              </button>
            )}
          </div>
        </div>

        {/* List */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-[var(--border)] py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 size={28} className="animate-spin text-[#047857]" />
            <p className="text-[13px] text-[var(--muted)]">{t('reminders.loading')}</p>
          </div>
        ) : fetchError ? (
          <div className="bg-white rounded-2xl border border-red-200 py-14 px-6 text-center">
            <p className="text-[15px] font-semibold text-[var(--text)] mb-1">{t('reminders.loadErrorTitle')}</p>
            <p className="text-[13px] text-[var(--muted)] mb-5">{fetchError}</p>
            <button
              type="button"
              onClick={triggerReload}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white bg-[#047857]"
            >
              <RotateCcw size={14} /> {t('common.retry')}
            </button>
          </div>
        ) : reminders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[var(--border)] py-14 px-6 text-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-[var(--primary-soft)] flex items-center justify-center mx-auto mb-4">
              <BellRing size={26} className="text-[#047857]" />
            </div>
            <h3 className="text-[18px] font-bold text-[var(--text)] mb-1.5">
              {hasActiveFilters
                ? t('reminders.emptyNoMatch')
                : section === 'all'
                  ? t('reminders.emptyAll')
                  : t('reminders.emptySection', { section: sectionLabel[section] || section })}
            </h3>
            <p className="text-[13.5px] text-[var(--muted)] max-w-sm mx-auto mb-6">
              {t('reminders.emptySub')}
            </p>
            <button
              type="button"
              onClick={() => {
                setEditReminder(null);
                setShowFormModal(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[14px] rounded-xl"
              style={{ background: 'linear-gradient(135deg, #312E81, #4F46E5)' }}
            >
              <Plus size={15} /> {t('reminders.createReminder')}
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
                  className="bg-white rounded-2xl border border-[var(--border)] p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:border-[#D6D3D1] transition"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => cust._id && navigate(`/customers/${cust._id}`)}
                        className="text-[15.5px] font-bold text-[var(--text)] hover:text-[#047857] text-left"
                      >
                        {cust.name || t('reminders.customerFallback')}
                      </button>
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                        style={{
                          background: statusMeta.bg,
                          color: statusMeta.color,
                          borderColor: statusMeta.border,
                        }}
                      >
                        {statusLabel[r.status] || statusMeta.label}
                      </span>
                      {r.isOverdue && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
                          {t('reminders.overdueBadge', { count: r.overdueDays })}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#F5F5F4] text-[var(--muted)]">
                        {channelLabel[r.channel] || REMINDER_CHANNEL_MAP[r.channel]}
                      </span>
                      <span className="text-[11.5px] text-[var(--muted)]">
                        {typeLabel[r.reminderType] || REMINDER_TYPE_MAP[r.reminderType]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[var(--muted)]">
                      <span>
                        {t('reminders.reminderLabel')} <strong className="text-[var(--text)]">{formatINR(r.amount)}</strong>
                      </span>
                      <span>
                        {t('reminders.remainingBalLabel')} <strong className="text-[#C2410C]">{formatINR(r.remainingBalance)}</strong>
                      </span>
                      <span>
                        {t('reminders.dueLabel')} <strong>{formatISTDate(r.dueDate)}</strong>
                      </span>
                      <span>
                        {t('reminders.scheduledLabel')} <strong>{formatISTDateTime(r.scheduledAt)}</strong>
                      </span>
                    </div>

                    {r.message && (
                      <p className="text-[12.5px] text-[var(--muted)] line-clamp-1">{r.message}</p>
                    )}
                    {r.autoResolvedReason === 'balance_settled' && (
                      <p className="text-[11.5px] font-medium text-[#047857]">
                        {t('reminders.autoResolved')}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                    {isActive && r.remainingBalance > 0 && cust?._id && (
                      <button
                        type="button"
                        onClick={() => setPaymentTarget({ customer: cust, balance: r.remainingBalance })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-semibold bg-[#047857] text-white hover:brightness-105 transition"
                      >
                        <ArrowDownLeft size={13} /> {t('customers.payNow')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailReminder(r)}
                      title={t('reminders.viewDetailsTitle')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-semibold bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface)]"
                    >
                      <Eye size={13} /> {t('reminders.details')}
                    </button>
                    {r.whatsappUrl && isActive && (
                      <a
                        href={r.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-semibold bg-[var(--primary-soft)] text-[#047857] hover:bg-[#D1FAE5]"
                      >
                        <MessageCircle size={13} /> {t('reminders.whatsapp')}
                      </a>
                    )}
                    {isActive && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleQuickComplete(r)}
                          title={t('reminders.markCompletedTitle')}
                          className="p-2 rounded-xl bg-[var(--primary-soft)] text-[#047857] hover:bg-[#D1FAE5]"
                        >
                          <CheckCircle2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditReminder(r);
                            setShowFormModal(true);
                          }}
                          title={t('reminders.editReminderTitle')}
                          className="p-2 rounded-xl bg-[#F5F5F4] text-[var(--muted)] hover:bg-[#E7E5E4]"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickCancel(r)}
                          title={t('reminders.cancelReminderTitle')}
                          className="p-2 rounded-xl bg-amber-50 text-amber-700 hover:bg-amber-100"
                        >
                          <Ban size={14} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(r)}
                      title={t('reminders.deleteReminderTitle')}
                      className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Pagination */}
            <div className="bg-white rounded-2xl border border-[var(--border)] px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center justify-between sm:justify-start gap-4 text-[12.5px] text-[var(--muted)]">
                <span>
                  {t('reminders.showing')} <strong className="text-[var(--text)]">{startItem}–{endItem}</strong>{' '}
                  {t('reminders.of')} <strong className="text-[var(--text)]">{total}</strong>{' '}
                  {t(total === 1 ? 'reminders.reminderSingular' : 'reminders.reminderPlural')}
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>{t('reminders.rows')}</span>
                  <select
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      updateQueryParams({ page: 1 });
                      setFetching(true);
                    }}
                    className="px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[12.5px]"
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
                    updateQueryParams({ page: Math.max(1, page - 1) });
                    setFetching(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border)] text-[12.5px] font-semibold text-[var(--muted)] disabled:opacity-40"
                >
                  <ChevronLeft size={14} /> {t('reminders.prev')}
                </button>
                {getPageNumbers(page, totalPages).map((item, idx) =>
                  item === '...' ? (
                    <span key={`e-${idx}`} className="px-2 text-[12.5px] text-[var(--muted)]">…</span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        updateQueryParams({ page: item });
                        setFetching(true);
                      }}
                      className={`min-w-8 h-8 px-2 rounded-lg text-[12.5px] font-semibold ${
                        item === page ? 'bg-[#047857] text-white' : 'text-[var(--muted)] hover:bg-[var(--surface)]'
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
                    updateQueryParams({ page: Math.min(totalPages, page + 1) });
                    setFetching(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border)] text-[12.5px] font-semibold text-[var(--muted)] disabled:opacity-40"
                >
                  {t('reminders.next')} <ChevronRight size={14} />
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
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 border border-[var(--border)] shadow-2xl">
            <h3 className="text-[17px] font-bold text-[var(--text)] mb-2">{t('reminders.deleteTitle')}</h3>
            <p className="text-[13.5px] text-[var(--muted)] mb-5">
              {t('reminders.deleteBodyPrefix')} <strong className="text-[var(--text)]">{formatINR(deleteTarget.amount)}</strong> {t('reminders.deleteBodyFor')}{' '}
              <strong className="text-[var(--text)]">{deleteTarget.customer?.name || t('reminders.deleteCustomerFallback')}</strong>{t('reminders.deleteBodySuffix')}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-[var(--border)] text-[13px] font-semibold text-[var(--muted)]"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={handleConfirmDelete}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-[13px] font-semibold"
              >
                {deleteLoading ? t('reminders.deleting') : t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {paymentTarget && (
        <ReceivePaymentModal
          customer={paymentTarget.customer}
          outstandingBalance={paymentTarget.balance}
          onClose={() => setPaymentTarget(null)}
          onSaved={handlePaymentSaved}
        />
      )}

      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
