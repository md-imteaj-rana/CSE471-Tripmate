import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getTripById } from '../api/tripApi';
import AppShell from '../components/AppShell';
import { useTripsRealtime } from '../hooks/useTripsRealtime';
import { categoryLabel, formatMoney } from '../utils/budget';

const STATUS_LABELS = {
  Open: 'Open for joining',
  Full: 'Fully booked',
  Closed: 'Registration closed',
  Cancelled: 'Cancelled',
};

const BUTTON_LABELS = {
  Full: 'TRIP FULL',
  Closed: 'REGISTRATION CLOSED',
  Cancelled: 'TRIP CANCELLED',
};

const TRIP_TYPES = {
  leisure: 'Leisure',
  beach: 'Beach',
  hill: 'Hill & Nature',
  adventure: 'Adventure',
  cultural: 'Cultural',
  study: 'Study Tour',
  other: 'Other',
};

function formatDate(value) {
  if (!value) return 'TBD';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getDurationDays(startAt, endAt) {
  const start = new Date(startAt);
  const end = new Date(endAt);
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return Math.round((end - start) / 86400000) + 1;
}

function getStatusLabel(trip) {
  if (trip.status === 'draft') return 'Draft';
  if (trip.status === 'ongoing') return 'Ongoing';
  if (trip.status === 'completed') return 'Completed';
  return STATUS_LABELS[trip.availabilityStatus] || trip.availabilityStatus;
}

export default function TripDetailsPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [joinNotice, setJoinNotice] = useState('');

  const refreshTrip = useCallback(async () => {
    try {
      const data = await getTripById(tripId);
      setTrip(data);
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to load trip.');
    }
  }, [tripId]);

  useEffect(() => {
    let cancelled = false;

    getTripById(tripId)
      .then((data) => {
        if (!cancelled) {
          setTrip(data);
          setError('');
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Failed to load trip.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tripId]);

  useTripsRealtime(refreshTrip);

  if (loading) {
    return (
      <AppShell>
        <p className="home-state-msg">Loading trip details...</p>
      </AppShell>
    );
  }

  if (error || !trip) {
    return (
      <AppShell>
        <Link to="/" className="back-link">
          ← Back to Trips
        </Link>
        <div className="alert alert--error home-alert" role="alert">
          <span>{error || 'Trip not found.'}</span>
          <button type="button" className="nav-btn" onClick={() => navigate('/')}>
            Browse Other Trips
          </button>
        </div>
      </AppShell>
    );
  }

  const host = trip.hostSummary || {};
  const currency = trip.budget?.currency || 'BDT';
  const perPerson = trip.budget?.estimatedPerPerson || 0;
  const breakdownRows = (trip.budgetBreakdown || []).filter((row) => row.total > 0);
  const durationDays = getDurationDays(trip.startAt, trip.endAt);
  const occupancy =
    trip.maxParticipants > 0
      ? Math.min(100, Math.round((trip.acceptedCount / trip.maxParticipants) * 100))
      : 0;
  const isOpen = trip.availabilityStatus === 'Open';
  const hasTransport = trip.transportPreview?.mode || trip.transportPreview?.summary;
  const hasStay = trip.accommodationPreview?.type || trip.accommodationPreview?.summary;
  const reviewCount = host.ratingSummary?.reviewCount || 0;

  return (
    <AppShell>
      <Link to="/" className="back-link">
        ← Back to Trips
      </Link>

      <div className="details-title-row">
        <h1 className="page-title">{trip.title}</h1>
        <span className={`status-badge status-badge--${trip.availabilityStatus.toLowerCase()}`}>
          {getStatusLabel(trip)}
        </span>
      </div>

      <div className="details-layout">
        <div className="details-main">
          <section className="details-card details-hero">
            {trip.coverImageUrl ? (
              <img src={trip.coverImageUrl} alt={trip.destination?.name || trip.title} />
            ) : (
              <div className="trip-card__placeholder details-hero__placeholder">No Photo</div>
            )}

            <dl className="details-facts">
              <div>
                <dt>Destination</dt>
                <dd>
                  {trip.destination?.name}
                  {trip.destination?.country ? `, ${trip.destination.country}` : ''}
                </dd>
              </div>
              <div>
                <dt>Start Date</dt>
                <dd>{formatDate(trip.startAt)}</dd>
              </div>
              <div>
                <dt>Return Date</dt>
                <dd>{formatDate(trip.endAt)}</dd>
              </div>
              <div>
                <dt>Registration Deadline</dt>
                <dd>{formatDate(trip.registrationDeadline)}</dd>
              </div>
              <div>
                <dt>Duration</dt>
                <dd>
                  {durationDays} {durationDays === 1 ? 'day' : 'days'}
                </dd>
              </div>
              <div>
                <dt>Estimated Budget</dt>
                <dd>{perPerson > 0 ? `${formatMoney(perPerson, currency)} / person` : 'Not set'}</dd>
              </div>
              <div>
                <dt>Trip Category</dt>
                <dd>{TRIP_TYPES[trip.tripType] || trip.tripType}</dd>
              </div>
            </dl>
          </section>

          <section className="details-card">
            <h2 className="details-card__title">Trip Host</h2>
            <div className="host-row">
              {host.avatarUrl ? (
                <img src={host.avatarUrl} alt={host.displayName} className="host-avatar" />
              ) : (
                <div className="host-avatar host-avatar--initial" aria-hidden="true">
                  {(host.displayName || 'H').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="host-info">
                <strong>{host.displayName || 'TripMate Host'}</strong>
                <span>{host.university?.name || 'University not set'}</span>
                <span>
                  {reviewCount > 0
                    ? `★ ${Number(host.ratingSummary.average).toFixed(1)} / 5 (${reviewCount} ${
                        reviewCount === 1 ? 'review' : 'reviews'
                      })`
                    : 'No reviews yet'}
                </span>
                <div className="trip-card__badges">
                  {host.isVerified && <span className="status-badge status-badge--plain">Verified Student</span>}
                  {host.travelGuideBadge?.earned && <span className="status-badge">Travel Guide</span>}
                </div>
              </div>
            </div>
          </section>

          <section className="details-card">
            <h2 className="details-card__title">About This Trip</h2>
            <p className="details-text">{trip.description}</p>
          </section>

          {(hasTransport || hasStay) && (
            <section className="details-card">
              <h2 className="details-card__title">Transportation &amp; Accommodation</h2>
              <div className="two-col-grid">
                <div>
                  <h3 className="details-subtitle">Transportation</h3>
                  <p className="details-text">
                    {hasTransport
                      ? [trip.transportPreview.mode, trip.transportPreview.summary].filter(Boolean).join(' – ')
                      : 'Not shared yet.'}
                  </p>
                </div>
                <div>
                  <h3 className="details-subtitle">Accommodation</h3>
                  <p className="details-text">
                    {hasStay
                      ? [trip.accommodationPreview.type, trip.accommodationPreview.summary]
                          .filter(Boolean)
                          .join(' – ')
                      : 'Not shared yet.'}
                  </p>
                </div>
              </div>
              <p className="details-note">
                Detailed arrangements are shared with accepted participants only.
              </p>
            </section>
          )}

          {trip.rules?.length > 0 && (
            <section className="details-card">
              <h2 className="details-card__title">Trip Rules &amp; Guidelines</h2>
              <ol className="details-rules">
                {trip.rules.map((rule, index) => (
                  <li key={`${index}-${rule}`}>{rule}</li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <aside className="details-side">
          <section className="details-card summary-card">
            <h2 className="details-card__title">Trip Summary</h2>

            <div className="summary-price">
              <strong>{perPerson > 0 ? formatMoney(perPerson, currency) : 'Not set'}</strong>
              {perPerson > 0 && <span>estimated per person</span>}
            </div>

            {breakdownRows.length > 0 && (
              <>
                <button
                  type="button"
                  className="link-btn"
                  aria-expanded={showBreakdown}
                  onClick={() => setShowBreakdown((prev) => !prev)}
                >
                  {showBreakdown ? '− Hide cost breakdown' : '+ Show cost breakdown'}
                </button>

                {showBreakdown && (
                  <ul className="breakdown-list">
                    {breakdownRows.map((row) => (
                      <li key={row.category}>
                        <span>{categoryLabel(row.category)}</span>
                        <span>{formatMoney(row.perPerson, currency)}</span>
                      </li>
                    ))}
                    <li className="breakdown-list__total">
                      <span>Total trip cost</span>
                      <span>{formatMoney(trip.budget.estimatedTotal, currency)}</span>
                    </li>
                  </ul>
                )}
              </>
            )}

            <dl className="summary-stats">
              <div>
                <dt>Maximum participants</dt>
                <dd>{trip.maxParticipants}</dd>
              </div>
              <div>
                <dt>Confirmed participants</dt>
                <dd>{trip.acceptedCount}</dd>
              </div>
              <div>
                <dt>Available seats</dt>
                <dd>{trip.remainingSeats}</dd>
              </div>
              <div>
                <dt>Registration deadline</dt>
                <dd>{formatDate(trip.registrationDeadline)}</dd>
              </div>
              <div>
                <dt>Trip status</dt>
                <dd>{getStatusLabel(trip)}</dd>
              </div>
            </dl>

            <div
              className="occupancy-bar"
              role="progressbar"
              aria-label="Seats taken"
              aria-valuemin={0}
              aria-valuemax={trip.maxParticipants}
              aria-valuenow={trip.acceptedCount}
            >
              <div className="occupancy-bar__fill" style={{ width: `${occupancy}%` }} />
            </div>
            <p className="details-note">
              {trip.acceptedCount} of {trip.maxParticipants} seats taken
            </p>

            {trip.viewerIsHost ? (
              <p className="details-note">You are the host of this trip.</p>
            ) : isOpen ? (
              <>
                <button
                  type="button"
                  className="btn-primary details-action"
                  onClick={() => setJoinNotice('Join requests are not open on TripMate yet. Please check back soon.')}
                >
                  REQUEST TO JOIN
                </button>
                <p className="details-note">
                  {joinNotice ||
                    'Your request will be sent to the host. Private trip details are shared only after the host accepts it.'}
                </p>
              </>
            ) : (
              <>
                <button type="button" className="btn-primary details-action" disabled>
                  {BUTTON_LABELS[trip.availabilityStatus] || 'NOT AVAILABLE'}
                </button>
                {trip.availabilityReason && <p className="details-note">{trip.availabilityReason}</p>}
                {trip.cancellationReason && (
                  <p className="details-note">Reason: {trip.cancellationReason}</p>
                )}
                <button type="button" className="nav-btn details-action" onClick={() => navigate('/')}>
                  BROWSE OTHER TRIPS
                </button>
              </>
            )}
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
