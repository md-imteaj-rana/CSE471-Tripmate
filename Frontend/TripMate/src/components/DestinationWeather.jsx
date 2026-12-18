import { useCallback, useState } from 'react';
import { getTripWeather } from '../api/tripApi';
import { useRemoteData } from '../hooks/useRemoteData';
import './destinationWeather.css';

// Open-Meteo daily WMO codes describe the most severe condition of the day.
const conditions = {
  0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Freezing fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Dense drizzle',
  56: 'Light freezing drizzle', 57: 'Dense freezing drizzle',
  61: 'Light rain', 63: 'Moderate rain', 65: 'Heavy rain',
  66: 'Light freezing rain', 67: 'Heavy freezing rain',
  71: 'Light snow', 73: 'Moderate snow', 75: 'Heavy snow', 77: 'Snow grains',
  80: 'Light showers', 81: 'Moderate showers', 82: 'Heavy showers',
  85: 'Light snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorms', 96: 'Thunderstorms with hail', 99: 'Thunderstorms with heavy hail',
};

const dayLabel = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
});

function temperature(value) {
  return Number.isFinite(value) ? `${Math.round(value)}°C` : '—';
}

function ForecastDays({ forecast }) {
  const [expanded, setExpanded] = useState(false);
  const { days, approximate, ongoing, partial } = forecast;
  const visibleDays = expanded ? days : days.slice(0, 5);
  return (
    <>
      {approximate && <p>Based on the approximate location shown on the map.</p>}
      {ongoing && <p>Only today and the remaining trip dates are shown.</p>}
      {partial && <p>Some trip dates are still unavailable. Forecasts extend up to 16 days, including today.</p>}
      <ul className="weather-days">
        {visibleDays.map((day) => (
          <li key={day.date}>
            <div>
              <time dateTime={day.date}>{dayLabel.format(new Date(day.date))}</time>
              <span>{conditions[day.code] || 'Conditions unavailable'}</span>
            </div>
            <div>
              <strong>High {temperature(day.high)}</strong>
              <span>Low {temperature(day.low)}</span>
            </div>
            <div>
              <strong>{Number.isFinite(day.precipitation) ? `${day.precipitation}%` : '—'}</strong>
              <span>Precipitation</span>
            </div>
          </li>
        ))}
      </ul>
      {days.length > 5 && (
        <button type="button" className="nav-btn" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show fewer days' : `Show all ${days.length} days`}
        </button>
      )}
    </>
  );
}

function WeatherReport({ tripId }) {
  const load = useCallback(() => getTripWeather(tripId), [tripId]);
  const { data, loading, error, refresh } = useRemoteData(load);
  if (loading) return <p role="status">Loading the forecast…</p>;
  if (error) {
    return (
      <div className="weather-retry">
        <p role="status">The forecast is temporarily unavailable.</p>
        <button className="nav-btn" type="button" onClick={refresh}>Retry forecast</button>
      </div>
    );
  }
  if (data.status === 'past') return <p>The trip has ended. Forecasts cover today and future dates.</p>;
  if (data.status === 'too_early') {
    const date = new Date(data.availableFrom).toLocaleDateString('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    });
    return <p>Open-Meteo forecasts up to 16 days including today. Check back from <strong>{date}</strong> for the first day of this trip.</p>;
  }
  if (data.status === 'no_location') {
    return <p>The host needs to add a destination pin before we can show a reliable forecast.</p>;
  }
  return <ForecastDays forecast={data} />;
}

export default function DestinationWeather({ trip }) {
  const { name, country, latitude, longitude } = trip.destination;
  // Remount on weather-relevant edits, without refetching for seat count updates.
  const key = JSON.stringify([trip._id, trip.startAt, trip.endAt, name, country, latitude, longitude]);
  return (
    <section className="detail-card destination-weather" aria-labelledby="weather-heading">
      <h2 id="weather-heading">Destination Weather</h2>
      <WeatherReport key={key} tripId={trip._id} />
      <small>Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a></small>
    </section>
  );
}
