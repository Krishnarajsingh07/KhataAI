import { Bell, CheckCheck, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import notificationService from '../services/notificationService';
import { formatISTDateTime } from '../utils/reminders';

const TYPE_KEYS = {
  all: 'typeAll',
  today_reminder: 'typeTodayReminder',
  upcoming_reminder: 'typeUpcomingReminder',
  overdue_alert: 'typeOverdueAlert',
  payment_received: 'typePaymentReceived',
  reminder_completed: 'typeReminderCompleted',
  morning_summary: 'typeMorningSummary',
  noon_summary: 'typeNoonSummary',
};

export default function NotificationsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    notificationService
      .getAll({ unreadOnly: unreadOnly ? 'true' : undefined, type: typeFilter, page, limit: 15 })
      .then((res) => {
        if (cancelled) return;
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
        setTotal(res.data.total || 0);
        setTotalPages(res.data.totalPages || 1);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [unreadOnly, typeFilter, page, refreshTick]);

  const handleMarkRead = async (n) => {
    if (!n.isRead) {
      await notificationService.markAsRead(n._id);
      setRefreshTick((t) => t + 1);
    }
  };

  const handleMarkAll = async () => {
    await notificationService.markAllAsRead();
    setRefreshTick((t) => t + 1);
  };

  return (
    <DashboardLayout breadcrumb={t('notifications.breadcrumb')}>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-bold text-[var(--text)] tracking-tight">{t('notifications.centerTitle')}</h1>
            <p className="text-[13.5px] text-[var(--muted)] mt-0.5">
              {unreadCount > 0
                ? t(
                    unreadCount === 1 ? 'notifications.unreadAlertOne' : 'notifications.unreadAlertMany',
                    { count: unreadCount }
                  )
                : t('notifications.allRead')}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAll}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13.5px] font-semibold bg-[var(--primary-soft)] text-[#047857] hover:bg-[#D1FAE5] transition self-start sm:self-auto"
            >
              <CheckCheck size={16} />
              {t('notifications.markAllRead')}
            </button>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-[var(--border)] p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setUnreadOnly(false);
                setPage(1);
                setLoading(true);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-[13px] font-semibold ${
                !unreadOnly ? 'bg-[#047857] text-white' : 'bg-[var(--surface)] text-[var(--muted)] border border-[var(--border)]'
              }`}
            >
              {t('notifications.allTab', { count: total })}
            </button>
            <button
              type="button"
              onClick={() => {
                setUnreadOnly(true);
                setPage(1);
                setLoading(true);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-[13px] font-semibold ${
                unreadOnly ? 'bg-[#047857] text-white' : 'bg-[var(--surface)] text-[var(--muted)] border border-[var(--border)]'
              }`}
            >
              {t('notifications.unreadTab', { count: unreadCount })}
            </button>
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
              setLoading(true);
            }}
            className="px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[13px] text-[var(--text)] outline-none"
          >
            {Object.entries(TYPE_KEYS).map(([val, key]) => (
              <option key={val} value={val}>{t(`notifications.${key}`)}</option>
            ))}
          </select>
        </div>

        <div className="bg-white rounded-2xl border border-[var(--border)] shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-20 flex items-center justify-center">
              <Loader2 size={26} className="animate-spin text-[#047857]" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <div className="w-12 h-12 rounded-2xl bg-[var(--primary-soft)] flex items-center justify-center mx-auto mb-3">
                <Bell size={22} className="text-[#047857]" />
              </div>
              <p className="text-[15px] font-bold text-[var(--text)]">{t('notifications.emptyTitle')}</p>
              <p className="text-[13px] text-[var(--muted)] mt-1">
                {t('notifications.emptyHint')}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {notifications.map((n) => (
                <div
                  key={n._id}
                  className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                    n.isRead ? 'bg-white' : 'bg-[var(--primary-soft)]/40'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 ${
                        n.isRead ? 'bg-[#E7E5E4]' : 'bg-[#047857]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[14px] font-bold text-[var(--text)]">{n.title}</p>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#F5F5F4] text-[var(--muted)]">
                          {TYPE_KEYS[n.type] ? t(`notifications.${TYPE_KEYS[n.type]}`) : n.type}
                        </span>
                      </div>
                      <p className="text-[13px] text-[var(--muted)] mt-0.5">{n.description}</p>
                      <p className="text-[11.5px] text-[var(--muted)] mt-1">{formatISTDateTime(n.createdAt)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {n.customer?._id && (
                      <button
                        type="button"
                        onClick={() => navigate(`/customers/${n.customer._id}`)}
                        className="px-3 py-1.5 rounded-xl text-[12px] font-semibold bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface)]"
                      >
                        {t('notifications.viewCustomer')}
                      </button>
                    )}
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n)}
                        className="px-3 py-1.5 rounded-xl text-[12px] font-semibold bg-[var(--primary-soft)] text-[#047857] hover:bg-[#D1FAE5]"
                      >
                        {t('notifications.markRead')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="px-5 py-3 border-t border-[var(--border)] flex items-center justify-between text-[12.5px] text-[var(--muted)]">
              <span>{t('notifications.pageOf', { page, totalPages })}</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    setLoading(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border)] disabled:opacity-40"
                >
                  <ChevronLeft size={13} /> {t('notifications.prev')}
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(totalPages, p + 1));
                    setLoading(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border)] disabled:opacity-40"
                >
                  {t('notifications.next')} <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
