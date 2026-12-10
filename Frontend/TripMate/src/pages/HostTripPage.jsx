import { useCallback, useEffect, useState } from 'react';
import { getTrips } from '../api/tripApi';
import AppShell from '../components/AppShell';
import HostTripForm from '../components/HostTripForm';
import TripBudgetPanel from '../components/TripBudgetPanel';
import { useTripsRealtime } from '../hooks/useTripsRealtime';
import { formatMoney } from '../utils/budget';

function formatDate(dateStr) {
  if (!dateStr) return 'TBD';
  return new Date(dateStr).toLocaleDateString('en-GB');
}

export default function HostTripPage() {
  const [trips, setTrips] = useState([]);
  const [loadingTrips, setLoadingTrips] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [openBudgetId, setOpenBudgetId] = useState(null);

  const loadMyTrips = useCallback(async () => {
    setLoadError('');
    try {
      const data = await getTrips({ mine: 'true' });
      setTrips(data);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoadingTrips(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getTrips({ mine: 'true' })
      .then((data) => {
        if (!cancelled) {
          setTrips(data);
          setLoadError('');
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingTrips(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useTripsRealtime(loadMyTrips);

  function handleTripCreated(newTrip) {
    setTrips((prev) => [newTrip, ...prev.filter((t) => t._id !== newTrip._id)]);
  }

  function handleBudgetSaved(tripId, budget) {
    setTrips((prev) => prev.map((t) => (t._id === tripId ? { ...t, budget } : t)));
  }

  return (
    <AppShell>
      <h1 className="page-title">Let&apos;s plan a trip!</h1>

      <HostTripForm onTripCreated={handleTripCreated} />

      <section aria-labelledby="saved-trips-heading">
        <h2 id="saved-trips-heading" className="section-title">
          My Hosted Trips in MongoDB ({trips.length})
        </h2>

        {loadingTrips && <p>Loading trips...</p>}
        {loadError && <div className="alert alert--error">{loadError}</div>}

        {!loadingTrips && !loadError && trips.length === 0 && (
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
