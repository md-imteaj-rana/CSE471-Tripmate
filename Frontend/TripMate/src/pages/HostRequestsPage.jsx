import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { decideJoinRequest, getHostJoinRequests } from '../api/tripApi';
import AppShell from '../components/AppShell';
import Loading from '../components/Loading';
import { useLiveTrips } from '../hooks/useRemoteData';

const STATUS_FILTERS = ['pending', 'accepted', 'rejected', 'all'];

function formatDate(dateStr) {
  if (!dateStr) return 'TBD';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function HostRequestsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tripFilter = searchParams.get('trip') || '';
  const [statusFilter, setStatusFilter] = useState('pending');
  const [busyId, setBusyId] = useState(null);
  const [confirmRejectId, setConfirmRejectId] = useState(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const loadRequests = useCallback(
    () => getHostJoinRequests(statusFilter, tripFilter),
    [statusFilter, tripFilter]
  );
  const { data: trips = [], loading, error, refresh } = useLiveTrips(loadRequests);

  async function handleDecision(requestId, decision) {
    setBusyId(requestId);
    setNotice('');
    setActionError('');
    try {
      const result = await decideJoinRequest(requestId, decision);
      setNotice(result.message);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
      setConfirmRejectId(null);
      refresh();
    }
  }

  const totalRequests = trips.reduce((sum, trip) => sum + trip.requests.length, 0);

  return (
    <AppShell>
      <title>Join Requests to My Trips | TripMate</title>
      <h1 className="page-title">Join Requests to My Trips</h1>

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
        {tripFilter && (
          <button type="button" className="nav-btn" onClick={() => setSearchParams({})}>
            Show all my trips
          </button>
        )}
      </div>

      {notice && (
        <div className="alert alert--success" role="status">
          {notice}
        </div>
      )}

      {actionError && (
        <div className="alert alert--error" role="alert">
          {actionError}
        </div>
      )}

      {error && (
        <div className="alert alert--error home-alert" role="alert">
          <span>{error}</span>
          <button type="button" className="nav-btn" onClick={refresh}>
            Retry
          </button>
        </div>
      )}

      {loading && <Loading>{trips.length ? 'Updating requests…' : 'Loading requests…'}</Loading>}

      {!loading && !error && totalRequests === 0 && (
        <div className="empty-state">
          <p>
            {statusFilter === 'pending'
              ? 'No pending join requests right now.'
              : `No ${statusFilter === 'all' ? '' : `${statusFilter} `}requests to show.`}
          </p>
          <Link to="/host-trip" className="nav-btn auth-link-btn">
            Go to My Hosted Trips
          </Link>
        </div>
      )}

      {trips.length > 0 && (
        <div className="request-groups">
          {trips.map((trip) => (
            <section key={trip._id} className="request-group" aria-labelledby={`trip-${trip._id}`}>
              <header className="request-group__header">
                <div>
                  <h2 id={`trip-${trip._id}`} className="request-group__title">
                    <Link to={`/trips/${trip._id}`}>{trip.title}</Link>
                  </h2>
                  <span className="request-group__meta">
                    {trip.destination?.name} · {formatDate(trip.startAt)} – {formatDate(trip.endAt)}
                  </span>
                </div>
                <div className="request-group__seats">
                  <strong>
                    {trip.acceptedCount} / {trip.maxParticipants}
                  </strong>
                  <span>seats taken</span>
                  {!trip.canAccept && (
                    <span className="status-badge status-badge--closed">Not accepting</span>
                  )}
                </div>
              </header>

              {trip.requests.length === 0 && (
                <p className="join-note">No {statusFilter === 'all' ? '' : statusFilter} requests for this trip.</p>
              )}

              <ul className="applicant-list">
                {trip.requests.map((request) => {
                  const applicant = request.applicant;
                  const busy = busyId === request._id;
                  const full = trip.remainingSeats <= 0;

                  return (
                    <li key={request._id} className="applicant-row">
                      {applicant.avatarUrl ? (
                        <img src={applicant.avatarUrl} alt="" className="applicant-avatar" />
                      ) : (
                        <span className="applicant-avatar applicant-avatar--initial" aria-hidden="true">
                          {(applicant.displayName || 'S').charAt(0).toUpperCase()}
                        </span>
                      )}

                      <div className="applicant-info">
                        <strong>
                          {applicant.displayName}
                          {applicant.username && <span className="applicant-username"> @{applicant.username}</span>}
                        </strong>
                        <span>
                          {[applicant.university?.shortName || applicant.university?.name, applicant.department]
                            .filter(Boolean)
                            .join(' · ') || 'University not set'}
                          {applicant.isVerified && ' · Verified student'}
                        </span>
                        <span className="join-note">
                          Requested {formatDate(request.requestedAt)}
                          {request.decidedAt && ` · Decided ${formatDate(request.decidedAt)}`}
                        </span>
                      </div>

                      {request.status === 'pending' ? (
                        <div className="applicant-actions">
                          {confirmRejectId === request._id ? (
                            <>
                              <button
                                type="button"
                                className="nav-btn manage-btn--danger"
                                disabled={busy}
                                onClick={() => handleDecision(request._id, 'reject')}
                              >
                                {busy ? 'Rejecting…' : 'Confirm Reject'}
                              </button>
                              <button
                                type="button"
                                className="nav-btn"
                                disabled={busy}
                                onClick={() => setConfirmRejectId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn-primary btn-primary--small"
                                disabled={busy || full || !trip.canAccept}
                                title={
                                  full
                                    ? 'This trip is full'
                                    : !trip.canAccept
                                      ? 'This trip is not accepting participants'
                                      : undefined
                                }
                                onClick={() => handleDecision(request._id, 'accept')}
                              >
                                {busy ? 'Accepting…' : 'Accept'}
                              </button>
                              <button
                                type="button"
                                className="nav-btn"
                                disabled={busy}
                                onClick={() => setConfirmRejectId(request._id)}
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      ) : (
                        <span className={`status-badge status-badge--${request.status}`}>
                          {request.status}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </AppShell>
  );
}
