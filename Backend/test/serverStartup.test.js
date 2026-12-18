import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// Start the real entry point with an occupied port. No database should be
// opened, even if the local development .env contains a live connection.
async function launch(port, mode = 'development') {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../src/server.js', import.meta.url))], {
    env: { ...process.env, PORT: String(port), NODE_ENV: mode, MONGO_URI: '' },
    timeout: 10000,
    windowsHide: true,
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const [code] = await once(child, 'close');
  assert.doesNotMatch(output, /MONGO_URI|Unhandled 'error' event/);
  return { code, output };
}

test('an occupied port only counts as a successful duplicate for a healthy development API', async (t) => {
  const health = { success: true, message: 'TripMate API is running', database: 'connected' };
  const listener = http.createServer((req, res) => {
    if (req.url !== '/api/health') return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(health));
  });
  t.after(() => listener.close());
  await once(listener.listen(0), 'listening');
  const { port } = listener.address();

  const duplicate = await launch(port);
  assert.equal(duplicate.code, 0, duplicate.output);
  assert.match(duplicate.output, /TripMate is already running/);
  assert.equal((await launch(port, 'production')).code, 1);

  health.database = 'disconnected';
  assert.equal((await launch(port)).code, 1);
  health.database = 'connected';
  health.message = 'A different service';
  const unrelated = await launch(port);
  assert.equal(unrelated.code, 1, unrelated.output);
  assert.match(unrelated.output, new RegExp(`Port ${port} is in use`));
  assert.equal(listener.listening, true);
});
