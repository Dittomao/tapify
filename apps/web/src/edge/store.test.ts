import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { TapifyStore } from './store';
import { AdminAuthManager } from './auth';
import { createTapifyApp } from './api';

test('store enforces one destination per QR, audit trail, and no-delete status flow', () => {
  const store = new TapifyStore({ seed: false });
  const qr = store.createQr({ label: 'Front Desk', serial: 'TPF-0001' }, 'admin@example.com');
  assert.equal(qr.status, 'unassigned');
  assert.equal(qr.destination_url, null);

  // First-scan activation succeeds when unassigned
  const activated = store.activateByCode(
    qr.code,
    'https://example.com/reviews',
    'Front Desk Updated',
    'admin@example.com'
  );
  assert.equal(activated.status, 'active');
  assert.equal(activated.destination_url, 'https://example.com/reviews');

  // Re-activating via public activation path is rejected (Decision 0005)
  assert.throws(() => {
    store.activateByCode(qr.code, 'https://evil.example.com', undefined, 'admin@example.com');
  }, /already activated/i);

  // Editing destination in admin updates mapping and appends audit trail
  store.updateQr(qr.id, { destinationUrl: 'https://example.com/menu' }, 'admin@example.com');
  const detail = store.getDetail(qr.id);
  assert.ok(detail);
  assert.equal(detail.qr.destination_url, 'https://example.com/menu');
  assert.equal(detail.changes.length, 2);
  assert.equal(detail.changes[0]?.old_url, 'https://example.com/reviews');
  assert.equal(detail.changes[0]?.new_url, 'https://example.com/menu');

  // Record scans and verify daily aggregation
  store.recordScan(qr.id);
  store.recordScan(qr.id);
  const afterScan = store.getDetail(qr.id);
  assert.equal(afterScan?.qr.scan_count, 2);
  assert.equal(afterScan?.analytics.today, 2);

  // Disable and re-enable
  const disabled = store.updateStatus(qr.id, 'disabled', 'admin@example.com');
  assert.equal(disabled.status, 'disabled');
  const reenabled = store.updateStatus(qr.id, 'active', 'admin@example.com');
  assert.equal(reenabled.status, 'active');
});

test('auth manager supports one-time first-run claim, scrypt verification, and rate limiting', () => {
  const auth = new AdminAuthManager({});
  assert.equal(auth.isConfigured(), false);

  const claimed = auth.claimAdmin('owner@tapify.test', 'StrongPass123!');
  assert.equal(auth.isConfigured(), true);
  assert.ok(auth.verifyToken(claimed.token));

  // Second claim attempt fails
  assert.throws(() => auth.claimAdmin('other@tapify.test', 'AnotherPass123!'), /already configured/i);

  // Login works with correct credentials and rejects wrong password
  assert.equal(auth.verifyLogin('owner@tapify.test', 'WrongPass!').ok, false);
  const loggedIn = auth.verifyLogin('owner@tapify.test', 'StrongPass123!');
  assert.equal(loggedIn.ok, true);
  assert.ok(loggedIn.token);

  // Rate limiting trips after 10 failures
  for (let i = 0; i < 10; i++) {
    auth.recordFailedAttempt('127.0.0.1');
  }
  assert.equal(auth.checkRateLimit('127.0.0.1').allowed, false);
});

test('HTTP /q/:code returns 302 + no-store for active, /activate/:code for unassigned, and blocks unauthenticated admin API', async () => {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager({});
  const app = createTapifyApp(store, auth);
  // Fallback handler for SPA routes in test server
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

    // Disabled card -> 410 neutral fallback
    const disabledRes = await fetch(`${base}/q/B4C7F8`, { redirect: 'manual' });
    assert.equal(disabledRes.status, 410);

    // Unknown card -> 404 neutral fallback
    const missingRes = await fetch(`${base}/q/ZZZZZZ`, { redirect: 'manual' });
    assert.equal(missingRes.status, 404);

    // Admin API rejects unauthenticated requests
    const unauthRes = await fetch(`${base}/api/admin/overview`);
    assert.equal(unauthRes.status, 401);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
