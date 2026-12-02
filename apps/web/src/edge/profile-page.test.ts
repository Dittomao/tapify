import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProfileSummary } from '@tapify/core';
import { renderProfilePage } from './profile-page';

function makeProfile(overrides: Partial<ProfileSummary> = {}): ProfileSummary {
  return {
    id: 1,
    qr_id: 1,
    display_name: 'Kora Coffee Roasters',
    headline: 'Specialty roasters',
    bio: 'Open daily.',
    has_avatar: false,
    avatar_updated_at: null,
    links: [
      {
        id: 1,
        profile_id: 1,
        kind: 'website',
        label: 'Order online',
        url: 'https://koracoffee.test/order',
        position: 0,
        visible: true,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ],
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('profile page escapes user content and emits link-preview metadata', () => {
  const profile = makeProfile({
    display_name: '<script>alert("name")</script>',
    headline: 'Tom & "Jerry" <b>',
    bio: 'Line one\nLine two',
    links: [
      {
        id: 1,
        profile_id: 1,
        kind: 'website',
        label: '<img src=x onerror=alert(1)>',
        url: 'https://example.com/?a=1&b=2',
        position: 0,
        visible: true,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 2,
        profile_id: 1,
        kind: 'custom',
        label: 'Bad stored link',
        url: 'javascript:alert(1)',
        position: 1,
        visible: true,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ],
  });
  const html = renderProfilePage(profile, {
    code: '9M4P2X',
    baseUrl: 'https://go.tapify.app/',
    hasAvatar: false,
  });

  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('href="javascript:'));
  assert.ok(html.includes('href="#"'));
  assert.ok(html.includes('&lt;script&gt;alert'));
  assert.ok(html.includes('&lt;img src=x'));
  assert.ok(html.includes('Tom &amp; &quot;Jerry&quot;'));
  assert.ok(html.includes('<link rel="canonical" href="https://go.tapify.app/p/9M4P2X">'));
  assert.ok(html.includes('<meta property="og:url" content="https://go.tapify.app/p/9M4P2X">'));
  assert.ok(html.includes('<meta property="og:image" content="https://go.tapify.app/assets/profile-og.png">'));
  assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'));
  assert.ok(html.includes('https://example.com/?a=1&amp;b=2'));
  assert.ok(html.includes('Powered by <span class="brand">Tapify</span>'));
});

test('profile page uses the uploaded avatar for previews and renders social icons', () => {
  const profile = makeProfile({
    has_avatar: true,
    avatar_updated_at: '2026-12-02T10:00:00.000Z',
    links: [
      {
        id: 1,
        profile_id: 1,
        kind: 'instagram',
        label: 'Instagram',
        url: 'https://instagram.com/kora',
        position: 0,
        visible: true,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 2,
        profile_id: 1,
        kind: 'website',
        label: 'Website',
        url: 'https://koracoffee.test',
        position: 1,
        visible: true,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ],
  });
  const html = renderProfilePage(profile, {
    code: '9M4P2X',
    baseUrl: 'https://go.tapify.app',
    hasAvatar: true,
  });

  assert.ok(
    html.includes(
      'https://go.tapify.app/p/9M4P2X/avatar?v=2026-12-02T10%3A00%3A00.000Z'
    )
  );
  assert.ok(html.includes('<meta name="twitter:card" content="summary">'));
  assert.ok(html.includes('class="link-card"'));
  assert.ok(html.includes('class="social"'));
  assert.ok(html.includes('aria-label="Instagram"'));
});

test('profile page renders all twelve links without dropping any', () => {
  const links = Array.from({ length: 12 }, (_, index) => ({
    id: index + 1,
    profile_id: 1,
    kind: 'website' as const,
    label: `Link ${index + 1}`,
    url: `https://example.com/${index + 1}`,
    position: index,
    visible: true,
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
  }));
  const html = renderProfilePage(makeProfile({ links }), {
    code: '9M4P2X',
    baseUrl: 'https://go.tapify.app',
    hasAvatar: false,
  });

  for (let index = 1; index <= 12; index++) {
    assert.ok(html.includes(`Link ${index}<`));
  }
  assert.equal((html.match(/class="link-card"/g) ?? []).length, 12);
});
