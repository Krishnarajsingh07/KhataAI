/**
 * NotificationBell — simple header fallback.
 * onClick toggles a portal panel with "No notifications yet" when empty.
 * Closes on outside click using a mousedown handler.
 */
import { Bell } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { getDeduped } from '../../services/api';

export default function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  // Close on outside click — ignore clicks inside the trigger button or menu.
  useEffect(() => {
    const onMouse = (e) => {
      const insideTrigger = triggerRef.current && triggerRef.current.contains(e.target);
      const insideMenu   = menuRef.current && menuRef.current.contains(e.target);
      if (!insideTrigger && !insideMenu) setOpen(false);
    };
    document.addEventListener('mousedown', onMouse);
    return () => document.removeEventListener('mousedown', onMouse);
  }, []);

  // Load unread count on mount
  useEffect(() => {
    getDeduped('/notifications', { params: { limit: 1 } })
      .then((res) => {
        setUnreadCount(res.data.unreadCount || 0);
      })
      .catch(() => {});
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

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) loadNotifications();
  };

  // Position menu under trigger
  let menuStyle = { top: 'auto', left: 0, zIndex: 9999 };
  if (triggerRef.current) {
    const rect = triggerRef.current.getBoundingClientRect();
    menuStyle.top = `${rect.bottom + 6}px`;
    menuStyle.left = `${Math.max(0, rect.left - 200)}px`;
  }

  console.log('[NotificationBell] notifications array:', notifications);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleToggle}
        ref={triggerRef}
        aria-label="Notifications"
        aria-expanded={open}
        aria-haspopup="true"
        className="relative w-11 h-11 rounded-xl flex items-center justify-center border border-[#EDEBE8] bg-[#FAFAF9] text-[#57534E] hover:bg-[#F5F5F3] hover:text-[#1A1A1A] transition cursor-pointer"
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

      {open && (
        createPortal(
          <div ref={menuRef}
            className="fixed right-0 mt-2 w-80 bg-white rounded-2xl border border-[#EDEBE8] shadow-2xl overflow-hidden"
            style={menuStyle}
          >
            <div className="px-4 py-3 border-b border-[#F5F5F3] flex items-center justify-between">
              <div>
                <h4 className="text-[14px] font-bold text-[#1A1A1A]">Notifications</h4>
                <p className="text-[11.5px] text-[#78716C]">
                  {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                </p>
              </div>
            </div>

            <div className="max-h-[300px] overflow-y-auto divide-y divide-[#F5F5F3]">
              {loading ? (
                <p className="py-8 text-center text-[12.5px] text-[#78716C]">Loading...</p>
              ) : notifications.length === 0 ? (
                <p className="py-8 text-center text-[12.5px] text-[#78716C]">No notifications yet</p>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n._id}
                    type="button"
                    className="w-full text-left px-4 py-3 transition flex items-start gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-bold text-[#1A1A1A] truncate">{n.title}</p>
                      <p className="text-[12px] text-[#57534E] line-clamp-2 mt-0.5">{n.description || ''}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>,
          document.body
        )
      )}
    </div>
  );
}
