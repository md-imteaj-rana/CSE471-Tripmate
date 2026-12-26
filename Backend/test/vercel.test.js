import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import mongoose from 'mongoose';
import server from '../index.js';
import { getIO } from '../src/config/socket.js';

test('Vercel exports a server and recovers after a failed database startup', async (t) => {
  assert.equal(server.listening, false);
  const originalUri = process.env.MONGO_URI;
  delete process.env.MONGO_URI;
  t.after(async () => {
    if (originalUri !== undefined) process.env.MONGO_URI = originalUri;
    else delete process.env.MONGO_URI;
    await getIO().close();
    await mongoose.disconnect();
  });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(base + '/')).status, 200);
  assert.equal((await fetch(base + '/api/trips', { method: 'OPTIONS' })).status, 204);
  const failed = await fetch(base + '/api/health');
  assert.equal(failed.status, 503);
  assert.equal((await failed.json()).message, 'Database unavailable.');

  const uri = process.env.TRIPMATE_TEST_MONGO_URI;
  if (!uri) return;
  assert.match(uri, /^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/);
  process.env.MONGO_URI = uri.replace(/\/?$/, '/') + 'tripmate_startup_' + new mongoose.Types.ObjectId();
  const connect = t.mock.method(mongoose, 'connect');
  const responses = await Promise.all(['/api/health', '/api/universities', '/api/trips']
    .map((path) => fetch(base + path)));
  assert.deepEqual(responses.map((r) => r.status), [200, 200, 401]);
  assert.equal((await responses[0].json()).database, 'connected');
  assert.equal(connect.mock.callCount(), 1);
  await mongoose.connection.dropDatabase();
});
