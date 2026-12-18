const DAY = 86_400_000;
const HOUR = 3_600_000;
const FORECAST_DAYS = 16;
const isoDay = (time) => new Date(time).toISOString().slice(0, 10);
const cache = new Map();

// Trip dates are calendar days from the host form. Open-Meteo supplies the
// destination's local dates, which can differ from the server's date.
export function forecastWindow(startAt, endAt, now = Date.now()) {
  const start = isoDay(startAt);
  const end = isoDay(endAt);
  const availableFrom = isoDay(Date.parse(start) - (FORECAST_DAYS - 1) * DAY);
  // Skip external lookups when the trip is out of range in every time zone.
  const earliestToday = isoDay(now - 12 * HOUR);
  if (end < earliestToday) return { status: 'past' };
  if (availableFrom > isoDay(now + 14 * HOUR)) return { status: 'too_early', availableFrom };
  // Request through the return date, allowing for timezone=auto. Trim any
  // extra days once the provider resolves the destination's local day.
  const daysThroughEnd = (Date.parse(end) - Date.parse(earliestToday)) / DAY + 1;
  return { start, end, availableFrom, forecastDays: Math.min(FORECAST_DAYS, daysThroughEnd) };
}

function reading(series, index) {
  return Array.isArray(series) && Number.isFinite(series[index]) ? series[index] : null;
}

async function fetchForecast(latitude, longitude, forecastDays) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude, longitude, timezone: 'auto', forecast_days: forecastDays,
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  });
  const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error('Forecast request failed');
  const { daily, utc_offset_seconds: offset } = await response.json();
  if (!Array.isArray(daily?.time) || !daily.time.length) throw new Error('Missing forecast dates');

  const first = Date.parse(daily.time[0]);
  const days = daily.time.map((date, index) => {
    if (date !== isoDay(first + index * DAY)) throw new Error('Invalid forecast dates');
    const precipitation = reading(daily.precipitation_probability_max, index);
    return {
      date,
      code: reading(daily.weather_code, index),
      high: reading(daily.temperature_2m_max, index),
      low: reading(daily.temperature_2m_min, index),
      precipitation: precipitation >= 0 && precipitation <= 100 ? precipitation : null,
    };
  });
  // A forecast cached just before local midnight must not include yesterday.
  const midnight = Number.isFinite(offset) ? first + DAY - offset * 1000 : Infinity;
  return { days, midnight };
}

// Keep only a short-lived, in-process forecast per location. Trip edits
// immediately use the new date range even if the location stays the same.
export async function tripForecast({ latitude, longitude }, { start, end, availableFrom, forecastDays }) {
  const key = `${latitude},${longitude},${forecastDays}`;
  let entry = cache.get(key);
  if (!entry || entry.expires <= Date.now()) {
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    entry = { forecast: fetchForecast(latitude, longitude, forecastDays), expires: Date.now() + 10 * 60_000 };
    cache.set(key, entry);
  }
  try {
    const { days: forecast, midnight } = await entry.forecast;
    entry.expires = Math.min(entry.expires, midnight);
    const today = forecast[0].date;
    if (end < today) return { status: 'past' };
    if (availableFrom > today) return { status: 'too_early', availableFrom };
    const days = forecast.filter((day) => day.date >= start && day.date <= end &&
      [day.code, day.high, day.low, day.precipitation].some(Number.isFinite));
    if (!days.length) throw new Error('Missing daily readings');
    const firstDay = start > today ? start : today;
    const expected = (Date.parse(end) - Date.parse(firstDay)) / DAY + 1;
    return { status: 'available', days, partial: days.length < expected, ongoing: start < today };
  } catch (error) {
    cache.delete(key);
    throw error;
  }
}
