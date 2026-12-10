import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getTrips } from '../api/tripApi';
import AppShell from '../components/AppShell';
import { useAuth } from '../context/authHelpers';
import { useTripsRealtime } from '../hooks/useTripsRealtime';
import { formatMoney } from '../utils/budget';

const INITIAL_FILTERS = {
  search: '',
  destination: '',
  startDate: '',
  endDate: '',
  maxBudget: '',
  seatsOnly: false,
  status: 'upcoming',
};

function formatCardDate(dateStr) {
  if (!dateStr) return 'TBD';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return 'TBD';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}. ${month}. ${year}`;
}

export default function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [openFilter, setOpenFilter] = useState('');
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isAdmin = user?.role === 'admin';
  const firstName = (user?.profile?.displayName || user?.username || 'Traveler').split(' ')[0];

  const fetchTrips = useCallback(async () => {
    setError('');
    try {
      const query = {
        search: filters.search,
        destination: filters.destination,
        startDate: filters.startDate,
        endDate: filters.endDate,
        maxBudget: filters.maxBudget,
        seatsOnly: filters.seatsOnly ? 'true' : undefined,
        status: isAdmin ? filters.status : 'upcoming',
      };
      const data = await getTrips(query);
      setTrips(data);
    } catch (err) {
      setError(err.message || 'Failed to load published trips.');
    } finally {
      setLoading(false);
    }
  }, [filters, isAdmin]);

  useEffect(() => {
    let cancelled = false;
    const query = {
      search: filters.search,
      destination: filters.destination,
      startDate: filters.startDate,
      endDate: filters.endDate,
      maxBudget: filters.maxBudget,
      seatsOnly: filters.seatsOnly ? 'true' : undefined,
      status: isAdmin ? filters.status : 'upcoming',
    };

    getTrips(query)
      .then((data) => {
        if (!cancelled) {
          setTrips(data);
          setError('');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || 'Failed to load published trips.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filters, isAdmin]);

  // Debounce search input so server-side filtering feels immediate without spamming requests
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => (prev.search === searchInput ? prev : { ...prev, search: searchInput }));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const realtimeStatus = useTripsRealtime(fetchTrips);

  function toggleFilterSection(name) {
    setOpenFilter((prev) => (prev === name ? '' : name));
  }

  function updateFilter(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function resetAllFilters() {
    setSearchInput('');
    setFilters(INITIAL_FILTERS);
    setOpenFilter('');
  }

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.destination ||
      filters.startDate ||
      filters.endDate ||
      filters.maxBudget ||
      filters.seatsOnly ||
      (isAdmin && filters.status !== 'upcoming')
  );

  // Left grey FILTER strip matching the Figma Homepage screenshot
  const sidebarFilters = (
    <div className="filter-strip" aria-label="Trip Filters">
      <div className="filter-strip__heading">FILTER</div>

      <div className="filter-item">
        <button
          type="button"
          className={`filter-pill ${filters.destination ? 'filter-pill--active' : ''}`}
          aria-expanded={openFilter === 'destination'}
          onClick={() => toggleFilterSection('destination')}
        >
          <span>{openFilter === 'destination' ? '−' : '+'}</span>
          <span>Destination</span>
        </button>
        {(openFilter === 'destination' || filters.destination) && (
          <input
            type="text"
            className="filter-input"
            aria-label="Filter by destination"
            placeholder="e.g. Cox's Bazar"
            value={filters.destination}
            onChange={(e) => updateFilter('destination', e.target.value)}
          />
        )}
      </div>

      <div className="filter-item">
        <button
          type="button"
          className={`filter-pill ${filters.startDate ? 'filter-pill--active' : ''}`}
          aria-expanded={openFilter === 'startDate'}
          onClick={() => toggleFilterSection('startDate')}
        >
          <span>{openFilter === 'startDate' ? '−' : '+'}</span>
          <span>Start Date</span>
        </button>
        {(openFilter === 'startDate' || filters.startDate) && (
          <input
            type="date"
            className="filter-input"
            aria-label="Filter by start date"
            value={filters.startDate}
            onChange={(e) => updateFilter('startDate', e.target.value)}
          />
        )}
      </div>

      <div className="filter-item">
        <button
          type="button"
          className={`filter-pill ${filters.endDate ? 'filter-pill--active' : ''}`}
          aria-expanded={openFilter === 'endDate'}
          onClick={() => toggleFilterSection('endDate')}
        >
          <span>{openFilter === 'endDate' ? '−' : '+'}</span>
          <span>Return Date</span>
        </button>
        {(openFilter === 'endDate' || filters.endDate) && (
          <input
            type="date"
            className="filter-input"
            aria-label="Filter by return date"
            min={filters.startDate || undefined}
            value={filters.endDate}
            onChange={(e) => updateFilter('endDate', e.target.value)}
          />
        )}
      </div>

      <div className="filter-item">
        <button
          type="button"
          className={`filter-pill ${filters.maxBudget ? 'filter-pill--active' : ''}`}
          aria-expanded={openFilter === 'budget'}
          onClick={() => toggleFilterSection('budget')}
        >
          <span>{openFilter === 'budget' ? '−' : '+'}</span>
          <span>Budget</span>
        </button>
        {(openFilter === 'budget' || filters.maxBudget) && (
          <input
            type="number"
            min="0"
            className="filter-input"
            aria-label="Filter by maximum per-person budget"
            placeholder="Max BDT"
            value={filters.maxBudget}
            onChange={(e) => updateFilter('maxBudget', e.target.value)}
          />
        )}
      </div>

      <div className="filter-item">
        <button
          type="button"
          className={`filter-pill ${filters.seatsOnly ? 'filter-pill--checked' : ''}`}
          aria-pressed={filters.seatsOnly}
          onClick={() => updateFilter('seatsOnly', !filters.seatsOnly)}
        >
          <span>{filters.seatsOnly ? '✓' : '○'}</span>
          <span>Seat Remaining</span>
        </button>
      </div>

      {isAdmin && (
        <div className="filter-item">
          <label htmlFor="admin-status-filter" className="filter-admin-label">
            Admin Scope
          </label>
          <select
            id="admin-status-filter"
            className="filter-input"
            value={filters.status}
            onChange={(e) => updateFilter('status', e.target.value)}
          >
            <option value="upcoming">Upcoming Only</option>
            <option value="all">All Statuses</option>
            <option value="draft">Drafts</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      )}

      {hasActiveFilters && (
        <button type="button" className="filter-reset-btn" onClick={resetAllFilters}>
          Clear Filters
        </button>
      )}
    </div>
  );

  // Header search bar matching Figma Homepage
  const searchHeader = (
    <form
      className="search-bar"
      onSubmit={(e) => {
        e.preventDefault();
        setFilters((prev) => ({ ...prev, search: searchInput }));
      }}
    >
      <span className="search-bar__icon" aria-hidden="true">
        🔍
      </span>
      <input
        type="search"
        className="search-bar__input"
        aria-label="Search trips by destination or title"
        placeholder="Search"
        value={searchInput}
        onChange={(e) => setSearchInput(e.target.value)}
      />
    </form>
  );

  return (
    <AppShell sidebarContent={sidebarFilters} headerLeft={searchHeader} showCreatePlus>
      <div className="home-greeting-row">
        <h1 className="page-title">Hello, {firstName}! Where to?</h1>
        <span
          className={`realtime-pill ${
            realtimeStatus === 'connected' ? 'realtime-pill--live' : ''
          }`}
          title="MongoDB + Socket.io realtime feed"
        >
          {realtimeStatus === 'connected' ? '● Live updates' : '○ Connecting...'}
        </span>
      </div>

      {error && (
        <div className="alert alert--error home-alert" role="alert">
          <span>{error}</span>
          <button type="button" className="nav-btn" onClick={fetchTrips}>
            Retry
          </button>
        </div>
      )}

      {loading && <p className="home-state-msg">Loading published trips...</p>}

      {!loading && !error && trips.length === 0 && (
        <div className="empty-state">
          <p>
            {hasActiveFilters
              ? 'No upcoming trips match your current search or filters.'
              : 'No upcoming published trips available right now.'}
          </p>
          {hasActiveFilters && (
            <button type="button" className="nav-btn" onClick={resetAllFilters}>
              Reset Filters
            </button>
          )}
        </div>
      )}

      {!loading && trips.length > 0 && (
        <section className="trip-list" aria-label="Published Trips">
          {trips.map((trip) => {
            const perPerson = trip.budget?.estimatedPerPerson || 0;
            const currency = trip.budget?.currency || 'BDT';
            const hostName = trip.hostSummary?.displayName || 'TripMate Host';
            const hostUni = trip.hostSummary?.university?.shortName;

            return (
              <article key={trip._id} className="trip-card">
                {trip.coverImageUrl ? (
                  <img
                    src={trip.coverImageUrl}
                    alt={trip.destination?.name || trip.title}
                  />
                ) : (
                  <div className="trip-card__placeholder">No Photo</div>
                )}

                <div className="trip-card__info">
                  <strong>{trip.title}</strong>
                  <span>Destination : {trip.destination?.name}</span>
                  <span>Start Date : {formatCardDate(trip.startAt)}</span>
                  <span>Return Date : {formatCardDate(trip.endAt)}</span>
                  <span className="trip-card__host">
                    Host : {hostName}
                    {hostUni ? ` (${hostUni})` : ''}
                  </span>
                </div>

                <div className="trip-card__info">
                  <span>
                    Budget :{' '}
                    {perPerson > 0 ? formatMoney(perPerson, currency) : 'Not set'}
                  </span>
                  <span>Max members: {trip.maxParticipants}</span>
                  <span>Max remaining: {trip.remainingSeats}</span>
                  <div className="trip-card__badges">
                    <span
                      className={`status-badge ${
                        trip.availabilityStatus === 'Full'
                          ? 'status-badge--full'
                          : trip.status === 'draft'
                          ? 'status-badge--draft'
                          : ''
                      }`}
                    >
                      {trip.status !== 'upcoming' ? trip.status : trip.availabilityStatus}
                    </span>
                  </div>
                </div>

                <div className="trip-card__action">
                  <button
                    type="button"
                    className="nav-btn"
                    onClick={() => navigate(`/trips/${trip._id}`)}
                  >
                    Details
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </AppShell>
  );
}
