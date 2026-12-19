import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getTripById } from '../api/tripApi';
import AppShell from '../components/AppShell';
import DestinationLocation from '../components/DestinationLocation';
import DestinationWeather from '../components/DestinationWeather';
import JoinRequestButton from '../components/JoinRequestButton';
import { useAuth } from '../context/authHelpers';
import Loading from '../components/Loading';
import TripQuestions from '../components/TripQuestions';
import { useLiveTrips } from '../hooks/useRemoteData';
import { categoryLabel, formatMoney } from '../utils/budget';
import './tripDetails.css';

const STATUS_LABELS = {
  Open: 'OPEN FOR JOINING',
  Full: 'FULLY BOOKED',
  Closed: 'REGISTRATION CLOSED',
  Cancelled: 'CANCELLED',
};

function unavailableReason(trip) {
  if (trip.status === 'cancelled') return trip.cancellationReason || 'The host cancelled this trip.';
  if (trip.status === 'draft') return 'This trip has not been published yet.';
  if (trip.status === 'ongoing') return 'This trip has already started.';
  if (trip.status === 'completed') return 'This trip has ended.';
  if (!trip.registrationOpen || trip.registrationClosedAt) return 'The host closed registration for this trip.';
  if (trip.availabilityStatus === 'Full') return 'All seats have been taken.';
  return 'The registration deadline has passed.';
}

function formatDate(value) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

function perPerson(budget) {
  return budget?.items?.length || budget?.estimatedPerPerson > 0
    ? formatMoney(budget.estimatedPerPerson, budget.currency)
    : 'Not set';
}

function TripImage({ src, alt, fallback, className }) {
  const [failedSrc, setFailedSrc] = useState(null);

  return src && src !== failedSrc ? (
    <img className={className} src={src} alt={alt} onError={() => setFailedSrc(src)} />
  ) : (
    <div className={className} aria-hidden="true">{fallback}</div>
  );
}

function TripOverview({ trip }) {
  // The host form supplies calendar dates. Count both the departure and return days.
  const start = Date.parse(trip.startAt.slice(0, 10));
  const end = Date.parse(trip.endAt.slice(0, 10));
  const days = (end - start) / 86400000 + 1;

  return (
    <section className="detail-card trip-overview">
      <TripImage
        className="trip-cover"
        src={trip.coverImageUrl}
        alt={trip.destination.name}
        fallback="No photo available"
      />
      <div>
        <h2>{[trip.destination.name, trip.destination.country].filter(Boolean).join(', ')}</h2>
        <dl className="trip-facts">
          <div><dt>Start date</dt><dd>{formatDate(trip.startAt)}</dd></div>
          <div><dt>Return date</dt><dd>{formatDate(trip.endAt)}</dd></div>
          <div><dt>Duration</dt><dd>{days} {days === 1 ? 'day' : 'days'}</dd></div>
          <div><dt>Category</dt><dd className="trip-category">{trip.tripType}</dd></div>
          <div><dt>Register by</dt><dd>{formatDate(trip.registrationDeadline)}</dd></div>
          <div><dt>Budget per person</dt><dd>{perPerson(trip.budget)}</dd></div>
        </dl>
      </div>
    </section>
  );
}

function TripHost({ host }) {
  const reviews = host.ratingSummary?.reviewCount || 0;

  return (
    <section className="detail-card">
      <h2>Trip Host</h2>
      <div className="trip-host">
        <TripImage
          className="trip-avatar"
          src={host.avatarUrl}
          alt={host.displayName}
          fallback={host.displayName.charAt(0).toUpperCase()}
        />
        <div>
          <div className="trip-heading">
            <strong>{host.displayName}</strong>
            {host.isVerified && <span className="status-badge status-badge--draft">Verified</span>}
            {host.travelGuideBadge?.earned && <span className="status-badge">Travel Guide</span>}
          </div>
          <p>{host.university?.name || 'University not listed'}</p>
          <p>
            {reviews
              ? `${host.ratingSummary.average.toFixed(1)} / 5 · ${reviews} ${reviews === 1 ? 'review' : 'reviews'}`
              : 'No reviews yet'}
          </p>
          {host._id && (
            <details>
              <summary>View Profile</summary>
              <p>@{host.username} · {host.publicUserId}</p>
            </details>
          )}
        </div>
      </div>
    </section>
  );
}

function TripPlan({ trip }) {
  const transport = trip.transportPreview;
  const stay = trip.accommodationPreview;

  return (
    <>
      <section className="detail-card">
        <h2>About This Trip</h2>
        <p className="trip-description">{trip.description}</p>
      </section>
      <section className="detail-card">
        <h2>Trip Itinerary</h2>
        {trip.itineraryPreview?.length ? trip.itineraryPreview.map((day, index) => (
          <div className="trip-day" key={index}>
            <strong>{day.dayLabel}</strong>
            <p>{day.activities.join(' · ') || 'Activities to be announced'}</p>
          </div>
        )) : <p>No public itinerary yet.</p>}
      </section>
      <section className="detail-card">
        <h2>Transportation &amp; Accommodation</h2>
        <dl className="trip-facts">
          <div>
            <dt>Transportation</dt>
            <dd>{[transport?.mode, transport?.summary].filter(Boolean).join(' · ') || 'Not announced'}</dd>
          </div>
          <div>
            <dt>Accommodation</dt>
            <dd>{[stay?.type, stay?.summary].filter(Boolean).join(' · ') || 'Not announced'}</dd>
          </div>
        </dl>
        <p className="join-note">The host shares private arrangements with accepted participants only.</p>
      </section>
      <section className="detail-card">
        <h2>Trip Rules &amp; Guidelines</h2>
        {trip.rules.length ? (
          <ol>{trip.rules.map((rule, index) => <li key={index}>{rule}</li>)}</ol>
        ) : <p>No additional rules listed.</p>}
      </section>
    </>
  );
}

