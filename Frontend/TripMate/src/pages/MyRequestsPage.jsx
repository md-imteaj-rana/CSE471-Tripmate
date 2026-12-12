import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMyJoinRequests, withdrawJoinRequest } from '../api/tripApi';
import AppShell from '../components/AppShell';
import Loading from '../components/Loading';
import { useLiveTrips } from '../hooks/useRemoteData';

const STATUS_FILTERS = ['all', 'pending', 'accepted', 'rejected', 'withdrawn'];

function formatDate(dateStr) {
  if (!dateStr) return 'TBD';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function MyRequestsPage() {
  const navigate = useNavigate();
  const { data: requests = [], loading, error, refresh } = useLiveTrips(getMyJoinRequests);
  const [statusFilter, setStatusFilter] = useState('all');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState('');

  async function handleWithdraw(requestId) {
    setBusyId(requestId);
    setNotice('');
    setActionError('');
    try {
      const result = await withdrawJoinRequest(requestId);
      setNotice(result.message);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
      refresh();
    }
  }

  const visible =
    statusFilter === 'all' ? requests : requests.filter((r) => r.status === statusFilter);

  return (
    <AppShell>
      <title>My Join Requests | TripMate</title>
      <h1 className="page-title">My Join Requests</h1>

      <div className="request-filters" role="group" aria-label="Filter by status">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status}
            type="button"
            className={`nav-btn ${statusFilter === status ? 'nav-btn--active' : ''}`}
            aria-pressed={statusFilter === status}
            onClick={() => setStatusFilter(status)}
          >
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </button>
        ))}
      </div>

      {notice && (
        <div className="alert alert--success" role="status">
          {notice}
        </div>
      )}

      {actionError && <div className="alert alert--error" role="alert">{actionError}</div>}

      {error && (
        <div className="alert alert--error home-alert" role="alert">
          <span>{error}</span>
          <button type="button" className="nav-btn" onClick={refresh}>
            Retry
          </button>
        </div>
      )}

      {loading && <Loading>{requests.length ? 'Updating your requests…' : 'Loading your requests…'}</Loading>}

      {!loading && !error && visible.length === 0 && (
        <div className="empty-state">
          <p>
            {requests.length === 0
              ? "You haven't requested to join any trips yet."
              : `You have no ${statusFilter} requests.`}
          </p>
          <button type="button" className="nav-btn" onClick={() => navigate('/')}>
            Browse Trips
          </button>
        </div>
      )}

      {visible.length > 0 && (
        <section className="trip-list" aria-label="My join requests">
          {visible.map((request) => {
            const trip = request.trip;

            return (
              <article key={request._id} className="trip-card">
                {trip?.coverImageUrl ? (
                  <img src={trip.coverImageUrl} alt={trip.destination?.name || trip.title} />
                ) : (
                  <div className="trip-card__placeholder">No Photo</div>
                )}

                <div className="trip-card__info">
                  <strong>{trip?.title || 'Trip no longer available'}</strong>
                  {trip && (
                    <>
                      <span>Destination : {trip.destination?.name}</span>
                      <span>
                        Dates : {formatDate(trip.startAt)} – {formatDate(trip.endAt)}
                      </span>
                      <span className="trip-card__host">Host : {trip.hostName}</span>
                    </>
                  )}
                </div>

                <div className="trip-card__info">
                  <span>Requested : {formatDate(request.requestedAt)}</span>
                  {request.decidedAt && <span>Decided : {formatDate(request.decidedAt)}</span>}
                  {request.withdrawnAt && (
                    <span>Withdrawn : {formatDate(request.withdrawnAt)}</span>
                  )}
                  <div className="trip-card__badges">
                    <span className={`status-badge status-badge--${request.status}`}>
                      {request.status}
                    </span>
                  </div>
                </div>

                <div className="trip-card__action request-actions">
                  {trip && (
                    <button
                      type="button"
                      className="nav-btn"
                      onClick={() => navigate(`/trips/${trip._id}`)}
                    >
                      View Trip
                    </button>
                  )}
                  {request.status === 'pending' && (
                    <button
                      type="button"
                      className="nav-btn"
                      disabled={Boolean(busyId) || loading}
                      onClick={() => handleWithdraw(request._id)}
                    >
                      {busyId === request._id ? <Loading>Withdrawing…</Loading> : 'Withdraw'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </AppShell>
  );
}
