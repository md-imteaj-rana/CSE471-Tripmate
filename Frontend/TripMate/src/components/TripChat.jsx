import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getTripMessages, sendTripMessage } from '../api/tripApi';
import { useAuth } from '../context/authHelpers';
import { useSocketEvents } from '../hooks/useSocketEvents';
import { formatDate } from '../utils/format';
import Loading from './Loading';

function timeLabel(value) {
  return new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function dayLabel(value) {
  return new Date(value).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function mergeMessages(current, incoming) {
  const byId = new Map(current.map((m) => [m._id, m]));
  incoming.forEach((m) => byId.set(m._id, m));
  return [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

export default function TripChat({ tripId, onActivity }) {
  const { user } = useAuth();
  const listRef = useRef(null);
  const stickToBottom = useRef(true);
  const [chat, setChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [liveError, setLiveError] = useState('');

  const loadLatest = useCallback(() => {
    return getTripMessages(tripId).then(
      (data) => {
        setChat(data);
        setMessages((prev) => mergeMessages(prev, data.messages));
        setHasMore(data.hasMore);
        setError('');
      },
      (err) => setError(err.message)
    );
  }, [tripId]);

  useEffect(() => {
    loadLatest();
  }, [loadLatest]);

  const { status } = useSocketEvents(
    {
      'chat:message': (message) => {
        if (String(message.tripId) !== String(tripId)) return;
        setMessages((prev) => mergeMessages(prev, [message]));
        onActivity?.();
      },
    },
    {
      onConnect: (socket) => {
        socket.emit('chat:join', { tripId }, (reply) => {
          setLiveError(reply?.ok ? '' : reply?.message || 'Live updates are unavailable for this chat.');
        });
        loadLatest();
      },
    }
  );

  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
  }, [messages]);

  function handleScroll() {
    const list = listRef.current;
    if (!list) return;
    stickToBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  }

  async function loadOlder() {
    if (!messages.length) return;
    setLoadingOlder(true);
    stickToBottom.current = false;
    try {
      const data = await getTripMessages(tripId, messages[0].createdAt);
      setMessages((prev) => mergeMessages(prev, data.messages));
      setHasMore(data.hasMore);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleSend(event) {
    event?.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setSendError('');
    try {
      const message = await sendTripMessage(tripId, trimmed);
      stickToBottom.current = true;
      setMessages((prev) => mergeMessages(prev, [message]));
      setText('');
      onActivity?.();
    } catch (err) {
      setSendError(err.message);
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  }

  if (error && !chat) {
    return (
      <div className="chat chat--empty">
        <div className="alert alert--error" role="alert">
          {error}
        </div>
        <Link to="/chats" className="nav-btn auth-link-btn">
          Back to chats
        </Link>
      </div>
    );
  }

  if (!chat) {
    return (
      <div className="chat chat--empty">
        <Loading>Loading messages…</Loading>
      </div>
    );
  }

  return (
    <div className="chat">
      <header className="chat__header">
        <div>
          <h2 className="chat__title">{chat.trip.title}</h2>
          <span className="chat__sub">
            {chat.trip.destination} · {formatDate(chat.trip.startAt)} – {formatDate(chat.trip.endAt)} ·{' '}
            {chat.role === 'host' ? 'You are the host' : 'Participant'}
          </span>
        </div>
        <span className={`realtime-pill ${status === 'connected' && !liveError ? 'realtime-pill--live' : ''}`}>
          {status === 'connected' && !liveError ? '● Live' : '○ Connecting…'}
        </span>
      </header>

      {liveError && <p className="chat__notice">{liveError}</p>}

      <div className="chat__messages" ref={listRef} onScroll={handleScroll} aria-live="polite">
        {hasMore && (
          <button type="button" className="chat__older" disabled={loadingOlder} onClick={loadOlder}>
            {loadingOlder ? 'Loading…' : 'Load earlier messages'}
          </button>
        )}

        {messages.length === 0 && (
          <p className="chat__placeholder">No messages yet. Say hello to your trip group!</p>
        )}

        {messages.map((message, index) => {
          const mine = String(message.sender._id) === String(user?._id);
          const day = dayLabel(message.createdAt);
          const showDay = index === 0 || day !== dayLabel(messages[index - 1].createdAt);

          return (
            <div key={message._id}>
              {showDay && <div className="chat__day">{day}</div>}
              <div className={`chat__bubble-row ${mine ? 'chat__bubble-row--mine' : ''}`}>
                <div className={`chat__bubble ${mine ? 'chat__bubble--mine' : ''}`}>
                  {!mine && (
                    <span className="chat__sender">
                      {message.sender.displayName}
                      {message.isHost && <span className="qa-tag qa-tag--host">Host</span>}
                    </span>
                  )}
                  <p className="chat__text">{message.text}</p>
                  <span className="chat__time">{timeLabel(message.createdAt)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {chat.canSend ? (
        <form className="chat__composer" onSubmit={handleSend}>
          <label htmlFor="chat-input" className="visually-hidden">
            Message
          </label>
          <textarea
            id="chat-input"
            className="chat__input"
            rows={1}
            maxLength={1000}
            placeholder="Write a message…"
            title="Enter to send, Shift+Enter for a new line"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button type="submit" className="btn-primary btn-primary--small" disabled={sending || !text.trim()}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </form>
      ) : (
        <p className="chat__notice">This trip was cancelled, so the chat is read-only.</p>
      )}
      {sendError && (
        <div className="alert alert--error chat__send-error" role="alert">
          {sendError}
        </div>
      )}
    </div>
  );
}
