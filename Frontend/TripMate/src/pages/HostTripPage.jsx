import { useCallback, useEffect, useState } from 'react';
import { getTrips } from '../api/tripApi';
import AppShell from '../components/AppShell';
import HostTripForm from '../components/HostTripForm';
import TripBudgetPanel from '../components/TripBudgetPanel';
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

              <span
                className={`status-badge ${
                  trip.status === 'draft' ? 'status-badge--draft' : ''
                }`}
              >
                {trip.status}
              </span>

              <div style={{ gridColumn: '1 / -1' }}>
                <button
                  type="button"
                  className="nav-btn"
                  aria-expanded={openBudgetId === trip._id}
                  onClick={() => setOpenBudgetId(openBudgetId === trip._id ? null : trip._id)}
                >
                  {openBudgetId === trip._id ? 'Hide Budget' : 'Budget & Expenses'}
                </button>
              </div>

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
