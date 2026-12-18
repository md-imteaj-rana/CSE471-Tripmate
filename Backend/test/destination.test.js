import assert from 'node:assert/strict';
import test from 'node:test';
import Trip from '../src/models/Trip.js';
import { buildDestination } from '../src/utils/destination.js';

test('legacy destinations and zero coordinates are valid', () => {
  assert.deepEqual(buildDestination('  Cox\'s   Bazar ').destination, {
    name: "Cox's Bazar", country: 'Bangladesh',
  });
  const point = { name: 'Example', country: 'Test', latitude: 0, longitude: 0 };
  assert.deepEqual(buildDestination(point).destination, point);
  assert.ok(buildDestination({ ...point, latitude: -90, longitude: 180 }).destination);
});

test('rejects missing names, incomplete pins, non-numbers and out-of-range coordinates', () => {
  for (const input of [null, '  ', { name: 12 }, { name: 'X', latitude: 0 }]) {
    assert.ok(buildDestination(input).error);
  }
  for (const [latitude, longitude] of [[undefined, 1], [null, 1], [91, 0], [0, -181], [0, NaN], ['0', 1], [false, 1]]) {
    assert.ok(buildDestination({ name: 'X', latitude, longitude }).error);
  }
});

test('Trip schema also rejects invalid or partial pins on direct writes', async () => {
  for (const coords of [{ latitude: 1 }, { longitude: 0 }, { latitude: 91, longitude: 1 }]) {
    const trip = new Trip({ destination: { name: 'Test', ...coords } });
    await assert.rejects(trip.validate(), /destination\.(latitude|longitude)/);
  }
});
