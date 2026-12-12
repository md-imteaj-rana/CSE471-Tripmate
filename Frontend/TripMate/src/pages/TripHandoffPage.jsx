import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getTripById } from '../api/tripApi';
import AppShell from '../components/AppShell';
import JoinRequestButton from '../components/JoinRequestButton';
import { formatMoney } from '../utils/budget';

export default function TripHandoffPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getTripById(tripId)
      .then((data) => setTrip(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [tripId]);

  return (
    <AppShell>
      <div className="handoff-header">
        <button type="button" className="nav-btn" onClick={() => navigate('/')}>
          ← Back to Trips
        </button>
      </div>

      {loading && <p>Loading trip summary...</p>}
      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}

      {!loading && !error && trip && (
        <section className="profile-card">
          <h1 className="page-title">{trip.title}</h1>
          <p>
            <strong>Trip ID Handoff:</strong> <code>{trip._id}</code>
          </p>
          <p>
            <strong>Destination:</strong> {trip.destination?.name} ({trip.destination?.country})
          </p>
          <p>
            <strong>Availability:</strong> {trip.availabilityStatus} ({trip.remainingSeats} /{' '}
            {trip.maxParticipants} seats remaining)
          </p>
          <p>
            <strong>Estimated Budget:</strong>{' '}
            {trip.budget?.estimatedPerPerson > 0
              ? `${formatMoney(trip.budget.estimatedPerPerson, trip.budget.currency)} / person`
              : 'Not set'}
          </p>
          <JoinRequestButton trip={trip} />
          <div className="alert">
            Full Trip Details &amp; Availability (F2) is scheduled for Module 2.
          </div>
        </section>
      )}
    </AppShell>
  );
}
