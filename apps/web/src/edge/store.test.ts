import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { TapifyStore } from './store';
import { AdminAuthManager, hashPasswordPbkdf2 } from './auth';
import { createTapifyApp } from './api';

test('store enforces one destination per QR, audit trail, backup export, and no-delete status flow', async () => {
  const store = new TapifyStore({ seed: false });
  assert.equal(await store.ping(), true);

  const qr = await store.createQr({ label: 'Front Desk', serial: 'TPF-0001' }, 'admin@example.com');
  assert.equal(qr.status, 'unassigned');
  assert.equal(qr.destination_url, null);

  // First-scan activation succeeds when unassigned
  const activated = await store.activateByCode(
    qr.code,
    'https://example.com/reviews',
    'Front Desk Updated',
    'admin@example.com'
  );
  assert.equal(activated.status, 'active');
  assert.equal(activated.destination_url, 'https://example.com/reviews');

  // Re-activating via public activation path is rejected (Decision 0005)
  await assert.rejects(
    store.activateByCode(qr.code, 'https://evil.example.com', undefined, 'admin@example.com'),
    /already activated/i
  );

  // Editing destination in admin updates mapping and appends audit trail
  await store.updateQr(qr.id, { destinationUrl: 'https://example.com/menu' }, 'admin@example.com');
  const detail = await store.getDetail(qr.id);
  assert.ok(detail);
  assert.equal(detail.qr.destination_url, 'https://example.com/menu');
  assert.equal(detail.changes.length, 2);
  assert.equal(detail.changes[0]?.old_url, 'https://example.com/reviews');
  assert.equal(detail.changes[0]?.new_url, 'https://example.com/menu');

  // Record scans and verify daily aggregation
  await store.recordScan(qr.id);
  await store.recordScan(qr.id);
  const afterScan = await store.getDetail(qr.id);
  assert.equal(afterScan?.qr.scan_count, 2);
  assert.equal(afterScan?.analytics.today, 2);

  // Export portable backup
  const backup = await store.exportBackup();
  assert.equal(backup.schemaVersion, '0001_init');
  assert.equal(backup.tables.qr_links.length, 1);
  assert.equal(backup.tables.qr_daily_stats.length, 1);
  assert.equal(backup.tables.qr_changes.length, 2);

  // Disable and re-enable
  const disabled = await store.updateStatus(qr.id, 'disabled', 'admin@example.com');
  assert.equal(disabled.status, 'disabled');
  const reenabled = await store.updateStatus(qr.id, 'active', 'admin@example.com');
  assert.equal(reenabled.status, 'active');
});

test('Web Crypto auth supports first-run claim, PBKDF2 ADMIN_PASSWORD_HASH, and rate limiting', async () => {
  const auth = new AdminAuthManager({});
  assert.equal(auth.isConfigured(), false);

  const claimed = await auth.claimAdmin('owner@tapify.test', 'StrongPass123!');
  assert.equal(auth.isConfigured(), true);
  assert.ok(await auth.verifyToken(claimed.token));

  await assert.rejects(
    auth.claimAdmin('other@tapify.test', 'AnotherPass123!'),
    /already configured/i
  );

  assert.equal((await auth.verifyLogin('owner@tapify.test', 'WrongPass!')).ok, false);
  const loggedIn = await auth.verifyLogin('owner@tapify.test', 'StrongPass123!');
  assert.equal(loggedIn.ok, true);
  assert.ok(loggedIn.token);

  // Pre-hashed ADMIN_PASSWORD_HASH (Cloudflare Worker secret format)
  const hash = await hashPasswordPbkdf2('WorkerSecret2026!');
  const envAuth = new AdminAuthManager({
    ADMIN_EMAIL: 'ops@tapify.test',
    ADMIN_PASSWORD_HASH: hash,
    AUTH_SECRET: 'super-long-worker-signing-secret-1234',
  });
  assert.equal(envAuth.isConfigured(), true);
  assert.equal((await envAuth.verifyLogin('ops@tapify.test', 'WorkerSecret2026!')).ok, true);
  assert.equal((await envAuth.verifyLogin('ops@tapify.test', 'BadPass!')).ok, false);

  // Rate limiting trips after 10 failures
  for (let i = 0; i < 10; i++) {
    auth.recordFailedAttempt('127.0.0.1');
  }
  assert.equal(auth.checkRateLimit('127.0.0.1').allowed, false);
});

