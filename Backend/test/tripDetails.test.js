// Run from Backend with TRIPMATE_TEST_MONGO_URI pointing to local MongoDB and node --test.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import mongoose from 'mongoose';
import app from '../src/app.js';
import Trip from '../src/models/Trip.js';
import TripParticipant from '../src/models/TripParticipant.js';
import User from '../src/models/User.js';
import University from '../src/models/University.js';
import { getRegistrationEndsAt, isRegistrationOpen } from '../src/utils/tripRules.js';

test('registration includes the deadline day and ends at local midnight', () => {
  const trip = { status: 'upcoming', registrationDeadline: new Date(2030, 4, 1) };
  assert.equal(isRegistrationOpen(trip, new Date(2030, 4, 1, 23, 59, 59, 999)), true);
  assert.equal(isRegistrationOpen(trip, new Date(2030, 4, 2)), false);
});

const uri = process.env.TRIPMATE_TEST_MONGO_URI;

test('public trip details API', { skip: !uri && 'Set TRIPMATE_TEST_MONGO_URI' }, async (t) => {
  assert.match(uri, /^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/);
  const dbName = 'tripmate_f2_' + new mongoose.Types.ObjectId();
  await mongoose.connect(uri, { dbName });
  const firebase = initializeApp({ projectId: 'demo-tripmate' });
  t.mock.method(getAuth(firebase), 'verifyIdToken', async (uid) => ({ uid }));
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    await deleteApp(firebase);
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server, 'listening');

  async function api(path, expected, uid = 'student', body, method = body ? 'POST' : 'GET') {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, {
      method,
      headers: { Authorization: uid ? `Bearer ${uid}` : '', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, expected, result.message);
    assert.equal(result.success, expected < 400);
    return result.data;
  }

  const university = await University.create({
    name: 'Test University', shortName: 'TU', emailDomains: ['example.test'],
  });
  const [host, student, accepted, rejected, withdrawn] = await User.create(
    ['host', 'student', 'accepted', 'rejected', 'withdrawn', 'admin', 'blocked'].map((uid) => ({
      username: uid, firebaseUid: uid, publicUserId: 'TM-' + uid,
      profile: { displayName: uid, bio: 'private' }, email: uid + '@example.test',
      emailVerifiedAt: new Date(), universityId: university._id,
      role: uid === 'admin' ? 'admin' : 'student',
      accountStatus: uid === 'blocked' ? 'suspended' : 'active',
    }))
  );
  const trip = await Trip.create({
    title: 'Day trip', description: 'Coast', hostId: host._id, destination: { name: 'Patenga' },
    maxParticipants: 2, startAt: '2099-04-03', endAt: '2099-04-03', registrationDeadline: '2099-04-01',
    status: 'upcoming', rules: ['Bring ID'], transportPreview: { mode: 'Bus' },
    budget: {
      items: [{ category: 'food', description: 'Lunch', estimatedAmount: 300 }],
      estimatedTotal: 300, estimatedPerPerson: 150,
    },
  });
  const tripId = trip._id;
  const path = 'trips/' + tripId;
  const update = (values) => Trip.collection.updateOne({ _id: tripId }, { $set: values });
  await update({
    privateDetails: { transport: 'private' }, attendeePayments: ['private'],
    cancellationReason: 'private', 'budget.privateNote': 'private',
    itinerary: [{ dayLabel: 'Day 1', activities: [{ title: 'Lunch', notes: 'private' }] }],
  });
  await TripParticipant.create([
    { tripId, userId: accepted._id, status: 'accepted' },
    { tripId, userId: rejected._id, status: 'rejected' },
    { tripId, userId: withdrawn._id, status: 'withdrawn' },
  ]);

  await t.test('validates identity and IDs and hides drafts from other students', async () => {
    await api(path, 401, '');
    await api(path, 403, 'blocked');
    await api('trips/invalid', 400);
    await api('trips/' + new mongoose.Types.ObjectId(), 404);
    await update({ status: 'draft' });
    await api(path, 404);
    assert.equal((await api(path, 200, 'host')).availabilityStatus, 'Closed');
    assert.equal((await api(path, 200, 'admin')).status, 'draft');
    await update({ status: 'upcoming' });
  });

  await t.test('public projection matches discovery and does not mutate the trip', async () => {
    const data = await api(path, 200);
    const [card] = await api('trips', 200);
    assert.equal(data._id, card._id);
    assert.equal(data.remainingSeats, card.remainingSeats);
    assert.equal(data.availabilityStatus, 'Open');
    assert.equal(data.registrationEndsAt, getRegistrationEndsAt(trip).toISOString());
    assert.equal(data.acceptedCount, 1);
    assert.equal(data.remainingSeats, 1);
    assert.equal(data.hostSummary.university.shortName, 'TU');
    assert.equal(data.hostSummary.isVerified, true);
    assert.equal(data.budget.estimatedPerPerson, 150);
    assert.deepEqual(data.itineraryPreview, [{ dayLabel: 'Day 1', activities: ['Lunch'] }]);
    assert.doesNotMatch(JSON.stringify(data), /private|example.test|firebaseUid|attendeePayments/);
    const saved = await Trip.findById(tripId).lean();
    assert.equal(saved.updatedAt.getTime(), trip.updatedAt.getTime());
    assert.equal(saved.remainingSeats, undefined);
  });

  await t.test('My Requests uses the authenticated user for writes, lists and withdrawals', async () => {
    const mine = 'join-requests/mine';
    await api(mine, 401, '');
    await api(mine, 403, 'admin');
    assert.deepEqual(await api(mine, 200), []);
    const created = await api('join-requests', 201, 'student', { tripId, userId: host._id });
    const list = await api(mine + '?userId=' + accepted._id, 200);
    assert.equal(list.length, 1);
    assert.equal(list[0]._id, created._id);
    assert.equal(list[0].trip.title, trip.title);
    assert.equal(list[0].status, 'pending');
    assert.equal((await api(mine, 200, 'accepted'))[0].status, 'accepted');
    const withdraw = 'join-requests/' + created._id + '/withdraw';
    await api(withdraw, 404, 'accepted', undefined, 'PATCH');
    await api(withdraw, 200, 'student', undefined, 'PATCH');
    assert.equal((await api(mine, 200))[0].status, 'withdrawn');
  });

  await t.test('resubmitting simultaneously restores exactly one pending request', async () => {
    const submit = () => fetch(`http://127.0.0.1:${server.address().port}/api/join-requests`, {
      method: 'POST',
      headers: { Authorization: 'Bearer student', 'Content-Type': 'application/json' },
      body: JSON.stringify({ tripId }),
    });
    const responses = await Promise.all([submit(), submit()]);
    assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
    const requests = await api('join-requests/mine', 200);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].status, 'pending');
    assert.equal(requests[0].withdrawnAt, null);
  });

  await t.test('pending requests persist without taking a seat, accepted requests fill it', async () => {
    const request = await TripParticipant.findOne({ tripId, userId: student._id });
    assert.equal(request.status, 'pending');
    assert.ok(request.requestedAt && request.createdAt && request.updatedAt);
    assert.equal((await api(path, 200)).remainingSeats, 1);
    await api('join-requests', 409, 'student', { tripId });
    request.status = 'accepted';
    await request.save();
    const full = await api(path, 200);
    assert.equal(full.availabilityStatus, 'Full');
    assert.equal(full.remainingSeats, 0);
    assert.equal((await api('trips', 200))[0].remainingSeats, 0);
    await api('join-requests', 409, 'withdrawn', { tripId });
  });

  await t.test('closure and cancellation take precedence over capacity', async () => {
    for (const changes of [
      { registrationOpen: false },
      { registrationOpen: true, registrationClosedAt: new Date() },
      { registrationClosedAt: null, registrationDeadline: new Date(0) },
      { registrationDeadline: trip.registrationDeadline, status: 'ongoing' },
      { status: 'completed' },
    ]) {
      await update(changes);
      assert.equal((await api(path, 200)).availabilityStatus, 'Closed');
      await api('join-requests', 409, 'withdrawn', { tripId });
    }
    await update({ status: 'cancelled', cancellationReason: 'Ferry cancelled' });
    const data = await api(path, 200);
    assert.equal(data.availabilityStatus, 'Cancelled');
    assert.equal(data.cancellationReason, 'Ferry cancelled');
  });

  await t.test('a closure timestamp alone prevents discovery and requests even with seats left', async () => {
    await update({ status: 'upcoming', maxParticipants: 3, registrationClosedAt: new Date() });
    const data = await api(path, 200);
    assert.equal(data.remainingSeats, 1);
    assert.equal(data.availabilityStatus, 'Closed');
    assert.deepEqual(await api('trips', 200), []);
    await api('join-requests', 409, 'withdrawn', { tripId });
  });

  await t.test('destination search authenticates, filters and converts GeoJSON without storing results', async (subtest) => {
    const search = 'trips/destinations?q=Sylhet';
    await api(search, 401, '');
    await api(search, 403, 'blocked');
    await api('trips/destinations?q=%20', 400);
    const realFetch = globalThis.fetch;
    let calls = 0;
    subtest.mock.method(globalThis, 'fetch', async (url, options) => {
      if (typeof url === 'string' && url.startsWith('http://127.0.0.1:')) return realFetch(url, options);
      calls++;
      if (url.searchParams.get('q') === 'Unknown, Bangladesh') return Response.json({ features: [] });
      if (url.searchParams.get('q') !== 'Sylhet, Bangladesh') return new Response('', { status: 502 });
      const point = {
        properties: { name: 'Sylhet', country: 'Bangladesh', osm_id: 123 },
        geometry: { type: 'Point', coordinates: [91.87, 24.9] },
      };
      return Response.json({ features: [
        point, { ...point, properties: { name: 'Sylhet', country: 'Other' } },
        { ...point, geometry: { type: 'Point', coordinates: [200, 2] } },
      ] });
    });
    assert.deepEqual(await api(search, 200), [
      { name: 'Sylhet', address: 'Sylhet, Bangladesh', latitude: 24.9, longitude: 91.87 },
    ]);
    await api(search, 200);
    assert.equal(calls, 1);
    assert.deepEqual(await api('trips/destinations?q=Unknown', 200), []);
    await api('trips/destinations?q=Offline', 503);
    assert.equal((await Trip.findById(tripId)).destination.latitude, undefined);
  });

  await t.test('host pins survive create, public read and edit, and clear on removal or rename', async () => {
    const destination = {
      name: 'Sylhet', country: 'Bangladesh', address: 'Sylhet, Bangladesh',
      latitude: 24.9, longitude: 91.87,
    };
    const body = {
      title: 'Map test', description: 'Visit Sylhet', maxParticipants: 3, status: 'upcoming',
      startAt: '2099-09-02', endAt: '2099-09-03', registrationDeadline: '2099-09-01',
      destination: { ...destination, name: '  Sylhet ', address: 'Sylhet,   Bangladesh', geometry: {} },
    };
    await api('trips', 400, 'host', { ...body, destination: { name: 'X', longitude: 4 } });
    const created = await api('trips', 201, 'host', body);
    const detail = 'trips/' + created._id;
    const edit = (values, expected = 200, uid = 'host') => api(detail, expected, uid, values, 'PUT');
    assert.deepEqual(created.destination, destination);
    assert.deepEqual((await Trip.findById(created._id).lean()).destination, destination);
    await edit({ destination: 'Dhaka' }, 403, 'student');
    await edit({ destination: { ...destination, latitude: 91 } }, 400);
    await edit({ title: 'New title' });
    await edit({ destination: 'Sylhet' });
    assert.deepEqual((await api(detail, 200)).destination, destination);
    await edit({ destination: { name: 'Sylhet', latitude: null, longitude: null } });
    assert.deepEqual((await api(detail, 200)).destination, { name: 'Sylhet', country: 'Bangladesh' });
    await edit({ destination });
    assert.deepEqual((await api(detail, 200)).destination, destination);
    await edit({ destination: { name: 'Sylhet', latitude: 0, longitude: 0 } });
    assert.deepEqual((await api(detail, 200)).destination, {
      name: 'Sylhet', country: 'Bangladesh', latitude: 0, longitude: 0,
    });
    await edit({ destination: 'Dhaka' });
    assert.deepEqual((await api(detail, 200)).destination, { name: 'Dhaka', country: 'Bangladesh' });
  });

  await t.test('a failed count returns an error instead of zero confirmed seats', async (subtest) => {
    subtest.mock.method(TripParticipant, 'aggregate', async () => { throw new Error('Count failed'); });
    await api(path, 500);
  });
});
