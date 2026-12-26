import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'vite';

// Compile the same production branches as Netlify without loading real Firebase credentials.
async function buildApi() {
  const output = await build({
    configFile: false,
    envFile: false,
    logLevel: 'error',
    mode: 'production',
    plugins: [{
      name: 'test-auth',
      enforce: 'pre',
      resolveId(id) {
        if (id.endsWith('firebase.config.js')) return '\0test-auth';
      },
      load(id) {
        if (id === '\0test-auth') {
          return 'export const auth = { currentUser: { getIdToken: async () => "test-token" } };';
        }
      },
    }],
    build: { write: false, lib: { entry: 'src/api/tripApi.js', formats: ['es'] } },
  });
  const { code } = [output].flat()[0].output.find((file) => file.type === 'chunk');
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}

test('production requests go to Vercel and login requires a real profile', async (t) => {
  const api = await buildApi();
  const id = 'a'.repeat(24);
  const origin = 'https://tripmate-backend-seven.vercel.app';
  const intercepted = new Error('Request intercepted');
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw intercepted; });

  for (const [name, request] of Object.entries(api)) {
    fetchMock.mock.resetCalls();
    await assert.rejects(request(id, id, id), (err) => err === intercepted, name);
    assert.equal(fetchMock.mock.callCount(), 1, name);
    const [url, options] = fetchMock.mock.calls[0].arguments;
    assert.equal(new URL(url).origin, origin, name);
    assert.ok(new URL(url).pathname.startsWith('/api/'), name);
    if (name !== 'getUniversities') assert.match(options.headers.Authorization, /^Bearer .+/, name);
    if (name === 'syncUserProfile') {
      assert.equal(url, origin + '/api/auth/sync');
      assert.equal(options.method, 'POST');
      assert.equal(options.headers.Authorization, 'Bearer ' + id);
    }
  }

  fetchMock.mock.mockImplementation(async () => new Response('<html>Netlify fallback</html>'));
  await assert.rejects(api.syncUserProfile(id), /invalid response/);
  fetchMock.mock.mockImplementation(async () => Response.json({ success: true, data: { _id: id } }));
  assert.equal((await api.syncUserProfile(id))._id, id);
  assert.equal((await api.getCurrentUser(id))._id, id);
});