function BudgetBreakdown({ budget }) {
  if (!budget?.items?.length) return null;

  return (
    <details className="trip-costs">
      <summary>Cost breakdown</summary>
      <dl className="trip-stats">
        {budget.items.map((item, index) => (
          <div key={index}>
            <dt>{categoryLabel(item.category)} · {item.description}</dt>
            <dd>{formatMoney(item.estimatedAmount, budget.currency)}</dd>
          </div>
        ))}
        <div>
          <dt>Estimated group total</dt>
          <dd>{formatMoney(budget.estimatedTotal, budget.currency)}</dd>
        </div>
      </dl>
    </details>
  );
}

function TripSummary({ trip, onRefresh }) {
  const { user } = useAuth();
  const isHost = user._id === trip.hostId;

  return (
    <section className="detail-card trip-summary" aria-label="Trip summary">
      <h2>Trip Summary</h2>
      <p><strong>{perPerson(trip.budget)}</strong> per person</p>
      <BudgetBreakdown budget={trip.budget} />
      <dl className="trip-stats">
        <div><dt>Maximum participants</dt><dd>{trip.maxParticipants}</dd></div>
        <div><dt>Confirmed participants</dt><dd>{trip.acceptedCount}</dd></div>
        <div><dt>Available seats</dt><dd>{trip.remainingSeats}</dd></div>
      </dl>
      <progress
        aria-label="Confirmed participants"
        value={trip.acceptedCount}
        max={trip.maxParticipants}
      />
      <dl className="trip-stats">
        <div><dt>Registration deadline</dt><dd>{formatDate(trip.registrationDeadline)}</dd></div>
        <div><dt>Trip status</dt><dd className="trip-category">{trip.status}</dd></div>
      </dl>
      {user.role === 'student' || isHost ? (
        <JoinRequestButton key={trip.availabilityStatus} trip={trip} onRefresh={onRefresh} />
      ) : (
        <p className="join-note">Only students can request to join.</p>
      )}
      {trip.availabilityStatus !== 'Open' && (
        <div className="trip-unavailable">
          <p>{unavailableReason(trip)}</p>
          <Link to="/" className="nav-btn">BROWSE OTHER TRIPS</Link>
        </div>
      )}
    </section>
  );
}

function TripDetails({ tripId }) {
  const loadTrip = useCallback(() => getTripById(tripId), [tripId]);
  const { data: trip, loading, error, refresh } = useLiveTrips(loadTrip);

  // A deadline passes without a database write or a Socket.IO event.
  useEffect(() => {
    if (!['Open', 'Full'].includes(trip?.availabilityStatus)) return;
    const delay = Date.parse(trip.registrationEndsAt) - Date.now();
    if (delay > 0) {
      const timer = setTimeout(refresh, Math.min(delay + 100, 2147483647));
      return () => clearTimeout(timer);
    }
  }, [trip, refresh]);

  if (error) {
    return (
      <div className="alert alert--error home-alert" role="alert">
        <title>Trip Unavailable | TripMate</title>
        <span>{error}</span>
        <button type="button" className="nav-btn" onClick={refresh}>Retry</button>
      </div>
    );
  }
  if (!trip) {
    return (
      <>
        <title>Trip Details | TripMate</title>
        <Loading>Loading trip details…</Loading>
      </>
    );
  }

  return (
    <>
      <title>{`${trip.title} | TripMate`}</title>
      {loading && <Loading>Refreshing trip details…</Loading>}
      <div className="trip-heading">
        <h1 className="page-title">{trip.title}</h1>
        <span className={`status-badge status-badge--${trip.availabilityStatus.toLowerCase()}`} role="status">
          {STATUS_LABELS[trip.availabilityStatus]}
        </span>
      </div>
      <div className="trip-details-grid">
        <TripOverview trip={trip} />
        <TripSummary trip={trip} onRefresh={refresh} />
        <div className="trip-sections">
          <DestinationLocation destination={trip.destination} />
          <DestinationWeather trip={trip} />
          <TripHost host={trip.hostSummary} />
          <TripPlan trip={trip} />
          <TripQuestions trip={trip} />
        </div>
      </div>
    </>
  );
}

export default function TripDetailsPage() {
  const { tripId } = useParams();

  return (
    <AppShell>
      <article className="trip-details">
        <Link className="trip-back" to="/">← Back to Trips</Link>
        <TripDetails key={tripId} tripId={tripId} />
      </article>
    </AppShell>
  );
}
