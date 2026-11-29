import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRedirectUrl,
  canTransitionStatus,
  CODE_ALPHABET,
  escapeCsvCell,
  evaluateRedirect,
  formatQrManifestCsv,
  formatSerial,
  generateCode,
  isTemporaryTestOrigin,
  isValidCode,
  NO_STORE_HEADERS,
  normalizeCode,
  validateDestinationUrl,
} from './index';
import type { QrLink } from './types';

function makeLink(overrides: Partial<QrLink> = {}): QrLink {
  return {
    id: 1,
    code: '7K2M9Q',
    serial: 'TPF-0001',
    label: 'Sharma Dental — Front Desk',
    destination_url: 'https://g.page/r/sharma-dental/review',
    status: 'active',
    redirect_mode: 'direct',
    scan_count: 10,
    last_scan_at: '2026-11-28T05:00:00.000Z',
    created_at: '2026-11-15T05:00:00.000Z',
    activated_at: '2026-11-16T05:00:00.000Z',
    updated_at: '2026-11-28T05:00:00.000Z',
    ...overrides,
  };
}

test('code generation uses unambiguous alphabet and valid format', () => {
  const code = generateCode(6);
  assert.equal(code.length, 6);
  assert.equal(isValidCode(code), true);
  for (const ch of code) {
    assert.ok(CODE_ALPHABET.includes(ch), `Unexpected char ${ch}`);
  }
  assert.equal(normalizeCode('  7k2m9q '), '7K2M9Q');
  assert.equal(isValidCode('bad!code'), false);
  assert.equal(isValidCode('ab'), false);
  assert.equal(formatSerial('tpf', 12), 'TPF-0012');
});

test('destination URL validation enforces https:// only and blocks unsafe schemes', () => {
  assert.equal(validateDestinationUrl('https://example.com/menu').valid, true);
  assert.equal(validateDestinationUrl('https://instagram.com/kora.coffee?ref=card').valid, true);

  assert.equal(validateDestinationUrl('http://example.com').valid, false);
  assert.equal(validateDestinationUrl('javascript:alert(1)').valid, false);
  assert.equal(validateDestinationUrl('data:text/html,<script>alert(1)</script>').valid, false);
  assert.equal(validateDestinationUrl('file:///etc/passwd').valid, false);
  assert.equal(validateDestinationUrl('https://user:pass@example.com').valid, false);
  assert.equal(validateDestinationUrl('https://localhost').valid, false);
  assert.equal(validateDestinationUrl('').valid, false);
});

test('redirect evaluation returns 302 with no-store headers, never 301', () => {
  const active = makeLink();
  const res = evaluateRedirect(active, '7k2m9q');
  assert.equal(res.kind, 'redirect');
  assert.equal(res.status, 302);
  assert.equal(res.location, 'https://g.page/r/sharma-dental/review');
  assert.equal(res.headers['Cache-Control'], NO_STORE_HEADERS['Cache-Control']);
  assert.equal(res.headers.Pragma, 'no-cache');
  assert.equal(res.headers.Expires, '0');

  const unassigned = makeLink({ status: 'unassigned', destination_url: null });
  const unassignedRes = evaluateRedirect(unassigned, '7K2M9Q');
  assert.equal(unassignedRes.kind, 'activate');
  assert.equal(unassignedRes.status, 302);
  assert.equal(unassignedRes.location, '/activate/7K2M9Q');
  assert.equal(unassignedRes.headers['Cache-Control'], NO_STORE_HEADERS['Cache-Control']);

  const disabled = makeLink({ status: 'disabled' });
  const disabledRes = evaluateRedirect(disabled, '7K2M9Q');
  assert.equal(disabledRes.kind, 'disabled');
  assert.equal(disabledRes.status, 410);

  const missingRes = evaluateRedirect(null, 'XXXXXX');
  assert.equal(missingRes.kind, 'not_found');
  assert.equal(missingRes.status, 404);
});

test('status transitions require destination for active', () => {
  assert.equal(canTransitionStatus('unassigned', 'active', false).allowed, false);
  assert.equal(canTransitionStatus('unassigned', 'active', true).allowed, true);
  assert.equal(canTransitionStatus('active', 'disabled', true).allowed, true);
  assert.equal(canTransitionStatus('disabled', 'active', true).allowed, true);
  assert.equal(canTransitionStatus('active', 'unassigned', true).allowed, true);
});

test('buildRedirectUrl encodes redirect bridge path and CSV protects against formula injection', () => {
  assert.equal(buildRedirectUrl('https://go.tapify.app/', '7k2m9q'), 'https://go.tapify.app/q/7K2M9Q');
  assert.equal(escapeCsvCell('=HYPERLINK("https://evil.test")'), `"'=HYPERLINK(""https://evil.test"")"`);

  const csv = formatQrManifestCsv([makeLink({ label: 'Acme, Inc.' })], 'https://go.tapify.app');
  assert.ok(csv.includes('"Acme, Inc."'));
  assert.ok(csv.includes('https://go.tapify.app/q/7K2M9Q'));
});

test('isTemporaryTestOrigin flags workers.dev and local preview hosts while allowing custom domains', () => {
  assert.equal(isTemporaryTestOrigin('https://qr-test.mynewsub.workers.dev'), true);
  assert.equal(isTemporaryTestOrigin('https://tapify.pages.dev'), true);
  assert.equal(isTemporaryTestOrigin('https://ais-dev-abc.asia-northeast1.run.app'), true);
  assert.equal(isTemporaryTestOrigin('http://localhost:3000'), true);
  assert.equal(isTemporaryTestOrigin('http://127.0.0.1:8787'), true);
  assert.equal(isTemporaryTestOrigin(''), true);

  assert.equal(isTemporaryTestOrigin('https://qr.mybrand.com'), false);
  assert.equal(isTemporaryTestOrigin('https://tapify.co'), false);
});
