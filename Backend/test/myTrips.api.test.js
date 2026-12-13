// API tests for My Trips (F14). Run from Backend with a local MongoDB (no replica set needed):
//   TRIPMATE_TEST_MONGO_URI=mongodb://127.0.0.1:27017 node --test test/myTrips.api.test.js
import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import mongoose from 'mongoose';
import app from '../src/app.js';
import AttendeePayment from '../src/models/AttendeePayment.js';
import Trip from '../src/models/Trip.js';
import TripParticipant from '../src/models/TripParticipant.js';
import University from '../src/models/University.js';
import User from '../src/models/User.js';

const uri = process.env.TRIPMATE_TEST_MONGO_URI;

test('My Trips API', { skip: !uri && 'Set TRIPMATE_TEST_MONGO_URI' }, async (t) => {
  assert.match(uri, /^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?/);
  const dbName = 'tripmate_f14_' + new mongoose.Types.ObjectId();
  await mongoose.connect(uri.split('?')[0], { dbName });
  const firebase = initializeApp({ projectId: 'demo-tripmate-f14' }, 'f14');
  // Backend firebase.js uses the default app, so initialise that one too.
  const defaultApp = initializeApp({ projectId: 'demo-tripmate' });
  t.mock.method(getAuth(defaultApp), 'verifyIdToken', async (uid) => ({ uid }));

  const googleCalls = [];
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).startsWith('https://www.googleapis.com/')) {
      googleCalls.push({ url: String(url), options });
      if (options.headers.Authorization === 'Bearer bad') {
        return new Response('{}', { status: 401 });
      }
      return new Response(JSON.stringify({ id: 'evt1', htmlLink: 'https://calendar.google.com/e/1' }), {
        status: 200,
      });
    }
    return realFetch(url, options);
  });

  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    await deleteApp(firebase);
    await deleteApp(defaultApp);
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server, 'listening');

  async function api(path, expected, uid, body, method = body ? 'POST' : 'GET') {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, {
      method,
      headers: { Authorization: uid ? `Bearer ${uid}` : '', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = await response.json();
    assert.equal(response.status, expected, result.message);
    return result;
  }

  const university = await University.create({
    name: 'Test University', shortName: 'TU', emailDomains: ['example.test'],
  });
  const [host, alice, bob, carol] = await User.create(
    ['host', 'alice', 'bob', 'carol'].map((uid) => ({
      username: uid, firebaseUid: uid, publicUserId: 'TM-' + uid,
      profile: { displayName: uid }, email: uid + '@example.test',
      emailVerifiedAt: new Date(), universityId: university._id, role: 'student',
    }))
  );

  const base = {
    description: 'Trip', hostId: host._id, destination: { name: 'Coxs' },
    maxParticipants: 5, registrationDeadline: '2099-03-01', status: 'upcoming',
    privateDetails: {
      transport: { mode: 'Bus', meetingPoint: 'Gate 1' },
      accommodation: { name: 'Hotel Secret' },
      paymentInstructions: 'Pay host via bKash 0170',
    },
    budget: { items: [], estimatedTotal: 0, estimatedPerPerson: 1000 },
  };
  const upcoming = await Trip.create({ ...base, title: 'Future', startAt: '2099-04-01', endAt: '2099-04-03' });
  const done = await Trip.create({
    ...base, title: 'Past', status: 'completed', startAt: '2020-04-01', endAt: '2020-04-03',
    registrationDeadline: '2020-03-01',
  });
  const cancelled = await Trip.create({
    ...base, title: 'Cancelled', status: 'cancelled', startAt: '2099-08-01', endAt: '2099-08-03',
    cancellationReason: 'Rain',
  });

  await TripParticipant.create([
    { tripId: upcoming._id, userId: alice._id, status: 'accepted' },
    { tripId: done._id, userId: alice._id, status: 'accepted' },
    { tripId: cancelled._id, userId: alice._id, status: 'accepted' },
    { tripId: upcoming._id, userId: bob._id, status: 'accepted' },
    { tripId: upcoming._id, userId: carol._id, status: 'pending' },
  ]);
  await AttendeePayment.create([
    { tripId: upcoming._id, userId: alice._id, amountDue: 1000, amountPaid: 400, status: 'partially_paid' },
    { tripId: upcoming._id, userId: bob._id, amountDue: 1000, amountPaid: 900, status: 'partially_paid' },
  ]);

  await t.test('requires authentication', async () => {
    await api('my-trips', 401);
    await api('my-trips/' + upcoming._id, 401);
  });

  await t.test('lists joined trips by category with only my own payment', async () => {
    const { data } = await api('my-trips', 200, 'alice');
    assert.equal(data.trips.length, 3);
    assert.deepEqual(
      data.trips.map((trip) => trip.category).sort(),
      ['cancelled', 'completed', 'upcoming']
    );
    const future = data.trips.find((trip) => trip.title === 'Future');
    assert.equal(future.role, 'joined');
    assert.equal(future.payment.amountPaid, 400);
    assert.equal(future.payment.remainingAmount, 600);
    assert.equal(future.acceptedCount, 2);
    assert.equal(JSON.stringify(data).includes('Hotel Secret'), false, 'list must not leak private details');
    assert.equal(data.pendingRequests.length, 0);
  });

  await t.test('hosted trips appear with the hosting role', async () => {
    const { data } = await api('my-trips', 200, 'host');
    assert.equal(data.trips.length, 3);
    assert.ok(data.trips.every((trip) => trip.role === 'hosting'));
    assert.equal(data.summary.upcoming.hosting, 1);
  });

  await t.test('pending requests are separate and reveal nothing private', async () => {
    const { data } = await api('my-trips', 200, 'carol');
    assert.equal(data.trips.length, 0);
    assert.equal(data.pendingRequests.length, 1);
    assert.equal(JSON.stringify(data).includes('Hotel Secret'), false);
    await api('my-trips/' + upcoming._id, 403, 'carol');
  });

  await t.test('accepted participant sees private details and only their own payment', async () => {
    const { data } = await api('my-trips/' + upcoming._id, 200, 'alice');
    assert.equal(data.role, 'joined');
    assert.equal(data.trip.accommodation.name, 'Hotel Secret');
    assert.equal(data.trip.transport.meetingPoint, 'Gate 1');
    assert.match(data.trip.paymentInstructions, /bKash/);
    assert.equal(data.payment.amountPaid, 400);
    assert.equal(JSON.stringify(data).includes('900'), false, "must not include bob's payment");
  });

  await t.test('host can open details but receives no attendee payment record', async () => {
    const { data } = await api('my-trips/' + upcoming._id, 200, 'host');
    assert.equal(data.role, 'hosting');
    assert.equal(data.payment, null);
  });

  await t.test('strangers and invalid ids are rejected', async () => {
    await api('my-trips/' + done._id, 403, 'bob');
    await api('my-trips/invalid', 400, 'alice');
    await api('my-trips/' + new mongoose.Types.ObjectId(), 404, 'alice');
  });

  await t.test('adds exactly one Google Calendar event for an accepted trip', async () => {
    const path = `my-trips/${upcoming._id}/calendar`;
    await api(path, 400, 'alice', {});
    await api(path, 403, 'carol', { accessToken: 'tok' });
    await api(path, 400, 'host', { accessToken: 'tok' });

    const before = googleCalls.length;
    await api(path, 400, 'bob', { accessToken: 'bad' });
    assert.equal(googleCalls.length, before + 1);
    assert.equal((await TripParticipant.findOne({ userId: bob._id, tripId: upcoming._id })).calendarEventId, null);

    const created = await api(path, 201, 'alice', { accessToken: 'good' });
    assert.equal(created.data.added, true);
    const body = JSON.parse(googleCalls.at(-1).options.body);
    assert.equal(body.summary, 'Future');
    assert.deepEqual(body.start, { date: '2099-04-01' });
    assert.deepEqual(body.end, { date: '2099-04-04' });
    assert.equal(JSON.stringify(body).includes('Hotel Secret'), false);

    const callsAfterFirst = googleCalls.length;
    await api(path, 409, 'alice', { accessToken: 'good' });
    assert.equal(googleCalls.length, callsAfterFirst, 'a second event must not be created');

    const { data } = await api('my-trips/' + upcoming._id, 200, 'alice');
    assert.equal(data.calendar.added, true);
    await api(`my-trips/${done._id}/calendar`, 409, 'alice', { accessToken: 'good' });
  });
});
