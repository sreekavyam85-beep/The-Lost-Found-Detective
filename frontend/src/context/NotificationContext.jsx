import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { notificationsApi } from '../api/endpoints.js';
import { API_BASE } from '../api/axiosClient.js';
import { useAuth } from './AuthContext.jsx';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveEvents, setLiveEvents] = useState([]);

  const refresh = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const data = await notificationsApi.list();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch {
      // Ignore transient load error
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!user) return undefined;
    let es = null;
    let cancelled = false;

    const connectSse = async () => {
      try {
        const { ticket } = await notificationsApi.streamTicket();
        if (cancelled) return;
        es = new EventSource(`${API_BASE}/api/notifications/stream?ticket=${encodeURIComponent(ticket)}`);

        es.addEventListener('notification:new', (evt) => {
          try {
            const payload = JSON.parse(evt.data);
            setNotifications((prev) => [payload, ...prev]);
            setUnreadCount((c) => c + 1);
          } catch {
            // ignore
          }
        });

        const pushLive = (type) => (evt) => {
          try {
            const payload = JSON.parse(evt.data);
            setLiveEvents((prev) => [{ type, payload, at: Date.now() }, ...prev].slice(0, 25));
          } catch {
            // ignore
          }
        };

        es.addEventListener('investigation:started', pushLive('investigation:started'));
        es.addEventListener('investigation:step', pushLive('investigation:step'));
        es.addEventListener('investigation:completed', pushLive('investigation:completed'));
      } catch {
        // Fallback: polling via refresh if SSE fails
      }
    };

    connectSse();
    return () => {
      cancelled = true;
      if (es) es.close();
    };
  }, [user]);

  const markRead = async (id) => {
    await notificationsApi.markRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  const markAllRead = async () => {
    await notificationsApi.markAllRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    setUnreadCount(0);
  };

  return (
    <NotificationContext.Provider
      value={{ notifications, unreadCount, liveEvents, refresh, markRead, markAllRead }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}
