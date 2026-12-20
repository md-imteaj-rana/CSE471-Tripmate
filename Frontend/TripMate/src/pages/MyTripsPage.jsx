import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getMyTrips } from '../api/tripApi';
import AppShell from '../components/AppShell';
import Loading from '../components/Loading';
import { useLiveTrips } from '../hooks/useRemoteData';
import { formatMoney } from '../utils/budget';
import { formatDate } from '../utils/format';
import './myTrips.css';

const CATEGORIES = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'ongoing', label: 'Ongoing' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];
const ROLE_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'joined', label: 'Joined' },
  { key: 'hosting', label: 'Hosting' },
];

const PAYMENT_LABELS = {
  unpaid: 'Unpaid',
  partially_paid: 'Partially paid',
  paid: 'Paid',
  refunded_settled: 'Refunded / settled',
};

function TripImage({ trip }) {
  return trip.coverImageUrl ? (
    <img src={trip.coverImageUrl} alt={trip.destination || trip.title} />
  ) : (
    <div className="trip-card__placeholder">No Photo</div>
  );
}

function MyTripCard({ trip, onOpen }) {
  const hosting = trip.role === 'hosting';
  return (
    <article className="trip-card">
      <TripImage trip={trip} />

      <div className="trip-card__info">
        <strong>{trip.title}</strong>
        <span>Destination : {trip.destination}</span>
        <span>
          Dates : {formatDate(trip.startAt)} – {formatDate(trip.endAt)}
        </span>
        <span>Budget : {formatMoney(trip.perPersonBudget, trip.currency)} per person</span>
      </div>

      <div className="trip-card__info">
        <div className="trip-card__badges">
          <span className={`status-badge my-trips__role my-trips__role--${trip.role}`}>
            {hosting ? 'Hosting' : 'Joined'}
          </span>
          <span className={`status-badge status-badge--${trip.status}`}>{trip.status}</span>
        </div>
        {hosting ? (
          <span>
            Participants : {trip.acceptedCount}/{trip.maxParticipants}
          </span>
        ) : (
          <>
            <span>Host : {trip.hostName}</span>
            {trip.payment && (
              <span>
                Payment :{' '}
                <span className={`my-trips__pay my-trips__pay--${trip.payment.status}`}>
                  {PAYMENT_LABELS[trip.payment.status] || trip.payment.status}
                </span>
              </span>
            )}
          </>
        )}
      </div>

      <div className="trip-card__action">
        <button type="button" className="nav-btn" onClick={() => onOpen(trip.tripId)}>
          View Details
        </button>
        {hosting && (
          <Link to={`/host-requests?trip=${trip.tripId}`} className="nav-btn">
            Manage Join Requests
          </Link>
        )}
      </div>
    </article>
  );
}

export default function MyTripsPage() {
  const navigate = useNavigate();
  const { data, loading, error, refresh } = useLiveTrips(getMyTrips);
  const [category, setCategory] = useState('upcoming');
  const [role, setRole] = useState('all');

  const trips = data?.trips || [];
  const pending = data?.pendingRequests || [];
  const visible = trips.filter(
    (trip) => trip.category === category && (role === 'all' || trip.role === role)
  );
  const countFor = (key) => data?.summary?.[key]?.[role] ?? 0;
  const categoryLabel = CATEGORIES.find((c) => c.key === category).label.toLowerCase();

  return (
    <AppShell>
      <title>My Trips | TripMate</title>
      <h1 className="page-title">My Trips</h1>
      <p className="my-trips__subtitle">Manage your upcoming adventures and previous trips.</p>

      <div className="request-filters" role="tablist" aria-label="Trip category">
        {CATEGORIES.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={category === item.key}
            className={`nav-btn ${category === item.key ? 'btn-primary my-trips__tab--active' : ''}`}
            onClick={() => setCategory(item.key)}
          >
            {item.label} ({countFor(item.key)})
          </button>
        ))}
      </div>

      <div className="request-filters" role="group" aria-label="Filter by role">
        {ROLE_FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`nav-btn ${role === item.key ? 'nav-btn--active' : ''}`}
            aria-pressed={role === item.key}
            onClick={() => setRole(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert alert--error home-alert" role="alert">
          <span>{error}</span>
          <button type="button" className="nav-btn" onClick={refresh}>
            Retry
          </button>
        </div>
      )}

      {loading && <Loading>{data ? 'Updating your trips…' : 'Loading your trips…'}</Loading>}

      {!loading && !error && visible.length === 0 && (
        <div className="empty-state">
          <p>
            {role === 'all'
              ? `You have no ${categoryLabel} trips.`
              : `You have no ${categoryLabel} ${role === 'joined' ? 'joined' : 'hosted'} trips.`}
          </p>
          <button type="button" className="nav-btn" onClick={() => navigate('/')}>
            Browse Trips
          </button>
        </div>
      )}

      {visible.length > 0 && (
        <section className="trip-list" aria-label={`${categoryLabel} trips`}>
          {visible.map((trip) => (
            <MyTripCard
              key={`${trip.role}-${trip.tripId}`}
              trip={trip}
              onOpen={(id) => navigate(`/my-trips/${id}`)}
            />
          ))}
        </section>
      )}

      {/* Pending requests are shown separately and never open private trip details. */}
      {!error && (
        <section className="my-trips__pending" aria-label="Pending join requests">
          <h2 className="my-trips__section-title">Pending Join Requests</h2>
          {!loading && pending.length === 0 && (
            <p className="my-trips__muted">You have no pending join requests.</p>
          )}
          {pending.length > 0 && (
            <div className="trip-list">
              {pending.map((request) => (
                <article key={request.requestId} className="trip-card">
                  <TripImage trip={request} />
                  <div className="trip-card__info">
                    <strong>{request.title}</strong>
                    <span>Destination : {request.destination}</span>
                    <span>
                      Dates : {formatDate(request.startAt)} – {formatDate(request.endAt)}
                    </span>
                    <span>Host : {request.hostName}</span>
                  </div>
                  <div className="trip-card__info">
                    <div className="trip-card__badges">
                      <span className="status-badge status-badge--pending">Pending approval</span>
                    </div>
                    <span>Requested : {formatDate(request.requestedAt)}</span>
                  </div>
                  <div className="trip-card__action">
                    <button
                      type="button"
                      className="nav-btn"
                      onClick={() => navigate(`/trips/${request.tripId}`)}
                    >
                      View Public Trip
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </AppShell>
  );
}
