import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../services/api';

/**
 * Shared notification polling hook:
 * - Polls GET /api/notifications?limit=1 every 60 seconds
 * - Pauses when document.visibilityState is hidden
 * - Refreshes immediately when tab becomes visible or manually triggered (e.g. bell opens)
 * - Prevents multiple components from duplicating network requests
 */
let globalUnreadCount = 0;
let globalNotifications = [];
let listeners = new Set();
let timerId = null;
let isFetching = false;

async function fetchNotifications(limit = 1) {
  if (isFetching) return;
  isFetching = true;
  try {
    const res = await api.get('/notifications', { params: { limit } });
    globalUnreadCount = res.data.unreadCount || 0;
    if (limit > 1) {
      globalNotifications = res.data.notifications || [];
    }
    listeners.forEach((listener) => listener({ unreadCount: globalUnreadCount, notifications: globalNotifications }));
  } catch (err) {
    console.error('[useNotificationPolling] poll error:', err.message);
  } finally {
    isFetching = false;
  }
}

export function useNotificationPolling() {
  const [unreadCount, setUnreadCount] = useState(globalUnreadCount);
  const [notifications, setNotifications] = useState(globalNotifications);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const listener = (data) => {
      setUnreadCount(data.unreadCount);
      if (data.notifications) setNotifications(data.notifications);
    };
    listeners.add(listener);

    // Initial fetch if empty
    if (listeners.size === 1) {
      fetchNotifications(1);
    }

    return () => {
      listeners.delete(listener);
    };
  }, []);

  // Setup 60s poll + visibility change listener
  useEffect(() => {
    const startPoll = () => {
      if (timerId) clearInterval(timerId);
      timerId = setInterval(() => {
        if (document.visibilityState === 'visible') {
          fetchNotifications(1);
        }
      }, 60000);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchNotifications(1);
        startPoll();
      } else {
        if (timerId) clearInterval(timerId);
      }
    };

    startPoll();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (timerId) clearInterval(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const refreshList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await fetchNotifications(8);
      setNotifications(globalNotifications);
      setUnreadCount(globalUnreadCount);
    } catch {
      setError('Unable to load notifications. Please try again later.');
    } finally {
      setLoading(false);
    }
  }, []);

  const markAllRead = useCallback(async () => {
    try {
      await api.patch('/notifications/read-all');
      globalUnreadCount = 0;
      globalNotifications = globalNotifications.map(n => ({ ...n, read: true }));
      listeners.forEach((listener) => listener({ unreadCount: 0, notifications: globalNotifications }));
    } catch (err) {
      console.error('[useNotificationPolling] mark all read error:', err.message);
      throw err;
    }
  }, []);

  return {
    unreadCount,
    notifications,
    loading,
    error,
    refreshList,
    markAllRead,
  };
}
