import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getTrips } from '../api/tripApi';
import AppShell from '../components/AppShell';
import HostTripForm from '../components/HostTripForm';
import ManageTripPanel from '../components/ManageTripPanel';
import TripBudgetPanel from '../components/TripBudgetPanel';
import TripItineraryPanel from '../components/TripItineraryPanel';
import Loading from '../components/Loading';
import { useTripsRealtime } from '../hooks/useTripsRealtime';
import { formatMoney } from '../utils/budget';

function formatDate(dateStr) {
  if (!dateStr) return 'TBD';
  return new Date(dateStr).toLocaleDateString('en-GB');
}

export default function HostTripPage() {
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [openBudgetId, setOpenBudgetId] = useState(null);
  const [openManageId, setOpenManageId] = useState(null);
  const [openItineraryId, setOpenItineraryId] = useState(null);

  const refresh = useCallback(() => {
    setError('');
    setLoading(true);
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getTrips({ mine: 'true' })
      .then((data) => {
        if (!cancelled) setTrips(data);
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
  }, [revision]);

  useTripsRealtime(refresh);

  function handleTripCreated(newTrip) {
    setTrips((prev) => [newTrip, ...prev.filter((t) => t._id !== newTrip._id)]);
    refresh();
  }

  function handleTripUpdated(updatedTrip) {
    setTrips((prev) => prev.map((t) => (t._id === updatedTrip._id ? updatedTrip : t)));
  }

  function handleBudgetSaved(tripId, budget) {
    setTrips((prev) => prev.map((t) => (t._id === tripId ? { ...t, budget } : t)));
  }

  return (
    <AppShell>
      <title>Host a Trip | TripMate</title>
      <h1 className="page-title">Let&apos;s plan a trip!</h1>

      <HostTripForm onTripCreated={handleTripCreated} />

      <section aria-labelledby="saved-trips-heading">
        <h2 id="saved-trips-heading" className="section-title">
          My Hosted Trips ({trips.length})
        </h2>

        {loading && <Loading>Loading hosted trips…</Loading>}
        {error && (
          <div className="alert alert--error home-alert" role="alert">
            {error}
            <button type="button" className="nav-btn" onClick={refresh}>Retry</button>
          </div>
        )}

        {!loading && !error && trips.length === 0 && (
          <p>No trips created yet. Fill the form above to save a draft or post a trip.</p>
        )}

        <div className="trip-list">
          {trips.map((trip) => (
            <article key={trip._id} className="trip-card">
              {trip.coverImageUrl ? (
                <img src={trip.coverImageUrl} alt={trip.destination?.name || trip.title} />
              ) : (
                <div className="trip-card__placeholder">No Photo</div>
              )}

              <div className="trip-card__info">
                <strong>{trip.title}</strong>
                <span>Destination : {trip.destination?.name}</span>
                <span>Start Date : {formatDate(trip.startAt)}</span>
                <span>Return Date : {formatDate(trip.endAt)}</span>
                {trip.status === 'cancelled' && trip.cancellationReason && (
                  <span className="trip-card__cancel-note">
                    Cancelled: {trip.cancellationReason}
                  </span>
                )}
              </div>

              <div className="trip-card__info">
                <span>Type : {trip.tripType}</span>
                <span>Max members: {trip.maxParticipants}</span>
                <span>Deadline : {formatDate(trip.registrationDeadline)}</span>
                <span>
                  Budget :{' '}
                  {trip.budget?.estimatedPerPerson > 0
                    ? `${formatMoney(trip.budget.estimatedPerPerson, trip.budget.currency)} / person`
                    : 'Not set'}
                </span>
              </div>

              <div className="trip-card__status-col">
                <span className={`status-badge status-badge--${trip.status}`}>
                  {trip.status}
                </span>
                {trip.status === 'upcoming' && (
                  <span
                    className={`status-badge ${
                      trip.registrationOpen ? 'status-badge--plain' : 'status-badge--closed'
                    }`}
                  >
                    {trip.registrationOpen ? 'Reg: Open' : 'Reg: Closed'}
                  </span>
                )}
              </div>

              <div className="trip-card__host-actions">
                <button
                  type="button"
                  className={`nav-btn ${openManageId === trip._id ? 'nav-btn--active' : ''}`}
                  aria-expanded={openManageId === trip._id}
                  onClick={() =>
                    setOpenManageId(openManageId === trip._id ? null : trip._id)
                  }
                >
                  {openManageId === trip._id ? 'Hide Manage' : 'Manage Trip'}
                </button>

                <button
                  type="button"
                  className={`nav-btn ${openItineraryId === trip._id ? 'nav-btn--active' : ''}`}
                  aria-expanded={openItineraryId === trip._id}
                  onClick={() =>
                    setOpenItineraryId(openItineraryId === trip._id ? null : trip._id)
                  }
                >
                  {openItineraryId === trip._id ? 'Hide Itinerary' : 'Itinerary'}
                </button>

                <button
                  type="button"
                  className="nav-btn"
                  aria-expanded={openBudgetId === trip._id}
                  onClick={() => setOpenBudgetId(openBudgetId === trip._id ? null : trip._id)}
                >
                  {openBudgetId === trip._id ? 'Hide Budget' : 'Budget & Expenses'}
                </button>

                {trip.status !== 'draft' && (
                  <Link to={`/host-requests?trip=${trip._id}`} className="nav-btn">
                    Join Requests
                  </Link>
                )}

                <Link to={`/trips/${trip._id}`} className="nav-btn">
                  View Trip
                </Link>
              </div>

              {openManageId === trip._id && (
                <ManageTripPanel
                  key={`${trip._id}-${trip.updatedAt}`}
                  trip={trip}
                  onTripUpdated={handleTripUpdated}
                />
              )}

              {openItineraryId === trip._id && <TripItineraryPanel trip={trip} />}

              {openBudgetId === trip._id && (
                <TripBudgetPanel trip={trip} onBudgetSaved={handleBudgetSaved} />
              )}
            </article>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
