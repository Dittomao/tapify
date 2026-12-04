import test from 'node:test';
import assert from 'node:assert/strict';
import {
  D1QrRepository,
  type D1DatabaseLike,
  type D1PreparedStatementLike,
  type D1ResultLike,
} from './d1-repository';
import { createWorkerHandler, type WorkerEnv } from './worker';
import { TapifyStore } from './store';
import { AdminAuthManager, hashPasswordPbkdf2 } from './auth';

interface RecordedQuery {
  sql: string;
  params: unknown[];
}

function createFakeD1(handlers: {
  onQuery?: (sql: string, params: unknown[]) => D1ResultLike<Record<string, unknown>>;
}): { db: D1DatabaseLike; queries: RecordedQuery[]; batches: RecordedQuery[][] } {
  const queries: RecordedQuery[] = [];
  const batches: RecordedQuery[][] = [];

  const makeStmt = (sql: string, params: unknown[] = []): D1PreparedStatementLike => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values);
    },
    async first<T = Record<string, unknown>>() {
      queries.push({ sql, params });
      const res = handlers.onQuery?.(sql, params) ?? { results: [], success: true };
      return (res.results[0] as T | undefined) ?? null;
    },
    async all<T = Record<string, unknown>>() {
      queries.push({ sql, params });
      const res = handlers.onQuery?.(sql, params) ?? { results: [], success: true };
      return res as D1ResultLike<T>;
    },
    async run() {
      queries.push({ sql, params });
      return handlers.onQuery?.(sql, params) ?? { results: [], success: true, meta: { changes: 1 } };
    },
  });

  const db: D1DatabaseLike = {
    prepare(query: string) {
      return makeStmt(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatementLike[]) {
      const start = queries.length;
      const out: Array<D1ResultLike<T>> = [];
      for (const stmt of statements) {
        out.push((await stmt.run()) as D1ResultLike<T>);
      }
      batches.push(queries.slice(start));
      return out;
    },
  };

  return { db, queries, batches };
}

test('D1QrRepository uses parameterized indexed lookup and batched 2-write recordScan', async () => {
  const { db, queries, batches } = createFakeD1({
    onQuery: (sql) => {
      if (sql.includes('SELECT 1 AS ok')) {
        return { results: [{ ok: 1 }], success: true };
      }
      if (sql.includes('WHERE code = ?')) {
        return {
          results: [
            {
              id: 42,
              code: 'K8R4N2',
              serial: 'TPF-0042',
              label: 'Dental Clinic',
              destination_url: 'https://example.com/review',
              status: 'active',
              redirect_mode: 'direct',
              scan_count: 10,
              last_scan_at: null,
              created_at: '2026-11-01T00:00:00.000Z',
              activated_at: '2026-11-02T00:00:00.000Z',
              updated_at: '2026-11-02T00:00:00.000Z',
            },
          ],
          success: true,
        };
      }
      return { results: [], success: true, meta: { changes: 1 } };
    },
  });

  const repo = new D1QrRepository(db);
  assert.equal(await repo.ping(), true);

  // Hot path: single indexed lookup by normalized code
  const found = await repo.getByCode('k8r4n2');
  assert.equal(found?.id, 42);
  const lookup = queries.find((q) => q.sql.includes('WHERE code = ?'));
  assert.ok(lookup);
  assert.deepEqual(lookup.params, ['K8R4N2']);

  // recordScan runs 2 parameterized statements in a single D1 batch
  await repo.recordScan(42, new Date('2026-11-28T12:00:00.000Z'));
  assert.equal(batches.length, 1);
  assert.equal(batches[0]?.length, 2);
  assert.ok(batches[0]?.[0]?.sql.includes('UPDATE qr_links SET scan_count = scan_count + 1'));
  assert.deepEqual(batches[0]?.[0]?.params, ['2026-11-28T12:00:00.000Z', 42]);
  assert.ok(batches[0]?.[1]?.sql.includes('ON CONFLICT(qr_id, day) DO UPDATE SET scans = scans + 1'));
  assert.deepEqual(batches[0]?.[1]?.params, [42, '2026-11-28']);
});

