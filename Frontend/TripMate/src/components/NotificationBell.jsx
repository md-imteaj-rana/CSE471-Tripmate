import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getNotifications, markAllNotificationsRead, markNotificationRead } from '../api/tripApi';
import { useSocketEvents } from '../hooks/useSocketEvents';
import './notificationBell.css';

function timeAgo(value) {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function NotificationBell() {
  const navigate = useNavigate();
  const wrapperRef = useRef(null);
  const seenIdsRef = useRef(new Set());
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    getNotifications()
      .then((data) => {
        seenIdsRef.current = new Set(data.notifications.map((n) => n._id));
        setNotifications(data.notifications);
        setUnreadCount(data.unreadCount);
        setError('');
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useSocketEvents(
    {
      'notification:new': (notification) => {
        if (!seenIdsRef.current.has(notification._id)) {
          seenIdsRef.current.add(notification._id);
          setUnreadCount((count) => count + 1);
        }
        setNotifications((prev) => [notification, ...prev.filter((n) => n._id !== notification._id)].slice(0, 20));
      },
    },
    { onConnect: load }
  );

  useEffect(() => {
    if (!open) return undefined;
    function handleOutside(event) {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false);
    }
    function handleEscape(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  async function openNotification(notification) {
    setOpen(false);
    if (!notification.isRead) {
      setNotifications((prev) => prev.map((n) => (n._id === notification._id ? { ...n, isRead: true } : n)));
      setUnreadCount((count) => Math.max(0, count - 1));
      markNotificationRead(notification._id).catch(() => {});
    }
    if (notification.link) navigate(notification.link);
  }

  async function handleMarkAll() {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await markAllNotificationsRead();
    } catch (err) {
      setError(err.message);
      load();
    }
  }

  return (
    <div className="notif" ref={wrapperRef}>
      <button
        type="button"
        className="nav-btn nav-btn--icon notif__button"
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
      >
        🔔
        {unreadCount > 0 && <span className="notif__badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
      </button>

      {open && (
        <div className="notif__panel" role="region" aria-label="Notifications">
          <div className="notif__header">
            <strong>Notifications</strong>
            {unreadCount > 0 && (
              <button type="button" className="notif__link" onClick={handleMarkAll}>
                Mark all as read
              </button>
            )}
          </div>

          {error && <p className="notif__empty">{error}</p>}
          {!error && notifications.length === 0 && <p className="notif__empty">No notifications yet.</p>}

          <ul className="notif__list">
            {notifications.map((notification) => (
              <li key={notification._id}>
                <button
                  type="button"
                  className={`notif__item ${notification.isRead ? '' : 'notif__item--unread'}`}
                  onClick={() => openNotification(notification)}
                >
                  <span className="notif__title">{notification.title}</span>
                  <span className="notif__message">{notification.message}</span>
                  <span className="notif__time">{timeAgo(notification.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
