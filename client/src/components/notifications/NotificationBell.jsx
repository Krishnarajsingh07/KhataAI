import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../i18n/language-context';
import notificationService from '../../services/notificationService';
import { getDeduped } from '../../services/api';
import { formatISTDateTime } from '../../utils/reminders';

export default function NotificationBell() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);
  const panelRef = useRef(null);

  // Load the unread count once on mount so the badge is populated without
  // waiting for the user to open the bell.  Uses getDeduped so a simultaneous
  // mount (React StrictMode or multiple renders) issues only one network call.
  useEffect(() => {
    const ctrl = new AbortController();
    getDeduped('/notifications', { params: { limit: 1 } })
      .then((res) => {
        if (ctrl.signal.aborted) return;
        setUnreadCount(res.data.unreadCount || 0);
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || err?.name === 'CanceledError') return;
        // non-critical — badge just stays at 0
      });
    return () => ctrl.abort();
  }, []);

  const loadNotifications = () => {
    setLoading(true);
    getDeduped('/notifications', { params: { limit: 8 } })
      .then((res) => {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const handleOutside = (e) => {
      const insideTrigger = containerRef.current && containerRef.current.contains(e.target);
      const insidePanel   = panelRef.current && panelRef.current.contains(e.target);
      if (!insideTrigger && !insidePanel) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      setLoading(true);
      loadNotifications();
    }
  };

  const handleMarkRead = async (notif) => {
    if (!notif.isRead) {
      try {
        await notificationService.markAsRead(notif._id);
        setNotifications((prev) =>
          prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore transient error
      }
    }
    if (notif.customer?._id) {
      setOpen(false);
      navigate(`/customers/${notif.customer._id}`);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label={t('notifications.bellTitle')}
        aria-expanded={open}
        aria-haspopup="true"
        className="relative w-11 h-11 rounded-xl flex items-center justify-center border border-[#EDEBE8] bg-[#FAFAF9] text-[#57534E] hover:bg-[#F5F5F3] hover:text-[#1A1A1A] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--focus] focus-visible:ring-offset-1"
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
            style={{ background: '#C2410C' }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown portaled to document.body so it paints above all page content */}
      {open && (
        createPortal(
          <div ref={panelRef}
            className="fixed right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-[#EDEBE8] shadow-2xl overflow-hidden"
            style={{ zIndex: 9999 }}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#F5F5F3]">
              <div>
                <h4 className="text-[14px] font-bold text-[#1A1A1A]">{t('notifications.bellTitle')}</h4>
                <p className="text-[11.5px] text-[#78716C]">
                  {unreadCount > 0 ? t('notifications.unreadShort', { count: unreadCount }) : t('notifications.allCaughtUp')}
                </p>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#047857] hover:underline"
                >
                  <CheckCheck size={13} />
                  {t('notifications.markAllReadShort')}
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-[#F5F5F3]">
              {loading ? (
                <p className="py-8 text-center text-[12.5px] text-[#78716C]">{t('notifications.loading')}</p>
              ) : notifications.length === 0 ? (
                <p className="py-8 text-center text-[12.5px] text-[#78716C]">{t('notifications.emptyBell')}</p>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n._id}
                    type="button"
                    onClick={() => handleMarkRead(n)}
                    className={`w-full text-left px-4 py-3 hover:bg-[#FAFAF9] transition flex items-start gap-2.5 ${
                      n.isRead ? 'bg-white' : 'bg-[#ECFDF5]/40'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                        n.isRead ? 'bg-transparent' : 'bg-[#047857]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-bold text-[#1A1A1A] truncate">{n.title}</p>
                      <p className="text-[12px] text-[#57534E] line-clamp-2 mt-0.5">{n.description}</p>
                      <p className="text-[10.5px] text-[#A8A29E] mt-1">{formatISTDateTime(n.createdAt)}</p>
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-[#F5F5F3] bg-[#FAFAF9] flex items-center justify-between text-[12px]">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate('/reminders');
                }}
                className="font-semibold text-[#57534E] hover:text-[#1A1A1A]"
              >
                {t('notifications.viewReminders')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate('/notifications');
                }}
                className="inline-flex items-center gap-1 font-semibold text-[#047857] hover:underline"
              >
                {t('notifications.allNotifications')} <ExternalLink size={11} />
              </button>
            </div>
          </div>,
          document.body
        )
      )}
    </div>
  );
}
