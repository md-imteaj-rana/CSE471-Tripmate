import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getMyChats } from '../api/tripApi';
import AppShell from '../components/AppShell';
import Loading from '../components/Loading';
import TripChat from '../components/TripChat';
import { useRemoteData } from '../hooks/useRemoteData';
import './chats.css';

function preview(chat) {
  if (!chat.lastMessage) return 'No messages yet';
  const who = chat.lastMessage.isHost && chat.role !== 'host' ? 'Host' : chat.lastMessage.sender.displayName;
  return `${who}: ${chat.lastMessage.text}`;
}

export default function ChatsPage() {
  const { tripId } = useParams();
  const loadChats = useCallback(() => getMyChats(), []);
  const { data: chats, loading, error, refresh } = useRemoteData(loadChats);

  return (
    <AppShell>
      <title>Chats | TripMate</title>
      <h1 className="page-title">Trip Chats</h1>

      <div className={`chats ${tripId ? 'chats--open' : ''}`}>
        <aside className="chats__list" aria-label="Your trip chats">
          {loading && !chats && <Loading>Loading chats…</Loading>}
          {error && (
            <div className="alert alert--error" role="alert">
              {error}{' '}
              <button type="button" className="nav-btn" onClick={refresh}>
                Retry
              </button>
            </div>
          )}
          {chats && chats.length === 0 && (
            <div className="empty-state">
              <p>You have no trip chats yet. A chat opens when you host a trip or get accepted into one.</p>
              <Link to="/" className="nav-btn auth-link-btn">
                Browse Trips
              </Link>
            </div>
          )}
          {chats?.map((chat) => (
            <Link
              key={chat.tripId}
              to={`/chats/${chat.tripId}`}
              className={`chats__item ${String(chat.tripId) === tripId ? 'chats__item--active' : ''}`}
              aria-current={String(chat.tripId) === tripId ? 'page' : undefined}
            >
              <span className="chats__item-top">
                <strong>{chat.title}</strong>
                {chat.status === 'cancelled' && <span className="status-badge status-badge--cancelled">Cancelled</span>}
              </span>
              <span className="chats__item-meta">
                {chat.role === 'host' ? 'Hosting' : 'Joined'} · {chat.memberCount}{' '}
                {chat.memberCount === 1 ? 'member' : 'members'}
              </span>
              <span className="chats__item-preview">{preview(chat)}</span>
            </Link>
          ))}
        </aside>

        <section className="chats__panel">
          {tripId ? (
            <>
              <Link to="/chats" className="chats__back">
                ← All chats
              </Link>
              <TripChat key={tripId} tripId={tripId} onActivity={refresh} />
            </>
          ) : (
            <div className="chat chat--empty">
              <p className="chat__placeholder">Choose a trip on the left to open its group chat.</p>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
