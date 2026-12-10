import { useEffect, useState } from 'react';
import { getTrips } from './api/tripApi';
import HostTripForm from './components/HostTripForm';
import TripBudgetPanel from './components/TripBudgetPanel';
import { formatMoney } from './utils/budget';

function formatDate(dateStr) {
  if (!dateStr) return 'TBD';
  return new Date(dateStr).toLocaleDateString('en-GB');
}

export default function App() {
  const [trips, setTrips] = useState([]);
  const [loadingTrips, setLoadingTrips] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [openBudgetId, setOpenBudgetId] = useState(null);

  useEffect(() => {
    getTrips()
      .then((data) => setTrips(data))
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoadingTrips(false));
  }, []);

  function handleTripCreated(newTrip) {
    setTrips((prev) => [newTrip, ...prev]);
  }

  // After a budget is saved, update the trip in the list so totals refresh everywhere
  function handleBudgetSaved(tripId, budget) {
    setTrips((prev) => prev.map((t) => (t._id === tripId ? { ...t, budget } : t)));
  }

  return (
    <div className="app-shell">
      {/* Left Grey Sidebar with Blue TN Logo */}
      <aside>
        <button type="button" className="tn-logo" aria-label="TripMate">
          <span>TN</span>
        </button>
      </aside>

      {/* White Rounded Main Panel */}
      <main className="main-panel">
        <header className="top-nav">
          <button type="button" className="nav-btn">Home</button>
          <button type="button" className="nav-btn" aria-label="Notifications">🔔</button>
          <button type="button" className="nav-btn">My Trips</button>
          <button type="button" className="nav-btn">Chats</button>
          <button type="button" className="nav-btn">Profile</button>
          <button type="button" className="nav-btn">Logout</button>
        </header>

        <h1 className="page-title">Let&apos;s plan a trip!</h1>

        <HostTripForm onTripCreated={handleTripCreated} />

        {/* Live list of trips saved in MongoDB */}
        <section aria-labelledby="saved-trips-heading">
          <h2 id="saved-trips-heading" className="section-title">
            Saved Trips in MongoDB ({trips.length})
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
      </main>
    </div>
  );
}
