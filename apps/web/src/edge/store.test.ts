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
  assert.equal(backup.schemaVersion, '0005_qr_deletions');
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
    assert.equal(backupJson.schemaVersion, '0005_qr_deletions');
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
    // Blank optional label keeps card name clean while preserving its batch membership
    assert.equal(activateJson.qr.label, null);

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

test('Hosted profile mode activates without login, redirects /q to /p, renders OG tags, and stays admin-only after activation', async () => {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager({});
  const app = createTapifyApp(store, auth);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  // A near-limit data URL that is larger than Express's old 100kb JSON cap.
  const avatarBytes = Buffer.alloc(200_000, 0x41);
  for (const [index, byte] of [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].entries()) {
    avatarBytes[index] = byte;
  }
  const avatarDataUrl = `data:image/png;base64,${avatarBytes.toString('base64')}`;

  const profile = {
    displayName: 'Kora Coffee Roasters',
    headline: 'Specialty roasters & single-origin coffee',
    bio: 'DUMBO, Brooklyn. Open daily 7am-6pm.',
    avatarDataUrl,
    links: [
      { kind: 'google_review', label: 'Leave a review', url: 'https://g.page/r/kora/review' },
      { kind: 'instagram', label: 'Instagram', url: 'https://instagram.com/koracoffee' },
      { kind: 'whatsapp', label: 'WhatsApp', url: '+1 555 123 4567' },
      { kind: 'email', label: 'Email us', url: 'hello@koracoffee.test' },
    ],
  };

  try {
    // Invalid input is rejected before activation.
    const invalidRes = await fetch(`${base}/api/activate/9M4P2X`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'profile', profile: { displayName: '', links: [] } }),
    });
    assert.equal(invalidRes.status, 400);

    // Unauthenticated first scan can activate a profile page.
    const activateRes = await fetch(`${base}/api/activate/9M4P2X`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'profile', label: 'Kora Coffee', profile }),
    });
    assert.equal(activateRes.status, 200);
    const activated = (await activateRes.json()) as {
      qr: { code: string; status: string; destination_type: string };
      destinationType: string;
      profileUrl: string;
    };
    assert.equal(activated.qr.status, 'active');
    assert.equal(activated.qr.destination_type, 'profile');
    assert.equal(activated.destinationType, 'profile');
    assert.ok(activated.profileUrl.endsWith('/p/9M4P2X'));

    // HEAD probes resolve without counting a scan.
    const headScan = await fetch(`${base}/q/9M4P2X`, { method: 'HEAD', redirect: 'manual' });
    assert.equal(headScan.status, 302);
    assert.equal(headScan.headers.get('location'), '/p/9M4P2X');
    assert.equal((await store.getByCode('9M4P2X'))?.scan_count, 0);
    const headPage = await fetch(`${base}/p/9M4P2X`, { method: 'HEAD' });
    assert.equal(headPage.status, 200);
    assert.equal(headPage.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal((await headPage.text()).length, 0);

    // The printed route redirects to the canonical profile page and counts the scan.
    const scanRes = await fetch(`${base}/q/9M4P2X`, { redirect: 'manual' });
    assert.equal(scanRes.status, 302);
    assert.equal(scanRes.headers.get('location'), '/p/9M4P2X');
    assert.equal(scanRes.headers.get('cache-control'), 'no-store, no-cache, must-revalidate');

    const profileRes = await fetch(`${base}/p/9M4P2X`);
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.headers.get('cache-control'), 'no-store, no-cache, must-revalidate');
    assert.equal(profileRes.headers.get('x-content-type-options'), 'nosniff');
    const html = await profileRes.text();
    assert.match(html, /<meta property="og:title" content="Kora Coffee Roasters · Tapify">/);
    assert.match(html, /<meta property="og:description"/);
    assert.match(html, /https:\/\/instagram\.com\/koracoffee/);
    assert.match(html, /https:\/\/wa\.me\/15551234567/);
    assert.match(html, /mailto:hello@koracoffee\.test/);

    // Direct profile views do not inflate scan counts.
    const record = await store.getByCode('9M4P2X');
    assert.ok(record);
    assert.equal(record.scan_count, 1);
    await fetch(`${base}/p/9M4P2X`);
    assert.equal((await store.getByCode('9M4P2X'))?.scan_count, 1);

    // Avatar bytes are served from D1.
    const avatarRes = await fetch(`${base}/p/9M4P2X/avatar`);
    assert.equal(avatarRes.status, 200);
    assert.equal(avatarRes.headers.get('content-type'), 'image/png');
    assert.equal(avatarRes.headers.get('cache-control'), 'public, max-age=300');
    assert.equal(avatarRes.headers.get('x-content-type-options'), 'nosniff');
    assert.ok((await avatarRes.arrayBuffer()).byteLength > 0);

    // Public re-activation is blocked after the first scan.
    const repeatRes = await fetch(`${base}/api/activate/9M4P2X`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'profile', profile }),
    });
    assert.equal(repeatRes.status, 409);

    // Only the admin can edit after activation.
    const clientWrite = await fetch(`${base}/api/client/qr/${record.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'Hijacked' }),
    });
    assert.equal(clientWrite.status, 401);

    // Admin can switch the same card back to redirect and then to profile.
    const { token } = await auth.claimAdmin('profile-mode@tapify.test', 'ProfilePass2026!');
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
    const toRedirect = await fetch(`${base}/api/admin/qr/${record.id}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ mode: 'redirect', destinationUrl: 'https://example.com/kora-menu' }),
    });
    assert.equal(toRedirect.status, 200);
    const redirectDetail = (await toRedirect.json()) as {
      qr: { destination_type: string; destination_url: string };
    };
    assert.equal(redirectDetail.qr.destination_type, 'redirect');
    assert.equal(redirectDetail.qr.destination_url, 'https://example.com/kora-menu');
    const redirectScan = await fetch(`${base}/q/9M4P2X`, { redirect: 'manual' });
    assert.equal(redirectScan.headers.get('location'), 'https://example.com/kora-menu');

    const backToProfile = await fetch(`${base}/api/admin/qr/${record.id}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ mode: 'profile', profile }),
    });
    assert.equal(backToProfile.status, 200);
    const profileDetail = (await backToProfile.json()) as {
      qr: { destination_type: string };
      profile: { display_name: string; links: unknown[] } | null;
    };
    assert.equal(profileDetail.qr.destination_type, 'profile');
    assert.equal(profileDetail.profile?.display_name, 'Kora Coffee Roasters');
    assert.equal(profileDetail.profile?.links.length, 4);

    // A label-only edit must not silently switch the card back to redirect mode.
    const labelOnly = await fetch(`${base}/api/admin/qr/${record.id}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ label: 'Kora Coffee Roasters' }),
    });
    assert.equal(labelOnly.status, 200);
    const labelOnlyDetail = (await labelOnly.json()) as { qr: { destination_type: string } };
    assert.equal(labelOnlyDetail.qr.destination_type, 'profile');

    // Disabled profile pages return 410 instead of leaking content.
    const disabled = await fetch(`${base}/api/admin/qr/${record.id}/status`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'disabled' }),
    });
    assert.equal(disabled.status, 200);
    assert.equal((await fetch(`${base}/p/9M4P2X`)).status, 410);

    // Reset must clear the previous owner's content before a new first scan.
    const reset = await fetch(`${base}/api/admin/qr/${record.id}/status`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'unassigned' }),
    });
    assert.equal(reset.status, 200);
    assert.equal((await fetch(`${base}/p/9M4P2X`)).status, 404);
    assert.equal((await fetch(`${base}/p/9M4P2X/avatar`)).status, 404);

    const secondProfile = {
      displayName: 'Second Owner',
      links: [{ kind: 'website', label: 'New site', url: 'https://second.example.com' }],
    };
    const reactivate = await fetch(`${base}/api/activate/9M4P2X`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'profile', profile: secondProfile }),
    });
    assert.equal(reactivate.status, 200);
    const secondSaved = await store.getProfileByCode('9M4P2X');
    assert.ok(secondSaved);
    assert.equal(secondSaved.display_name, 'Second Owner');
    assert.equal(secondSaved.links.length, 1);
    assert.equal(secondSaved.has_avatar, false);
    assert.equal((await fetch(`${base}/p/9M4P2X/avatar`)).status, 404);

    // A reset card activated as a redirect also drops the old profile.
    const resetAgain = await fetch(`${base}/api/admin/qr/${record.id}/status`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'unassigned' }),
    });
    assert.equal(resetAgain.status, 200);
    const redirectActivate = await fetch(`${base}/api/activate/9M4P2X`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'redirect', destinationUrl: 'https://example.com/fresh' }),
    });
    assert.equal(redirectActivate.status, 200);
    const freshDetail = await store.getDetail(record.id);
    assert.equal(freshDetail?.qr.destination_type, 'redirect');
    assert.equal(freshDetail?.profile, null);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Concurrent first scans cannot both activate the same profile card', async () => {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager({});
  const app = createTapifyApp(store, auth);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  const body = JSON.stringify({
    mode: 'profile',
    label: 'Race winner',
    profile: {
      displayName: 'Race winner',
      links: [{ kind: 'website', label: 'Website', url: 'https://example.com' }],
    },
  });

  try {
    const [first, second] = await Promise.all([
      fetch(`${base}/api/activate/7K2M9Q`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      }),
      fetch(`${base}/api/activate/7K2M9Q`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      }),
    ]);

    assert.deepEqual([first.status, second.status].sort(), [200, 409]);
    const record = await store.getByCode('7K2M9Q');
    assert.ok(record);
    assert.equal(record.status, 'active');
    assert.equal(record.destination_type, 'profile');
    const profile = await store.getProfileByCode('7K2M9Q');
    assert.ok(profile);
    assert.equal(profile.links.length, 1);
    assert.equal(profile.display_name, 'Race winner');
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Admin can permanently delete a QR with its profile and keep an audit snapshot', async () => {
  const store = new TapifyStore({ seed: true });
  const auth = new AdminAuthManager({});
  const app = createTapifyApp(store, auth);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    const record = await store.getByCode('7K2M9Q');
    assert.ok(record);
    await store.saveProfile(
      record.id,
      {
        displayName: 'Delete Me',
        headline: null,
        bio: null,
        avatar: null,
        links: [
          {
            kind: 'website',
            label: 'Website',
            url: 'https://example.com/delete-me',
            position: 0,
            visible: true,
          },
        ],
      },
      'seed'
    );
    await store.recordScan(record.id);

    const unauthenticated = await fetch(`${base}/api/admin/qr/${record.id}`, {
      method: 'DELETE',
    });
    assert.equal(unauthenticated.status, 401);

    const { token } = await auth.claimAdmin('delete@tapify.test', 'DeletePass2026!');
    const unconfirmedRes = await fetch(`${base}/api/admin/qr/${record.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(unconfirmedRes.status, 400);

    const deletedRes = await fetch(`${base}/api/admin/qr/${record.id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ confirmCode: '7K2M9Q' }),
    });
    assert.equal(deletedRes.status, 200);
    const deleted = (await deletedRes.json()) as { deleted: boolean; code: string };
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.code, '7K2M9Q');

    assert.equal(await store.getById(record.id), null);
    assert.equal(await store.getByCode('7K2M9Q'), null);
    assert.equal(await store.getProfileByQrId(record.id), null);

    const backup = await store.exportBackup();
    assert.equal(backup.schemaVersion, '0005_qr_deletions');
    assert.equal(backup.tables.qr_links.length, 6);
    assert.equal(backup.tables.qr_deletions.length, 1);
    const audit = backup.tables.qr_deletions[0];
    assert.equal(audit?.code, '7K2M9Q');
    assert.equal(audit?.deleted_by, 'delete@tapify.test');
    assert.match(audit?.snapshot ?? '', /Delete Me/);
    assert.equal(
      backup.tables.qr_daily_stats.filter((stat) => stat.qr_id === record.id).length,
      0
    );
    assert.equal(
      backup.tables.profiles.filter((profile) => profile.qr_id === record.id).length,
      0
    );

    const repeat = await fetch(`${base}/api/admin/qr/${record.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(repeat.status, 404);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Client portal enforces strict tenant isolation, blocks QR creation, supports discretionary request approvals, and revokes suspended logins', async () => {
  const store = new TapifyStore({ seed: true });
  const hash = await hashPasswordPbkdf2('MainAdmin2026!');
  const auth = new AdminAuthManager({
    ADMIN_EMAIL: 'boss@tapify.test',
    ADMIN_PASSWORD_HASH: hash,
    AUTH_SECRET: 'client-portal-test-secret-key-9999',
  });
  const app = createTapifyApp(store, auth);
  const server = app.listen(0);
  const address = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Main admin signs in
    const adminLoginRes = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'boss@tapify.test',
        password: 'MainAdmin2026!',
        expectedRole: 'admin',
      }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminAuth = (await adminLoginRes.json()) as { token: string; role: string };
    assert.equal(adminAuth.role, 'admin');

    // 2. Admin creates Client A with 2 generated QR codes and Client B with 1 generated QR code
    const createARes = await fetch(`${base}/api/admin/clients`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({
        name: 'Sharma Dental',
        email: 'sharma@dental.test',
        password: 'ClientPassA2026!',
        initialGenerateCount: 2,
        serialPrefix: 'SHARMA',
      }),
    });
    assert.equal(createARes.status, 201);
    const createdA = (await createARes.json()) as {
      client: { id: number; name: string; qr_count: number };
      assignedQrs: Array<{ id: number; code: string; owner_client_id: number }>;
    };
    assert.equal(createdA.client.qr_count, 2);
    assert.equal(createdA.assignedQrs.length, 2);

    const createBRes = await fetch(`${base}/api/admin/clients`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({
        name: 'Velvet Bakery',
        email: 'velvet@bakery.test',
        password: 'ClientPassB2026!',
        initialGenerateCount: 1,
        serialPrefix: 'VELV',
      }),
    });
    assert.equal(createBRes.status, 201);
    const createdB = (await createBRes.json()) as {
      client: { id: number };
      assignedQrs: Array<{ id: number }>;
    };

    // 3. Client A logs in on the unified /api/auth/login endpoint, explicitly as a client
    const clientLoginRes = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'sharma@dental.test',
        password: 'ClientPassA2026!',
        expectedRole: 'client',
      }),
    });
    assert.equal(clientLoginRes.status, 200);
    const clientAuth = (await clientLoginRes.json()) as {
      token: string;
      role: string;
      clientId: number;
      clientName: string;
    };
    assert.equal(clientAuth.role, 'client');
    assert.equal(clientAuth.clientId, createdA.client.id);
    assert.equal(clientAuth.clientName, 'Sharma Dental');

    // Typing an account into the wrong sign-in screen is rejected without a token.
    const adminOnClientLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'boss@tapify.test',
        password: 'MainAdmin2026!',
        expectedRole: 'client',
      }),
    });
    assert.equal(adminOnClientLogin.status, 403);
    assert.deepEqual(await adminOnClientLogin.json(), {
      error: 'This is the workspace admin account. Use the admin sign-in.',
    });

    const clientOnAdminLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'sharma@dental.test',
        password: 'ClientPassA2026!',
        expectedRole: 'admin',
      }),
    });
    assert.equal(clientOnAdminLogin.status, 403);
    assert.deepEqual(await clientOnAdminLogin.json(), {
      error: 'This is a client portal account. Use the client portal sign-in.',
    });

    // 4. Client A cannot access ANY admin endpoint or generate QR codes (403 Forbidden)
    const forbiddenCreate = await fetch(`${base}/api/admin/qr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientAuth.token}`,
      },
      body: JSON.stringify({ label: 'Illegal QR' }),
    });
    assert.equal(forbiddenCreate.status, 403);

    const forbiddenBulk = await fetch(`${base}/api/admin/qr/bulk`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientAuth.token}`,
      },
      body: JSON.stringify({ count: 5 }),
    });
    assert.equal(forbiddenBulk.status, 403);

    // 5. Client A sees ONLY their 2 assigned QR codes (never seeded Admin QRs or Client B's QRs)
    const listARes = await fetch(`${base}/api/client/qr`, {
      headers: { Authorization: `Bearer ${clientAuth.token}` },
    });
    assert.equal(listARes.status, 200);
    const listA = (await listARes.json()) as { items: Array<{ id: number; owner_client_id: number }> };
    assert.equal(listA.items.length, 2);
    assert.equal(
      listA.items.every((q) => q.owner_client_id === createdA.client.id),
      true
    );

    // 6. Client A cannot edit an activated card; Client B's card stays hidden
    const ownQrId = createdA.assignedQrs[0]!.id;
    const ownEditRes = await fetch(`${base}/api/client/qr/${ownQrId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientAuth.token}`,
      },
      body: JSON.stringify({
        label: 'Front Desk Review Stand',
        destinationUrl: 'https://g.page/r/sharma-dental/review',
      }),
    });
    assert.equal(ownEditRes.status, 403);

    const ownStatusRes = await fetch(`${base}/api/client/qr/${ownQrId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientAuth.token}`,
      },
      body: JSON.stringify({ status: 'disabled' }),
    });
    assert.equal(ownStatusRes.status, 403);

    const crossTenantEdit = await fetch(`${base}/api/client/qr/${createdB.assignedQrs[0]!.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientAuth.token}`,
      },
      body: JSON.stringify({ destinationUrl: 'https://evil.example.com' }),
    });
    assert.equal(crossTenantEdit.status, 404);

    // 7. Client A requests 15 more QR codes -> Admin approves at discretion with 4 QR codes
    const reqRes = await fetch(`${base}/api/client/requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientAuth.token}`,
      },
      body: JSON.stringify({ requestedCount: 15, note: 'Expanding to 3 new chairs' }),
    });
    assert.equal(reqRes.status, 201);
    const createdReq = (await reqRes.json()) as {
      request: { id: number; requested_count: number; status: string };
    };
    assert.equal(createdReq.request.requested_count, 15);
    assert.equal(createdReq.request.status, 'pending');

    const approveRes = await fetch(`${base}/api/admin/requests/${createdReq.request.id}/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({
        action: 'approve',
        approvedCount: 4,
        fulfillMode: 'generate',
        adminNote: 'Granted 4 cards for now',
      }),
    });
    assert.equal(approveRes.status, 200);
    const approved = (await approveRes.json()) as {
      request: { status: string; approved_count: number };
      assignedQrs: Array<{ id: number }>;
    };
    assert.equal(approved.request.status, 'approved');
    assert.equal(approved.request.approved_count, 4);
    assert.equal(approved.assignedQrs.length, 4);

    // Duplicate review returns 409 Conflict
    const repeatReview = await fetch(`${base}/api/admin/requests/${createdReq.request.id}/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({ action: 'approve', approvedCount: 2 }),
    });
    assert.equal(repeatReview.status, 409);

    // Client A now sees 2 + 4 = 6 assigned QR codes
    const listAAfter = (await (
      await fetch(`${base}/api/client/qr`, {
        headers: { Authorization: `Bearer ${clientAuth.token}` },
      })
    ).json()) as { items: Array<{ id: number }> };
    assert.equal(listAAfter.items.length, 6);

    // 8. Admin suspends Client A -> existing token is immediately revoked & re-login returns 403
    const suspendRes = await fetch(`${base}/api/admin/clients/${createdA.client.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({ status: 'disabled' }),
    });
    assert.equal(suspendRes.status, 200);

    const revokedTokenRes = await fetch(`${base}/api/client/qr`, {
      headers: { Authorization: `Bearer ${clientAuth.token}` },
    });
    assert.equal(revokedTokenRes.status, 403);

    const suspendedLoginRes = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'sharma@dental.test', password: 'ClientPassA2026!' }),
    });
    assert.equal(suspendedLoginRes.status, 403);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Bulk QR generation links cards via shared batch_id & batch_name with no redundant serial', async () => {
  const store = new TapifyStore();

  const generated = await store.createBulk({
    count: 4,
    batchName: 'Summer Salon Run',
  });

  assert.equal(generated.length, 4);
  const sharedBatchId = generated[0]!.batch_id;
  assert.ok(sharedBatchId && sharedBatchId.startsWith('BCH-'), 'Expected BCH- batch ID');

  for (const qr of generated) {
    assert.equal(qr.batch_id, sharedBatchId);
    assert.equal(qr.batch_name, 'Summer Salon Run');
    assert.equal(qr.serial, null);
    assert.equal(qr.label, null);
    assert.equal(qr.status, 'unassigned');
  }

  // Search by batch ID or batch name returns exactly the 4 batch items
  const byBatchId = await store.listLinks({ q: sharedBatchId });
  assert.equal(byBatchId.length, 4);

  const byBatchName = await store.listLinks({ q: 'Summer Salon' });
  assert.equal(byBatchName.length, 4);

  // Assign the entire batch to a newly created client account (mirroring drag-and-drop)
  const client = await store.createClient({
    name: 'Maya Salon',
    email: 'maya@salon.test',
    passwordHash: 'pbkdf2$100000$salt$hash',
  });

  const assigned = await store.assignQrsToClient(
    client.id,
    generated.map((q) => q.id)
  );
  assert.equal(assigned.length, 4);
  assert.equal(
    assigned.every((q) => q.owner_client_id === client.id && q.batch_id === sharedBatchId),
    true
  );

  const clientQrs = await store.listLinks({ ownerClientId: client.id });
  assert.equal(clientQrs.length, 4);
});