test('HTTP /health, /q/:code 302 no-store, and authenticated /api/admin/backup.json', async () => {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager({});
  const app = createTapifyApp(store, auth);
  app.use((_req, res) => {
    const code = typeof res.locals.spaStatusCode === 'number' ? res.locals.spaStatusCode : 200;
    res.status(code).send('<html>SPA</html>');
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    // Health endpoint
    const healthRes = await fetch(`${base}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { ok: boolean; storage: string };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.storage, 'memory');

    // Active card -> 302 + no-store
    const activeRes = await fetch(`${base}/q/K8R4N2`, { redirect: 'manual' });
    assert.equal(activeRes.status, 302);
    assert.equal(activeRes.headers.get('location'), 'https://g.page/r/sharma-dental/review');
    assert.equal(activeRes.headers.get('cache-control'), 'no-store, no-cache, must-revalidate');
    assert.equal(activeRes.headers.get('pragma'), 'no-cache');

    // Unassigned card -> 302 to /activate/7K2M9Q
    const unassignedRes = await fetch(`${base}/q/7K2M9Q`, { redirect: 'manual' });
    assert.equal(unassignedRes.status, 302);
    assert.equal(unassignedRes.headers.get('location'), '/activate/7K2M9Q');
    assert.equal(unassignedRes.headers.get('cache-control'), 'no-store, no-cache, must-revalidate');

    // Disabled & unknown fallbacks
    assert.equal((await fetch(`${base}/q/B4C7F8`, { redirect: 'manual' })).status, 410);
    assert.equal((await fetch(`${base}/q/ZZZZZZ`, { redirect: 'manual' })).status, 404);

    // Backup endpoint rejects unauthenticated requests, succeeds when authenticated
    assert.equal((await fetch(`${base}/api/admin/backup.json`)).status, 401);
    const { token } = await auth.claimAdmin('owner@tapify.test', 'BackupPass2026!');
    const backupRes = await fetch(`${base}/api/admin/backup.json`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(backupRes.status, 200);
    const backupJson = (await backupRes.json()) as {
      schemaVersion: string;
      tables: { qr_links: unknown[] };
    };
    assert.equal(backupJson.schemaVersion, '0001_init');
    assert.equal(backupJson.tables.qr_links.length, 7);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Unauthenticated first-scan activation maps unassigned QR once, redirects immediately, and locks future edits to admin', async () => {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager({});
  const app = createTapifyApp(store, auth);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Reject non-HTTPS / dangerous URLs before activation
    const badUrlRes = await fetch(`${base}/api/activate/7K2M9Q`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destinationUrl: 'javascript:alert(1)' }),
    });
    assert.equal(badUrlRes.status, 400);

    // 2. Unauthenticated first-scan activation succeeds on unassigned QR code (7K2M9Q)
    const activateRes = await fetch(`${base}/api/activate/7K2M9Q`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        destinationUrl: 'https://example.com/customer-review',
        label: '   ',
      }),
    });
    assert.equal(activateRes.status, 200);
    const activateJson = (await activateRes.json()) as {
      qr: { code: string; status: string; destination_url: string; label: string | null };
      redirectUrl: string;
    };
    assert.equal(activateJson.qr.code, '7K2M9Q');
    assert.equal(activateJson.qr.status, 'active');
    assert.equal(activateJson.qr.destination_url, 'https://example.com/customer-review');
    // Blank optional label preserves the pre-printed batch label
    assert.equal(activateJson.qr.label, 'Batch #1 — Unassigned Card 07');

    // Audit trail records self-service first-scan attribution
    const record = await store.getByCode('7K2M9Q');
    assert.ok(record);
    const detail = await store.getDetail(record.id);
    assert.equal(detail?.changes[0]?.changed_by, 'first-scan');

    // 3. Next scan immediately redirects with 302 + Cache-Control: no-store
    const scanRes = await fetch(`${base}/q/7K2M9Q`, { redirect: 'manual' });
    assert.equal(scanRes.status, 302);
    assert.equal(scanRes.headers.get('location'), 'https://example.com/customer-review');
    assert.equal(scanRes.headers.get('cache-control'), 'no-store, no-cache, must-revalidate');

    // 4. Repeat public activation on active card is blocked (409 Conflict) and leaves destination intact
    const repeatRes = await fetch(`${base}/api/activate/7K2M9Q`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destinationUrl: 'https://evil.example.com' }),
    });
    assert.equal(repeatRes.status, 409);
    assert.equal((await store.getByCode('7K2M9Q'))?.destination_url, 'https://example.com/customer-review');

    // 5. Disabled card cannot be activated publicly (409 Conflict)
    const disabledRes = await fetch(`${base}/api/activate/B4C7F8`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destinationUrl: 'https://example.com/hijack' }),
    });
    assert.equal(disabledRes.status, 409);

    // 6. Admin endpoints remain strictly protected behind authentication
    const adminEditRes = await fetch(`${base}/api/admin/qr/${record.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destinationUrl: 'https://example.com/unauthorized' }),
    });
    assert.equal(adminEditRes.status, 401);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
