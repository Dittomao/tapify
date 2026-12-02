import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRedirectUrl,
  canTransitionStatus,
  CODE_ALPHABET,
  collectCatalogFacets,
  escapeCsvCell,
  evaluateRedirect,
  extractClientGroup,
  extractDestinationHost,
  extractSerialPrefix,
  filterAndSortQrs,
  formatQrManifestCsv,
  formatSerial,
  generateCode,
  groupQrsByBatch,
  isTemporaryTestOrigin,
  isValidCode,
  MAX_PROFILE_LINKS,
  normalizeCode,
  normalizeProfileLink,
  NO_STORE_HEADERS,
  validateDestinationUrl,
  validateProfileInput,
} from './index';
import type { QrLink } from './types';

function makeLink(overrides: Partial<QrLink> = {}): QrLink {
  return {
    id: 1,
    code: '7K2M9Q',
    serial: 'TPF-0001',
    label: 'Sharma Dental — Front Desk',
    destination_url: 'https://g.page/r/sharma-dental/review',
    destination_type: 'redirect',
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

  const profileCsv = formatQrManifestCsv(
    [
      makeLink({
        code: 'PROF1',
        destination_url: null,
        destination_type: 'profile',
      }),
    ],
    'https://go.tapify.app/'
  );
  assert.ok(profileCsv.includes('https://go.tapify.app/p/PROF1'));
  assert.ok(profileCsv.includes('profile'));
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

test('catalog helpers extract client/domain/batch facets and filter/sort across any parameter', () => {
  const links: QrLink[] = [
    makeLink({
      id: 1,
      code: 'AAA111',
      serial: 'TPF-0001',
      label: 'Sharma Dental — Front Desk',
      destination_url: 'https://g.page/r/sharma-dental/review',
      scan_count: 140,
      last_scan_at: '2026-11-28T10:00:00.000Z',
    }),
    makeLink({
      id: 2,
      code: 'BBB222',
      serial: 'CAFE-0002',
      label: 'Kora Coffee — Table 4',
      destination_url: 'https://www.instagram.com/kora.coffee',
      scan_count: 25,
      last_scan_at: '2026-11-27T10:00:00.000Z',
    }),
    makeLink({
      id: 3,
      code: 'CCC333',
      serial: 'TPF-0003',
      label: 'Batch #1 — Unassigned Card 03',
      destination_url: null,
      status: 'unassigned',
      scan_count: 0,
      last_scan_at: null,
    }),
  ];

  assert.equal(extractDestinationHost(links[1]!.destination_url), 'instagram.com');
  assert.equal(extractSerialPrefix(links[1]!.serial), 'CAFE');
  assert.equal(extractClientGroup(links[0]!), 'Sharma Dental');
  assert.equal(extractClientGroup(links[2]!), null);

  const facets = collectCatalogFacets(links);
  assert.deepEqual(facets.clients.map((c) => c.value), ['Kora Coffee', 'Sharma Dental']);
  assert.deepEqual(facets.domains.map((d) => d.value), ['g.page', 'instagram.com']);
  assert.deepEqual(facets.batches, [
    { value: 'TPF', count: 2 },
    { value: 'CAFE', count: 1 },
  ]);

  assert.equal(filterAndSortQrs(links, { client: 'Sharma Dental' }).length, 1);
  assert.equal(filterAndSortQrs(links, { domain: 'instagram.com' })[0]?.code, 'BBB222');
  assert.equal(filterAndSortQrs(links, { batch: 'TPF' }).length, 2);
  assert.equal(filterAndSortQrs(links, { q: 'instagram' })[0]?.code, 'BBB222');
  assert.deepEqual(
    filterAndSortQrs(links, { sortBy: 'scans_desc' }).map((l) => l.code),
    ['AAA111', 'BBB222', 'CCC333']
  );
  assert.deepEqual(
    filterAndSortQrs(links, { sortBy: 'client_asc' }).map((l) => l.code),
    ['CCC333', 'BBB222', 'AAA111']
  );
});

test('batch grouping correlates bulk QR codes by batch_id, tracks owners, and supports batch search', () => {
  const links: QrLink[] = [
    makeLink({
      id: 10,
      code: 'B1CODE',
      serial: null,
      batch_id: 'BCH-4K9M',
      batch_name: 'Downtown Promo',
      label: null,
      status: 'unassigned',
      destination_url: null,
      scan_count: 0,
      owner_client_id: 2,
      owner_client_name: 'Maya Salon',
      created_at: '2026-11-30T10:00:00.000Z',
    }),
    makeLink({
      id: 11,
      code: 'B2CODE',
      serial: null,
      batch_id: 'BCH-4K9M',
      batch_name: 'Downtown Promo',
      label: null,
      status: 'active',
      destination_url: 'https://mayasalon.example.com',
      scan_count: 12,
      owner_client_id: 2,
      owner_client_name: 'Maya Salon',
      created_at: '2026-11-30T10:00:00.000Z',
    }),
    makeLink({
      id: 12,
      code: 'SINGLE',
      serial: null,
      batch_id: null,
      batch_name: null,
      label: 'Front Counter',
      status: 'active',
      scan_count: 5,
      created_at: '2026-11-29T10:00:00.000Z',
    }),
  ];

  const facets = collectCatalogFacets(links);
  assert.deepEqual(facets.batches, [
    { value: 'BCH-4K9M', count: 2, label: 'Downtown Promo (BCH-4K9M)' },
  ]);

  assert.equal(filterAndSortQrs(links, { batch: 'BCH-4K9M' }).length, 2);
  assert.equal(filterAndSortQrs(links, { q: 'downtown promo' }).length, 2);
  assert.equal(filterAndSortQrs(links, { q: 'BCH-4K9M' }).length, 2);
  assert.equal(filterAndSortQrs(links, { q: 'Maya Salon' }).length, 2);

  const groups = groupQrsByBatch(links);
  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.batchId, 'BCH-4K9M');
  assert.equal(groups[0]?.batchName, 'Downtown Promo');
  assert.equal(groups[0]?.totalCount, 2);
  assert.equal(groups[0]?.activeCount, 1);
  assert.equal(groups[0]?.unassignedCount, 1);
  assert.equal(groups[0]?.totalScans, 12);
  assert.equal(groups[0]?.ownerClientName, 'Maya Salon');
  assert.equal(groups[0]?.mixedOwners, false);

  assert.equal(groups[1]?.batchId, null);
  assert.equal(groups[1]?.batchName, 'Individual QR Cards');
  assert.equal(groups[1]?.totalCount, 1);

  const csv = formatQrManifestCsv(links, 'https://go.tapify.app');
  assert.ok(csv.includes('BCH-4K9M'));
  assert.ok(csv.includes('Downtown Promo'));
  assert.ok(csv.includes('Maya Salon'));
});

test('profile validation normalizes links, enforces limits, and rejects unsafe input', () => {
  const website = validateProfileInput({
    displayName: '  Kora Coffee  ',
    headline: '  Roasters  ',
    bio: '  Open daily  ',
    links: [{ kind: 'website', url: 'https://koracoffee.test' }],
  });
  assert.equal(website.valid, true);
  if (!website.valid) return;
  assert.equal(website.value.displayName, 'Kora Coffee');
  assert.equal(website.value.headline, 'Roasters');
  assert.equal(website.value.bio, 'Open daily');
  assert.equal(website.value.links[0]?.label, 'Website');
  assert.equal(website.value.links[0]?.position, 0);
  assert.equal(website.value.links[0]?.visible, true);

  const email = validateProfileInput({
    displayName: 'Kora',
    links: [{ kind: 'email', url: 'mailto:Hello@Kora.Test' }],
  });
  assert.equal(email.valid, true);
  if (email.valid) assert.equal(email.value.links[0]?.url, 'mailto:Hello@Kora.Test');

  const phone = validateProfileInput({
    displayName: 'Kora',
    links: [{ kind: 'phone', url: 'tel: +1 (555) 123-4567' }],
  });
  assert.equal(phone.valid, true);
  if (phone.valid) assert.equal(phone.value.links[0]?.url, 'tel:+15551234567');

  const whatsappNumber = validateProfileInput({
    displayName: 'Kora',
    links: [{ kind: 'whatsapp', url: '+1 555 123 4567' }],
  });
  assert.equal(whatsappNumber.valid, true);
  if (whatsappNumber.valid) {
    assert.equal(whatsappNumber.value.links[0]?.url, 'https://wa.me/15551234567');
  }

  const whatsappUrl = normalizeProfileLink('whatsapp', 'https://wa.me/15551234567');
  assert.equal(whatsappUrl.valid, true);
  if (whatsappUrl.valid) assert.equal(whatsappUrl.url, 'https://wa.me/15551234567');

  for (const unsafe of [
    'javascript:alert(1)',
    'data:text/html,hello',
    'file:///etc/passwd',
    'http://koracoffee.test',
    'ftp://koracoffee.test',
  ]) {
    const result = normalizeProfileLink('website', unsafe);
    assert.equal(result.valid, false, unsafe);
  }

  const unsafeInstagram = normalizeProfileLink('instagram', 'javascript:alert(1)');
  assert.equal(unsafeInstagram.valid, false);

  const missingName = validateProfileInput({
    displayName: '   ',
    links: [{ kind: 'website', url: 'https://example.com' }],
  });
  assert.equal(missingName.valid, false);

  const noLinks = validateProfileInput({ displayName: 'Kora', links: [] });
  assert.equal(noLinks.valid, false);

  const tooManyLinks = validateProfileInput({
    displayName: 'Kora',
    links: Array.from({ length: MAX_PROFILE_LINKS + 1 }, () => ({
      kind: 'website' as const,
      url: 'https://example.com',
    })),
  });
  assert.equal(tooManyLinks.valid, false);

  const invalidAvatar = validateProfileInput({
    displayName: 'Kora',
    avatarDataUrl: 'data:text/html;base64,PGgxPmhpPC9oMT4=',
    links: [{ kind: 'website', url: 'https://example.com' }],
  });
  assert.equal(invalidAvatar.valid, false);

  const oversizedAvatar = validateProfileInput({
    displayName: 'Kora',
    avatarDataUrl: `data:image/png;base64,${'A'.repeat(400_000)}`,
    links: [{ kind: 'website', url: 'https://example.com' }],
  });
  assert.equal(oversizedAvatar.valid, false);

  const tooLong = validateProfileInput({
    displayName: 'A'.repeat(81),
    headline: 'H'.repeat(121),
    bio: 'B'.repeat(281),
    links: [{ kind: 'website', label: 'L'.repeat(61), url: 'https://example.com' }],
  });
  assert.equal(tooLong.valid, false);
  if (!tooLong.valid) assert.ok(tooLong.errors.length >= 4);
});

test('catalog treats hosted profile cards as real destinations in search and filters', () => {
  const profile = makeLink({
    id: 30,
    code: 'PROF30',
    label: 'Kora Profile',
    destination_url: null,
    destination_type: 'profile',
    status: 'active',
  });
  const redirect = makeLink({ id: 31, code: 'REDIR1' });
  const unassigned = makeLink({
    id: 32,
    code: 'EMPTY1',
    destination_url: null,
    destination_type: 'redirect',
    status: 'unassigned',
  });
  const links = [profile, redirect, unassigned];

  const profileFacet = collectCatalogFacets(links).domains.find(
    (domain) => domain.value === '__profile__'
  );
  assert.equal(profileFacet?.count, 1);

  assert.deepEqual(
    filterAndSortQrs(links, { domain: '__profile__' }).map((link) => link.code),
    ['PROF30']
  );
  assert.deepEqual(
    filterAndSortQrs(links, { domain: '__none__' }).map((link) => link.code),
    ['EMPTY1']
  );
  assert.deepEqual(
    filterAndSortQrs(links, { q: 'profile page' }).map((link) => link.code),
    ['PROF30']
  );
  assert.deepEqual(
    filterAndSortQrs(links, { q: '/p/prof30' }).map((link) => link.code),
    ['PROF30']
  );
});
