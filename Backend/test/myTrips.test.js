// Unit tests for My Trips helpers (F14). Run from Backend: node --test test/myTrips.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCalendarEvent,
  formatPayment,
  getTripCategory,
  sanitizePrivateDetails,
} from '../src/utils/myTrips.js';

const day = 24 * 60 * 60 * 1000;
const now = new Date('2030-06-15T06:00:00Z');
const at = (offsetDays) => new Date(now.getTime() + offsetDays * day);

test('categories follow lifecycle status and dates', () => {
  assert.equal(getTripCategory({ status: 'cancelled', startAt: at(5), endAt: at(7) }, now), 'cancelled');
  assert.equal(getTripCategory({ status: 'completed', startAt: at(5), endAt: at(7) }, now), 'completed');
  assert.equal(getTripCategory({ status: 'upcoming', startAt: at(5), endAt: at(7) }, now), 'upcoming');
  assert.equal(getTripCategory({ status: 'upcoming', startAt: at(-1), endAt: at(1) }, now), 'ongoing');
  assert.equal(getTripCategory({ status: 'ongoing', startAt: at(-1), endAt: at(1) }, now), 'ongoing');
  assert.equal(getTripCategory({ status: 'upcoming', startAt: at(-10), endAt: at(-8) }, now), 'completed');
  assert.equal(getTripCategory({ status: 'draft', startAt: at(5), endAt: at(7) }, now), 'upcoming');
});

test('payment shows remaining amount and never goes negative', () => {
  const partial = formatPayment({ amountDue: 15000, amountPaid: 5000, status: 'partially_paid' });
  assert.equal(partial.remainingAmount, 10000);
  assert.equal(formatPayment({ amountDue: 100, amountPaid: 150, status: 'paid' }).remainingAmount, 0);
  assert.equal(formatPayment(null), null);
});

test('calendar event is an all-day event with an exclusive end date and no private data', () => {
  const trip = {
    _id: 'abc123',
    title: 'Cox Bazar',
    destination: { name: "Cox's Bazar" },
    startAt: new Date('2030-11-27T04:00:00Z'),
    endAt: new Date('2030-11-30T04:00:00Z'),
    privateDetails: { paymentInstructions: 'secret bKash number' },
  };
  const event = buildCalendarEvent(trip, 'Ary', 'http://localhost:5173');
  assert.deepEqual(event.start, { date: '2030-11-27' });
  assert.deepEqual(event.end, { date: '2030-12-01' });
  assert.equal(event.location, "Cox's Bazar");
  assert.ok(!JSON.stringify(event).includes('secret'));
});

test('private details are trimmed and unknown fields are dropped', () => {
  const clean = sanitizePrivateDetails({
    transport: { mode: '  Bus ', departureAt: 'not a date', hack: 'x' },
    paymentInstructions: '  Pay host ',
  });
  assert.equal(clean.transport.mode, 'Bus');
  assert.equal(clean.transport.departureAt, null);
  assert.equal(clean.transport.hack, undefined);
  assert.equal(clean.paymentInstructions, 'Pay host');
});
