import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMyJoinRequests, withdrawJoinRequest } from '../api/tripApi';
import AppShell from '../components/AppShell';
import { useTripsRealtime } from '../hooks/useTripsRealtime';

const STATUS_FILTERS = ['all', 'pending', 'accepted', 'rejected', 'withdrawn'];

function formatDate(dateStr) {
  if (!dateStr) return 'TBD';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function MyRequestsPage() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState('');

  const loadRequests = useCallback(async () => {
    try {
      const data = await getMyJoinRequests();
      setRequests(data);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    getMyJoinRequests()
      .then((data) => {
        if (!cancelled) setRequests(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useTripsRealtime(loadRequests);

  async function handleWithdraw(requestId) {
    setBusyId(requestId);
    setNotice('');
    try {
      const result = await withdrawJoinRequest(requestId);
      setRequests((prev) => prev.map((r) => (r._id === requestId ? result.data : r)));
      setNotice(result.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const visible =
    statusFilter === 'all' ? requests : requests.filter((r) => r.status === statusFilter);

  return (
    <AppShell>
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

      {error && (
        <div className="alert alert--error home-alert" role="alert">
          <span>{error}</span>
          <button type="button" className="nav-btn" onClick={loadRequests}>
            Retry
          </button>
        </div>
      )}

      {loading && <p className="home-state-msg">Loading your requests...</p>}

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

      {!loading && visible.length > 0 && (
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
                      disabled={busyId === request._id}
                      onClick={() => handleWithdraw(request._id)}
                    >
                      {busyId === request._id ? 'Withdrawing...' : 'Withdraw'}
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
