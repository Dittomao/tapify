import assert from 'node:assert/strict';
import test from 'node:test';
import { AdminAuthManager, hashPasswordPbkdf2 } from './auth';
import { TapifyStore } from './store';
import { createWorkerHandler, type WorkerEnv } from './worker';

const AUTH_SECRET = 'security-test-signing-secret-0123456789abcdef';
const ctx = { waitUntil(_promise: Promise<unknown>) {} };

function harness(options: { allowSetup?: boolean } = {}) {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager({
    AUTH_SECRET,
    ADMIN_SESSION_VERSION: '1',
  });
  const worker = createWorkerHandler(() => store, auth);
  const env = {
    DB: {} as never,
    ALLOW_ADMIN_SETUP: options.allowSetup === false ? undefined : 'true',
    ASSETS: {
      fetch: async () =>
        new Response('<!doctype html><title>Tapify</title><div id="root"></div>', {
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
    },
  } satisfies WorkerEnv;
  return { store, auth, worker, env };
}

test('public QR paths fail closed on malformed encoding', async () => {
  const { worker, env } = harness();
  const response = await worker.fetch(
    new Request('https://go.tapify.app/q/%E0%A4%A'),
    env,
    ctx
  );
  assert.equal(response.status, 404);
  assert.match(response.headers.get('content-type') ?? '', /text\/html/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(response.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
});

test('unknown API paths return JSON 404, not the SPA', async () => {
  const { worker, env } = harness();
  const response = await worker.fetch(
    new Request('https://go.tapify.app/api/not-a-route'),
    env,
    ctx
  );
  assert.equal(response.status, 404);
  assert.match(response.headers.get('content-type') ?? '', /application\/json/);
  assert.equal(response.headers.get('cache-control'), 'no-store, no-cache, must-revalidate');
  assert.deepEqual(await response.json(), { error: 'API endpoint not found.' });
});

test('cross-site writes are rejected before parsing', async () => {
  const { worker, env } = harness();
  const response = await worker.fetch(
    new Request('https://go.tapify.app/api/activate/9M4P2X', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({ destinationUrl: 'https://evil.example/phish' }),
    }),
    env,
    ctx
  );
  assert.equal(response.status, 403);
});

test('oversized public JSON bodies are rejected', async () => {
  const { worker, env } = harness();
  const response = await worker.fetch(
    new Request('https://go.tapify.app/api/activate/9M4P2X', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: `{"destinationUrl":"https://example.com/"${' '.repeat(600_000)}}`,
    }),
    env,
    ctx
  );
  assert.equal(response.status, 413);
});

test('client tokens cannot read or attribute another card through activation', async () => {
  const { store, auth, worker, env } = harness();
  const passwordHash = await hashPasswordPbkdf2('ClientSecurityTest123!');
  const client = await store.createClient({
    name: 'Client A',
    email: 'client-a@test.example',
    passwordHash,
  });
  const clientToken = await auth.issueClientToken({
    id: client.id,
    email: client.email,
    name: client.name,
    sessionVersion: 1,
  });

  const response = await worker.fetch(
    new Request('https://go.tapify.app/api/activate/9M4P2X', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientToken}`,
      },
      body: JSON.stringify({ destinationUrl: 'https://example.com/claimed' }),
    }),
    env,
    ctx
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { qr: Record<string, unknown> };
  assert.equal(body.qr.status, 'active');
  assert.equal(body.qr.destination_url, 'https://example.com/claimed');
  assert.equal('owner_client_id' in body.qr, false);
  assert.equal('owner_client_name' in body.qr, false);
  assert.equal('batch_id' in body.qr, false);
  assert.equal('scan_count' in body.qr, false);

  const repeat = await worker.fetch(
    new Request('https://go.tapify.app/api/activate/9M4P2X', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientToken}`,
      },
      body: JSON.stringify({ destinationUrl: 'https://example.com/second' }),
    }),
    env,
    ctx
  );
  assert.equal(repeat.status, 409);

  const backup = await store.exportBackup();
  const lastChange = backup.tables.qr_changes.at(-1);
  assert.equal(lastChange?.new_url, 'https://example.com/claimed');
  assert.equal(lastChange?.changed_by, 'first-scan');
});

