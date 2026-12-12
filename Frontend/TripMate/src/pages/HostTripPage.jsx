import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getTrips } from '../api/tripApi';
import AppShell from '../components/AppShell';
import HostTripForm from '../components/HostTripForm';
import ManageTripPanel from '../components/ManageTripPanel';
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
  const [openManageId, setOpenManageId] = useState(null);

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

  function handleTripUpdated(updatedTrip) {
    setTrips((prev) => prev.map((t) => (t._id === updatedTrip._id ? updatedTrip : t)));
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
                  className="nav-btn"
                  aria-expanded={openBudgetId === trip._id}
                  onClick={() => setOpenBudgetId(openBudgetId === trip._id ? null : trip._id)}
                >
                  {openBudgetId === trip._id ? 'Hide Budget' : 'Budget & Expenses'}
                </button>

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
