import type { ProfileLinkKind, ProfileSummary } from '@tapify/core';

const ICONS: Record<ProfileLinkKind, string> = {
  instagram:
    '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor"/>',
  youtube:
    '<rect x="2.5" y="5" width="19" height="14" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9.5 15.5 12 10 14.5Z" fill="currentColor"/>',
  tiktok:
    '<path d="M14 4v10.2a4.2 4.2 0 1 1-3.4-4.1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M14 4c.5 2.4 2 4 4.5 4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  x: '<path d="M5 4l14 16M19 4 5 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  facebook:
    '<path d="M14 21v-7h3l.5-3H14V9.2c0-.9.3-1.5 1.7-1.5H18V5.1c-.3 0-1.3-.1-2.4-.1-2.4 0-4.1 1.5-4.1 4.2V11H8.5v3h3v7Z" fill="currentColor"/>',
  google_review:
    '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  whatsapp:
    '<path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.8 8.7c.2-.4.5-.4.8-.4h.6c.2 0 .5 0 .6.5l.7 1.6c.1.3.1.5-.1.8l-.6.7c-.2.2-.2.4 0 .7.6 1 1.5 1.8 2.6 2.3.3.2.5.1.7-.1l.7-.8c.2-.2.4-.3.7-.2l1.7.8c.3.1.5.3.5.6 0 .4-.2 1.7-1 2.3-.6.5-1.4.7-2.4.4-2.8-.8-5.2-3-6.1-5.7-.3-.9-.2-1.8.2-2.4Z" fill="currentColor"/>',
  email:
    '<rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="2"/>',
  website:
    '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 12h17M12 3c2.2 2.5 3.4 5.5 3.4 9S14.2 18.5 12 21c-2.2-2.5-3.4-5.5-3.4-9S9.8 5.5 12 3Z" fill="none" stroke="currentColor" stroke-width="1.7"/>',
  phone:
    '<path d="M7 3.5h2.2l1.2 4.2-2 1.7a13 13 0 0 0 6.2 6.2l1.7-2 4.2 1.2V17c0 1.9-1.6 3.5-3.5 3.5A14.5 14.5 0 0 1 3.5 6C3.5 4.6 4.6 3.5 6 3.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  custom:
    '<path d="M10 13.5a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7l-1.6 1.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M14 10.5a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.6-1.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};

const SOCIAL: ProfileLinkKind[] = ['instagram', 'youtube', 'tiktok', 'x', 'facebook'];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function icon(kind: ProfileLinkKind): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[kind] ?? ICONS.custom}</svg>`;
}

function safeHref(url: string): string {
  return /^(https:\/\/|mailto:|tel:)/i.test(url) ? url : '#';
}

export function renderProfilePage(
  profile: ProfileSummary,
  options: {
    code: string;
    baseUrl: string;
    hasAvatar: boolean;
  }
): string {
  const base = options.baseUrl.replace(/\/+$/, '');
  const avatar = options.hasAvatar
    ? `${base}/p/${encodeURIComponent(options.code)}/avatar?v=${encodeURIComponent(profile.avatar_updated_at ?? profile.updated_at)}`
    : `${base}/assets/profile-default-avatar.svg`;
  const ogImage = options.hasAvatar ? avatar : `${base}/assets/profile-og.png`;
  const name = profile.display_name.replace(/\s+/g, ' ').trim();
  const title = `${name} · Tapify`;
  const description = (
    profile.headline?.trim() ||
    profile.bio?.trim() ||
    `Links and contact for ${name}.`
  ).replace(/\s+/g, ' ');
  const socialLinks = profile.links.filter((link) => SOCIAL.includes(link.kind));
  const cards = profile.links;
  const externalAttrs = (url: string) =>
    /^https?:/i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' https: data:; style-src 'unsafe-inline'; font-src 'self'; base-uri 'none'; form-action 'none'">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(`${base}/p/${encodeURIComponent(options.code)}`)}">
  <meta property="og:type" content="profile">
  <meta property="og:site_name" content="Tapify">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(`${base}/p/${encodeURIComponent(options.code)}`)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta property="og:image:alt" content="${escapeHtml(`${name} profile`)}">
  <meta name="twitter:card" content="${options.hasAvatar ? 'summary' : 'summary_large_image'}">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(ogImage)}">
  <meta name="theme-color" content="#f3efe4">
  <link rel="preload" href="/fonts/satoshi/Satoshi-Variable.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/tanker/Tanker-Regular.woff2" as="font" type="font/woff2" crossorigin>
  <style>
    @font-face { font-family: "Satoshi"; src: url("/fonts/satoshi/Satoshi-Variable.woff2") format("woff2"); font-weight: 300 900; font-style: normal; font-display: swap; }
    @font-face { font-family: "Tanker"; src: url("/fonts/tanker/Tanker-Regular.woff2") format("woff2"); font-weight: 400; font-style: normal; font-display: swap; }
    :root { color-scheme: light; --paper: #f3efe4; --surface: #ffffff; --ink: #171916; --muted: #62655e; --line: #e4ded0; --accent: #0f6b5c; --accent-soft: #e1f0eb; }
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100%; }
    body { min-height: 100dvh; background: var(--paper); color: var(--ink); font-family: "Satoshi", "Segoe UI", system-ui, sans-serif; font-size: 15px; line-height: 1.5; -webkit-font-smoothing: antialiased; }
    body::before, body::after { content: ""; position: fixed; z-index: -1; border: 1.5px solid rgba(15,107,92,.18); border-radius: 50%; pointer-events: none; }
    body::before { width: 420px; height: 420px; top: -210px; right: -150px; }
    body::after { width: 360px; height: 360px; bottom: -210px; left: -160px; }
    main { display: flex; flex-direction: column; width: 100%; max-width: 520px; min-height: 100dvh; margin: 0 auto; padding: calc(48px + env(safe-area-inset-top)) 20px calc(32px + env(safe-area-inset-bottom)); }
    .profile-head { display: flex; flex-direction: column; align-items: center; text-align: center; }
    .avatar { width: 104px; height: 104px; border-radius: 50%; object-fit: cover; border: 4px solid var(--surface); box-shadow: 0 0 0 1px var(--line); background: var(--accent-soft); }
    h1 { font-family: "Satoshi", sans-serif; font-size: 28px; line-height: 1.15; letter-spacing: -.025em; font-weight: 700; margin: 18px 0 0; overflow-wrap: anywhere; }
    .headline { max-width: 360px; margin: 8px 0 0; color: var(--muted); font-size: 15px; line-height: 1.5; }
    .bio { max-width: 380px; margin: 10px 0 0; color: var(--muted); font-size: 13px; line-height: 1.55; white-space: pre-line; }
    .links { display: flex; flex-direction: column; gap: 10px; margin-top: 28px; }
    .link-card { display: flex; align-items: center; gap: 12px; min-height: 62px; padding: 10px 14px; border: 1px solid var(--line); border-radius: 18px; background: var(--surface); color: var(--ink); text-decoration: none; transition: transform 160ms ease, border-color 160ms ease; }
    .link-card:hover { transform: translateY(-1px); border-color: #cfc8b8; }
    .link-card:focus-visible, .social:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .link-icon { display: grid; place-items: center; width: 38px; height: 38px; flex: none; border-radius: 12px; background: var(--accent-soft); color: var(--accent); }
    .link-icon svg { width: 20px; height: 20px; }
    .link-label { min-width: 0; flex: 1; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
    .chevron { flex: none; color: #9a958a; font-size: 18px; line-height: 1; }
    .socials { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; margin-top: 26px; }
    .social { display: grid; place-items: center; width: 44px; height: 44px; border: 1px solid var(--line); border-radius: 50%; background: var(--surface); color: var(--ink); text-decoration: none; }
    .social:hover { color: var(--accent); border-color: var(--accent); }
    .social svg { width: 18px; height: 18px; }
    .empty { margin-top: 28px; padding: 24px; border: 1px dashed #cfc8b8; border-radius: 18px; color: var(--muted); text-align: center; font-size: 14px; }
    footer { display: flex; justify-content: center; align-items: center; gap: 7px; margin-top: auto; padding-top: 48px; color: var(--muted); font-size: 11px; }
    .brand { font-family: "Tanker", "Satoshi", sans-serif; font-size: 13px; color: var(--ink); letter-spacing: .01em; }
    @media (max-width: 420px) { main { padding-top: calc(34px + env(safe-area-inset-top)); } h1 { font-size: 25px; } }
    @media (prefers-reduced-motion: reduce) { .link-card { transition: none; } }
  </style>
</head>
<body>
  <main>
    <header class="profile-head">
      <img class="avatar" src="${escapeHtml(avatar)}" alt="${escapeHtml(profile.display_name)}" width="104" height="104">
      <h1>${escapeHtml(profile.display_name)}</h1>
      ${profile.headline ? `<p class="headline">${escapeHtml(profile.headline)}</p>` : ''}
      ${profile.bio ? `<p class="bio">${escapeHtml(profile.bio)}</p>` : ''}
    </header>
    ${
      cards.length > 0
        ? `<div class="links">${cards
            .map(
              (link) => `<a class="link-card" href="${escapeHtml(safeHref(link.url))}"${externalAttrs(link.url)}>
                <span class="link-icon">${icon(link.kind)}</span>
                <span class="link-label">${escapeHtml(link.label ?? link.kind)}</span>
                <span class="chevron" aria-hidden="true">›</span>
              </a>`
            )
            .join('')}</div>`
        : '<p class="empty">This profile has no links yet.</p>'
    }
    ${
      socialLinks.length > 0
        ? `<div class="socials">${socialLinks
            .map(
              (link) => `<a class="social" href="${escapeHtml(safeHref(link.url))}"${externalAttrs(link.url)} aria-label="${escapeHtml(link.label ?? link.kind)}">${icon(link.kind)}</a>`
            )
            .join('')}</div>`
        : ''
    }
    <footer>Powered by <span class="brand">Tapify</span></footer>
  </main>
</body>
</html>`;
}