test('changing a client password invalidates its existing token', async () => {
  const { store, auth, worker, env } = harness();
  const passwordHash = await hashPasswordPbkdf2('BeforeChange123!');
  const client = await store.createClient({
    name: 'Client B',
    email: 'client-b@test.example',
    passwordHash,
  });
  const token = await auth.issueClientToken({
    id: client.id,
    email: client.email,
    name: client.name,
    sessionVersion: 1,
  });

  const before = await worker.fetch(
    new Request('https://go.tapify.app/api/client/overview', {
      headers: { Authorization: `Bearer ${token}` },
    }),
    env,
    ctx
  );
  assert.equal(before.status, 200);

  const newHash = await hashPasswordPbkdf2('AfterChange123!');
  await store.updateClient(client.id, { passwordHash: newHash });

  const after = await worker.fetch(
    new Request('https://go.tapify.app/api/client/overview', {
      headers: { Authorization: `Bearer ${token}` },
    }),
    env,
    ctx
  );
  assert.equal(after.status, 401);
});

test('permanent delete requires the card code at the server', async () => {
  const { store, auth, worker, env } = harness();
  const qr = await store.createQr({ label: 'Delete me' }, 'admin');
  const token = await auth.issueToken('admin@test.example');

  const unconfirmed = await worker.fetch(
    new Request(`https://go.tapify.app/api/admin/qr/${qr.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),
    env,
    ctx
  );
  assert.equal(unconfirmed.status, 400);
  assert.notEqual(await store.getById(qr.id), null);

  const confirmed = await worker.fetch(
    new Request(`https://go.tapify.app/api/admin/qr/${qr.id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ confirmCode: qr.code }),
    }),
    env,
    ctx
  );
  assert.equal(confirmed.status, 200);
  assert.equal(await store.getById(qr.id), null);
});

test('client overview omits internal admin notes', async () => {
  const { store, auth, worker, env } = harness();
  const passwordHash = await hashPasswordPbkdf2('ClientNotesTest123!');
  const client = await store.createClient({
    name: 'Client Notes',
    email: 'notes@test.example',
    passwordHash,
    notes: 'Internal: do not show this to the client.',
  });
  const token = await auth.issueClientToken({
    id: client.id,
    email: client.email,
    name: client.name,
    sessionVersion: 1,
  });

  const response = await worker.fetch(
    new Request('https://go.tapify.app/api/client/overview', {
      headers: { Authorization: `Bearer ${token}` },
    }),
    env,
    ctx
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { client: Record<string, unknown> };
  assert.equal('notes' in body.client, false);
  assert.equal(body.client.name, 'Client Notes');
});

test('admin token version mismatch is rejected', async () => {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager({
    AUTH_SECRET,
    ADMIN_SESSION_VERSION: '1',
  });
  const token = await auth.issueToken('admin@test.example');
  const worker = createWorkerHandler(() => store, auth);
  const env = {
    DB: {} as never,
    ADMIN_SESSION_VERSION: '2',
  } satisfies WorkerEnv;

  const response = await worker.fetch(
    new Request('https://go.tapify.app/api/admin/overview', {
      headers: { Authorization: `Bearer ${token}` },
    }),
    env,
    ctx
  );
  assert.equal(response.status, 401);
});

test('missing or weak AUTH_SECRET fails closed for auth APIs', async () => {
  const store = new TapifyStore({ seed: true });
  const worker = createWorkerHandler(() => store);
  const env = { DB: {} as never } satisfies WorkerEnv;

  const response = await worker.fetch(
    new Request('https://go.tapify.app/api/auth/status'),
    env,
    ctx
  );
  assert.equal(response.status, 503);
});

test('activation rejects non-JSON bodies', async () => {
  const { worker, env } = harness();
  const response = await worker.fetch(
    new Request('https://go.tapify.app/api/activate/9M4P2X', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ destinationUrl: 'https://example.com/' }),
    }),
    env,
    ctx
  );
  assert.equal(response.status, 415);
});

test('first-run setup is disabled unless explicitly enabled', async () => {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager({ AUTH_SECRET, ADMIN_SESSION_VERSION: '1' });
  const worker = createWorkerHandler(() => store, auth);
  const env = { DB: {} as never } satisfies WorkerEnv;

  const response = await worker.fetch(
    new Request('https://go.tapify.app/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'first@test.example', password: 'StrongPass123!' }),
    }),
    env,
    ctx
  );
  assert.equal(response.status, 403);
});
