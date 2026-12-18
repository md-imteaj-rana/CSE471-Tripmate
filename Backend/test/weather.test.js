import assert from 'node:assert/strict';
import test from 'node:test';
import { forecastWindow, tripForecast } from '../src/utils/weather.js';

const now = Date.parse('2026-12-18T15:00:00Z');

test('forecast window skips past and distant trips and includes day 16 across New Year', () => {
  assert.deepEqual(forecastWindow('2026-12-10', '2026-12-17', now), { status: 'past' });
  assert.deepEqual(forecastWindow('2027-01-05', '2027-01-09', now), {
    status: 'too_early', availableFrom: '2026-12-21',
  });
  assert.equal(forecastWindow('2027-01-02', '2027-01-08', now).forecastDays, 16);
  assert.equal(forecastWindow('2026-12-18', '2026-12-18', now).forecastDays, 1);
});

test('uses local dates, filters both boundaries and handles zero or missing readings', async (t) => {
  const pin = { latitude: 0, longitude: 90 };
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    daily: {
      time: ['2026-12-19', '2026-12-20', '2026-12-21'],
      temperature_2m_max: [11, 0, 9], temperature_2m_min: [5, -4, null],
      weather_code: [3, 0, 63], precipitation_probability_max: [50, 0, 110],
    },
  }));
  const day = await tripForecast(pin, forecastWindow('2026-12-20', '2026-12-20', now));
  assert.deepEqual(day.days, [{ date: '2026-12-20', high: 0, low: -4, precipitation: 0, code: 0 }]);
  assert.equal(day.partial, false);
  const ongoing = await tripForecast(pin, forecastWindow('2026-12-17', '2026-12-20', now));
  assert.equal(ongoing.ongoing, true);
  assert.equal(ongoing.days.length, 2);
  assert.equal(fetch.mock.callCount(), 1);
  const partial = await tripForecast(pin, forecastWindow('2026-12-21', '2027-01-10', now));
  assert.equal(partial.partial, true);
  assert.deepEqual(partial.days, [{ date: '2026-12-21', high: 9, low: null, precipitation: null, code: 63 }]);
  const past = await tripForecast(pin, forecastWindow('2026-12-18', '2026-12-18', now));
  assert.equal(past.status, 'past');
});

test('the weather cache expires at destination midnight even within ten minutes', async (t) => {
  const pin = { latitude: 24.9, longitude: 91.87 };
  const clock = t.mock.method(Date, 'now', () => Date.parse('2026-12-18T17:59:00Z'));
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    const date = new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);
    return Response.json({ utc_offset_seconds: 21600, daily: { time: [date], weather_code: [2] } });
  });
  const range = forecastWindow('2026-12-18', '2026-12-19');
  assert.equal((await tripForecast(pin, range)).days[0].date, '2026-12-18');
  clock.mock.mockImplementation(() => Date.parse('2026-12-18T18:01:00Z'));
  assert.equal((await tripForecast(pin, range)).days[0].date, '2026-12-19');
  assert.equal(fetch.mock.callCount(), 2);
});

test('provider failures and malformed data are retryable and never become zero weather', async (t) => {
  const pin = { latitude: 23, longitude: 90 };
  const range = forecastWindow('2026-12-18', '2026-12-18', now);
  const responses = [
    new Response('', { status: 429 }), Response.json({}), Response.json({ daily: { time: ['bad'] } }),
    Response.json({ daily: { time: ['2026-12-18'], weather_code: [null] } }),
    Response.json({ daily: { time: ['2026-12-18'], weather_code: [3] } }),
  ];
  t.mock.method(globalThis, 'fetch', async () => responses.shift());
  for (let i = 0; i < 4; i++) await assert.rejects(tripForecast(pin, range));
  assert.equal((await tripForecast(pin, range)).days[0].code, 3);
});