test('Cloudflare Worker fetch handler returns 302 no-store and defers scan write via ctx.waitUntil', async () => {
  const store = new TapifyStore({ seed: true });
  const hash = await hashPasswordPbkdf2('EdgeWorker2026!');
  const auth = new AdminAuthManager({
    ADMIN_EMAIL: 'edge@tapify.test',
    ADMIN_PASSWORD_HASH: hash,
    AUTH_SECRET: 'edge-worker-signing-secret-123456',
  });
  const worker = createWorkerHandler(() => store, auth);

  const waitUntilPromises: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(p: Promise<unknown>) {
      waitUntilPromises.push(p);
    },
  };
  const fakeEnv = {
    DB: {} as D1DatabaseLike,
    PUBLIC_BASE_URL: 'https://go.tapify.app',
  } as WorkerEnv;

  // 1. /health returns 200 OK
  const healthRes = await worker.fetch(new Request('https://go.tapify.app/health'), fakeEnv, ctx);
  assert.equal(healthRes.status, 200);
  const healthData = (await healthRes.json()) as { ok: boolean };
  assert.equal(healthData.ok, true);

  // 2. /q/K8R4N2 returns 302 + no-store and schedules scan write via ctx.waitUntil
  const before = (await store.getByCode('K8R4N2'))!.scan_count;
  const redirectRes = await worker.fetch(new Request('https://go.tapify.app/q/K8R4N2'), fakeEnv, ctx);
  assert.equal(redirectRes.status, 302);
  assert.equal(redirectRes.headers.get('location'), 'https://g.page/r/sharma-dental/review');
  assert.equal(redirectRes.headers.get('cache-control'), 'no-store, no-cache, must-revalidate');
  assert.equal(waitUntilPromises.length, 1);
  await Promise.all(waitUntilPromises);
  assert.equal((await store.getByCode('K8R4N2'))!.scan_count, before + 1);

  // 3. Authenticated /api/admin/backup.json works via Worker handler
  const loginRes = await worker.fetch(
    new Request('https://go.tapify.app/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'edge@tapify.test', password: 'EdgeWorker2026!' }),
    }),
    fakeEnv,
    ctx
  );
  assert.equal(loginRes.status, 200);
  const { token } = (await loginRes.json()) as { token: string };

  const backupRes = await worker.fetch(
    new Request('https://go.tapify.app/api/admin/backup.json', {
      headers: { Authorization: `Bearer ${token}` },
    }),
    fakeEnv,
    ctx
  );
  assert.equal(backupRes.status, 200);
  const backup = (await backupRes.json()) as { schemaVersion: string };
  assert.equal(backup.schemaVersion, '0005_qr_deletions');
});

test('Cloudflare Worker auto-detects qr-test.*.workers.dev origin when PUBLIC_BASE_URL is omitted', async () => {
  const store = new TapifyStore({ seed: false });
  const hash = await hashPasswordPbkdf2('FreshAccount2026!');
  const auth = new AdminAuthManager({
    ADMIN_EMAIL: 'owner@tapify.test',
    ADMIN_PASSWORD_HASH: hash,
    AUTH_SECRET: 'fresh-account-signing-secret-1234',
  });
  const worker = createWorkerHandler(() => store, auth);
  const ctx = { waitUntil(_p: Promise<unknown>) {} };

  // Notice PUBLIC_BASE_URL is intentionally omitted — Worker should use the live .workers.dev origin
  const testEnv = { DB: {} as D1DatabaseLike } as WorkerEnv;
  const origin = 'https://qr-test.freshsub.workers.dev';

  const loginRes = await worker.fetch(
    new Request(`${origin}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'owner@tapify.test', password: 'FreshAccount2026!' }),
    }),
    testEnv,
    ctx
  );
  assert.equal(loginRes.status, 200);
  const { token } = (await loginRes.json()) as { token: string };

  const bulkRes = await worker.fetch(
    new Request(`${origin}/api/admin/qr/bulk`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ count: 2, serialPrefix: 'TST', startSequence: 1 }),
    }),
    testEnv,
    ctx
  );
  assert.equal(bulkRes.status, 201);
  const bulkData = (await bulkRes.json()) as { publicBaseUrl: string; items: Array<{ id: number; code: string }> };
  assert.equal(bulkData.publicBaseUrl, origin);
  assert.equal(bulkData.items.length, 2);

  // Batch assign customer label + destination URL activates both cards
  const ids = bulkData.items.map((item) => item.id);
  const assignRes = await worker.fetch(
    new Request(`${origin}/api/admin/qr/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ids,
        action: 'assign',
        label: 'Sharma Dental',
        appendSerialToLabel: true,
        destinationUrl: 'https://g.page/r/sharma-dental/review',
      }),
    }),
    testEnv,
    ctx
  );
  assert.equal(assignRes.status, 200);
  const assignData = (await assignRes.json()) as {
    updatedIds: number[];
    items: Array<{ status: string; label: string | null }>;
  };
  assert.equal(assignData.updatedIds.length, 2);
  assert.equal(assignData.items[0]?.status, 'active');
  assert.ok(assignData.items[0]?.label?.startsWith('Sharma Dental — TST-'));

  // Batch disable preserves records while stopping redirects
  const disableRes = await worker.fetch(
    new Request(`${origin}/api/admin/qr/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ids, action: 'disable' }),
    }),
    testEnv,
    ctx
  );
  assert.equal(disableRes.status, 200);
  const disableData = (await disableRes.json()) as { items: Array<{ status: string }> };
  assert.equal(disableData.items.every((i) => i.status === 'disabled'), true);
});

test('Cloudflare Worker allows unauthenticated first-scan activation once, redirects next scan, and keeps /api/admin/* protected', async () => {
  const store = new TapifyStore({ seed: true });
  const hash = await hashPasswordPbkdf2('WorkerAdmin2026!');
  const auth = new AdminAuthManager({
    ADMIN_EMAIL: 'ops@tapify.test',
    ADMIN_PASSWORD_HASH: hash,
    AUTH_SECRET: 'worker-public-activate-test-secret-1234',
  });
  const worker = createWorkerHandler(() => store, auth);
  const ctx = { waitUntil(_p: Promise<unknown>) {} };
  const env = { DB: {} as D1DatabaseLike, PUBLIC_BASE_URL: 'https://go.tapify.app' } as WorkerEnv;

  // 1. Unassigned card scan redirects to /activate/7K2M9Q
  const firstScan = await worker.fetch(new Request('https://go.tapify.app/q/7K2M9Q'), env, ctx);
  assert.equal(firstScan.status, 302);
  assert.equal(firstScan.headers.get('location'), 'https://go.tapify.app/activate/7K2M9Q');

  // 2. Public POST /api/activate/7K2M9Q works without Authorization header
  const activateRes = await worker.fetch(
    new Request('https://go.tapify.app/api/activate/7K2M9Q', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '203.0.113.5' },
      body: JSON.stringify({
        destinationUrl: 'https://example.com/worker-review',
        label: 'Walk-in Client Card',
      }),
    }),
    env,
    ctx
  );
  assert.equal(activateRes.status, 200);
  const activated = (await activateRes.json()) as {
    qr: { code: string; status: string; destination_url: string };
  };
  assert.equal(activated.qr.status, 'active');
  assert.equal(activated.qr.destination_url, 'https://example.com/worker-review');
  assert.equal(activated.qr.code, '7K2M9Q');
  assert.equal('label' in activated.qr, false);

  // 3. Subsequent scan redirects immediately with 302 + no-store
  const secondScan = await worker.fetch(new Request('https://go.tapify.app/q/7K2M9Q'), env, ctx);
  assert.equal(secondScan.status, 302);
  assert.equal(secondScan.headers.get('location'), 'https://example.com/worker-review');
  assert.equal(secondScan.headers.get('cache-control'), 'no-store, no-cache, must-revalidate');

  // 4. Second public activation attempt is rejected with 409 Conflict
  const repeatRes = await worker.fetch(
    new Request('https://go.tapify.app/api/activate/7K2M9Q', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '203.0.113.5' },
      body: JSON.stringify({ destinationUrl: 'https://evil.example.com' }),
    }),
    env,
    ctx
  );
  assert.equal(repeatRes.status, 409);

  // 5. /api/admin/* remains strictly protected (401 without token)
  const adminRes = await worker.fetch(new Request('https://go.tapify.app/api/admin/qr'), env, ctx);
  assert.equal(adminRes.status, 401);
});

test('Cloudflare Worker supports client login, strict portal isolation, and admin discretionary request fulfillment', async () => {
  const store = new TapifyStore({ seed: true });
  const hash = await hashPasswordPbkdf2('WorkerBoss2026!');
  const auth = new AdminAuthManager({
    ADMIN_EMAIL: 'boss@tapify.test',
    ADMIN_PASSWORD_HASH: hash,
    AUTH_SECRET: 'worker-client-portal-test-secret-5555',
  });
  const worker = createWorkerHandler(() => store, auth);
  const ctx = { waitUntil(_p: Promise<unknown>) {} };
  const env = { DB: {} as D1DatabaseLike, PUBLIC_BASE_URL: 'https://go.tapify.app' } as WorkerEnv;

  // Admin signs in
  const adminLogin = await worker.fetch(
    new Request('https://go.tapify.app/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'boss@tapify.test',
        password: 'WorkerBoss2026!',
        expectedRole: 'admin',
      }),
    }),
    env,
    ctx
  );
  const { token: adminToken } = (await adminLogin.json()) as { token: string };

  // Create client with 1 generated card
  const createClient = await worker.fetch(
    new Request('https://go.tapify.app/api/admin/clients', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'Apex Cafe',
        email: 'apex@cafe.test',
        password: 'ApexPassword2026!',
        initialGenerateCount: 1,
      }),
    }),
    env,
    ctx
  );
  assert.equal(createClient.status, 201);

  // Client logs in
  const clientLogin = await worker.fetch(
    new Request('https://go.tapify.app/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'apex@cafe.test',
        password: 'ApexPassword2026!',
        expectedRole: 'client',
      }),
    }),
    env,
    ctx
  );
  assert.equal(clientLogin.status, 200);
  const clientAuth = (await clientLogin.json()) as { token: string; role: string };
  assert.equal(clientAuth.role, 'client');

  // The worker also enforces the selected sign-in screen.
  const wrongScreen = await worker.fetch(
    new Request('https://go.tapify.app/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'apex@cafe.test',
        password: 'ApexPassword2026!',
        expectedRole: 'admin',
      }),
    }),
    env,
    ctx
  );
  assert.equal(wrongScreen.status, 403);

  // Client blocked from admin QR generation
  const blocked = await worker.fetch(
    new Request('https://go.tapify.app/api/admin/qr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientAuth.token}`,
      },
      body: JSON.stringify({ label: 'Nope' }),
    }),
    env,
    ctx
  );
  assert.equal(blocked.status, 403);

  // Client requests 10 cards -> Admin approves 3 cards at discretion
  const submitReq = await worker.fetch(
    new Request('https://go.tapify.app/api/client/requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientAuth.token}`,
      },
      body: JSON.stringify({ requestedCount: 10, note: 'Patio tables' }),
    }),
    env,
    ctx
  );
  assert.equal(submitReq.status, 201);
  const { request } = (await submitReq.json()) as { request: { id: number } };

  const reviewRes = await worker.fetch(
    new Request(`https://go.tapify.app/api/admin/requests/${request.id}/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ action: 'approve', approvedCount: 3, fulfillMode: 'generate' }),
    }),
    env,
    ctx
  );
  assert.equal(reviewRes.status, 200);

  const clientQrs = await worker.fetch(
    new Request('https://go.tapify.app/api/client/qr', {
      headers: { Authorization: `Bearer ${clientAuth.token}` },
    }),
    env,
    ctx
  );
  assert.equal(clientQrs.status, 200);
  const list = (await clientQrs.json()) as { items: Array<{ id: number }> };
  assert.equal(list.items.length, 4);
});




test('Cloudflare Worker activates and serves a hosted profile end to end', async () => {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager({});
  const worker = createWorkerHandler(() => store, auth);
  const waitUntilPromises: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(p: Promise<unknown>) {
      waitUntilPromises.push(p);
    },
  };
  const env = {
    DB: {} as D1DatabaseLike,
    PUBLIC_BASE_URL: 'https://go.tapify.app',
  } as WorkerEnv;
  const { token } = await auth.claimAdmin('worker-profile@tapify.test', 'WorkerProfile2026!');
  const avatarDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

  const activateRes = await worker.fetch(
    new Request('https://go.tapify.app/api/activate/9M4P2X', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'profile',
        label: 'Worker Kora',
        profile: {
          displayName: 'Worker Kora',
          headline: 'Edge test',
          avatarDataUrl,
          links: [
            { kind: 'instagram', label: 'Instagram', url: 'https://instagram.com/worker-kora' },
            { kind: 'email', label: 'Email', url: 'worker@kora.test' },
          ],
        },
      }),
    }),
    env,
    ctx
  );
  assert.equal(activateRes.status, 200);
  const activated = (await activateRes.json()) as {
    destinationType: string;
    profileUrl: string;
    qr: { destination_type: string; status: string };
  };
  assert.equal(activated.destinationType, 'profile');
  assert.equal(activated.qr.destination_type, 'profile');
  assert.equal(activated.qr.status, 'active');
  assert.equal(activated.profileUrl, 'https://go.tapify.app/p/9M4P2X');

  const scanRes = await worker.fetch(
    new Request('https://go.tapify.app/q/9M4P2X'),
    env,
    ctx
  );
  assert.equal(scanRes.status, 302);
  assert.equal(scanRes.headers.get('location'), 'https://go.tapify.app/p/9M4P2X');
  assert.equal(scanRes.headers.get('cache-control'), 'no-store, no-cache, must-revalidate');
  assert.equal(waitUntilPromises.length, 1);
  await Promise.all(waitUntilPromises);
  assert.equal((await store.getByCode('9M4P2X'))?.scan_count, 1);

  const headScan = await worker.fetch(
    new Request('https://go.tapify.app/q/9M4P2X', { method: 'HEAD' }),
    env,
    ctx
  );
  assert.equal(headScan.status, 302);
  assert.equal(headScan.headers.get('location'), 'https://go.tapify.app/p/9M4P2X');
  assert.equal(waitUntilPromises.length, 1);

  const pageRes = await worker.fetch(
    new Request('https://go.tapify.app/p/9M4P2X'),
    env,
    ctx
  );
  assert.equal(pageRes.status, 200);
  assert.equal(pageRes.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(pageRes.headers.get('x-content-type-options'), 'nosniff');
  const html = await pageRes.text();
  assert.ok(html.includes('<meta property="og:title" content="Worker Kora · Tapify">'));
  assert.ok(html.includes('https://go.tapify.app/p/9M4P2X/avatar?v='));
  assert.ok(html.includes('https://instagram.com/worker-kora'));

  const headPage = await worker.fetch(
    new Request('https://go.tapify.app/p/9M4P2X', { method: 'HEAD' }),
    env,
    ctx
  );
  assert.equal(headPage.status, 200);
  assert.equal(headPage.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal((await headPage.text()).length, 0);

  const avatarRes = await worker.fetch(
    new Request('https://go.tapify.app/p/9M4P2X/avatar'),
    env,
    ctx
  );
  assert.equal(avatarRes.status, 200);
  assert.equal(avatarRes.headers.get('content-type'), 'image/png');
  assert.equal(avatarRes.headers.get('x-content-type-options'), 'nosniff');
  assert.ok((await avatarRes.arrayBuffer()).byteLength > 0);

  const headAvatar = await worker.fetch(
    new Request('https://go.tapify.app/p/9M4P2X/avatar', { method: 'HEAD' }),
    env,
    ctx
  );
  assert.equal(headAvatar.status, 200);
  assert.equal(headAvatar.headers.get('content-type'), 'image/png');
  assert.equal((await headAvatar.arrayBuffer()).byteLength, 0);

  // Label-only admin edits preserve profile mode.
  const labelRes = await worker.fetch(
    new Request('https://go.tapify.app/api/admin/qr/6', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ label: 'Renamed Kora' }),
    }),
    env,
    ctx
  );
  assert.equal(labelRes.status, 200);
  const labelDetail = (await labelRes.json()) as { qr: { destination_type: string; label: string } };
  assert.equal(labelDetail.qr.destination_type, 'profile');
  assert.equal(labelDetail.qr.label, 'Renamed Kora');
});
