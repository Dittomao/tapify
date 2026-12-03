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
  <meta name="theme-color" content="#F2F2F7" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">
  <link rel="preload" href="/fonts/satoshi/Satoshi-Variable.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/tanker/Tanker-Regular.woff2" as="font" type="font/woff2" crossorigin>
  <style>
    @font-face { font-family: "Satoshi"; src: url("/fonts/satoshi/Satoshi-Variable.woff2") format("woff2"); font-weight: 300 900; font-style: normal; font-display: swap; }
    @font-face { font-family: "Tanker"; src: url("/fonts/tanker/Tanker-Regular.woff2") format("woff2"); font-weight: 400; font-style: normal; font-display: swap; }
    :root {
      color-scheme: light;
      --canvas: #F2F2F7;
      --surface: #FFFFFF;
      --raised: #F7F7FA;
      --active: #E5E5EA;
      --line: #D1D1D6;
      --line-strong: #C7C7CC;
      --ink: #000000;
      --muted: #545456;
      --faint: #6C6C70;
      --accent: #0F766E;
      --accent-soft: #D9F3EE;
      --accent-ink: #064E45;
      --focus: #0F766E;
      --avatar-shadow: 0 0 0 1px var(--line), 0 18px 38px -20px rgba(0, 0, 0, .45), 0 4px 12px -6px rgba(0, 0, 0, .14);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        color-scheme: dark;
        --canvas: #000000;
        --surface: #1C1C1E;
        --raised: #2C2C2E;
        --active: #3A3A3C;
        --line: #38383A;
        --line-strong: #48484A;
        --ink: #FFFFFF;
        --muted: #B0B0B8;
        --faint: #8E8E93;
        --accent: #5EEAD4;
        --accent-soft: #133B36;
        --accent-ink: #A7F3E8;
        --focus: #5EEAD4;
        --avatar-shadow: 0 0 0 1px var(--line), 0 20px 44px -20px rgba(0, 0, 0, .9), 0 4px 14px -6px rgba(0, 0, 0, .55);
      }
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100%; }
    html { -webkit-text-size-adjust: 100%; }
    body {
      min-height: 100dvh;
      background: var(--canvas);
      color: var(--ink);
      font-family: "Satoshi", "Segoe UI", system-ui, sans-serif;
      font-size: 15px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
      overflow-x: clip;
    }
    main {
      display: flex;
      flex-direction: column;
      width: 100%;
      max-width: 520px;
      min-height: 100dvh;
      margin: 0 auto;
      padding: calc(48px + env(safe-area-inset-top)) max(20px, env(safe-area-inset-right)) calc(28px + env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
    }
    .profile-head { display: flex; flex-direction: column; align-items: center; text-align: center; }
    .avatar {
      display: block;
      width: 108px;
      height: 108px;
      border: 4px solid #FFFFFF;
      border-radius: 50%;
      background: var(--accent-soft);
      object-fit: cover;
      box-shadow: var(--avatar-shadow);
      animation: fade-in 200ms cubic-bezier(.22, 1, .36, 1) backwards;
    }
    h1 {
      margin: 18px 0 0;
      font-size: 30px;
      line-height: 1.12;
      font-weight: 700;
      letter-spacing: -.02em;
      overflow-wrap: anywhere;
      text-wrap: balance;
      animation: fade-in 240ms cubic-bezier(.22, 1, .36, 1) 20ms backwards;
    }
    .headline {
      max-width: 390px;
      margin: 7px 0 0;
      color: var(--muted);
      font-size: 15px;
      line-height: 1.45;
      overflow-wrap: anywhere;
      text-wrap: balance;
      animation: fade-in 240ms cubic-bezier(.22, 1, .36, 1) 40ms backwards;
    }
    .bio {
      max-width: 390px;
      margin: 9px 0 0;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.55;
      white-space: pre-line;
      overflow-wrap: anywhere;
      text-wrap: pretty;
      animation: fade-in 240ms cubic-bezier(.22, 1, .36, 1) 60ms backwards;
    }
    .links {
      display: flex;
      flex-direction: column;
      margin-top: 30px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--surface);
      overflow: hidden;
    }
    .link-card {
      position: relative;
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 56px;
      padding: 8px 14px;
      color: var(--ink);
      text-decoration: none;
      -webkit-tap-highlight-color: transparent;
      transition: background-color 120ms ease, transform 160ms cubic-bezier(.22, 1, .36, 1);
      animation: row-in 200ms cubic-bezier(.22, 1, .36, 1) 100ms backwards;
    }
    .link-card:nth-child(1) { animation-delay: 0ms; }
    .link-card:nth-child(2) { animation-delay: 40ms; }
    .link-card:nth-child(3) { animation-delay: 80ms; }
    .link-card:nth-child(4) { animation-delay: 120ms; }
    .link-card:nth-child(5) { animation-delay: 160ms; }
    .link-card:nth-child(6) { animation-delay: 200ms; }
    .link-card:first-child { border-radius: 15px 15px 0 0; }
    .link-card:last-child { border-radius: 0 0 15px 15px; }
    .link-card:only-child { border-radius: 15px; }
    .link-card + .link-card::before {
      content: "";
      position: absolute;
      top: 0;
      left: 60px;
      right: 0;
      height: 1px;
      background: var(--line);
    }
    .link-card:hover { background: var(--raised); }
    .link-card:hover .chevron {
      border-color: var(--accent);
      transform: translateX(2px) rotate(45deg);
    }
    .link-card:active { background: var(--active); transform: scale(.985); transition-duration: 80ms; }
    .link-card:focus-visible {
      outline: 2px solid var(--focus);
      outline-offset: -2px;
      z-index: 1;
    }
    .link-icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: var(--accent-soft);
      color: var(--accent-ink);
    }
    .link-icon svg { display: block; width: 16px; height: 16px; }
    .link-label {
      flex: 1;
      min-width: 0;
      font-size: 15px;
      font-weight: 500;
      line-height: 1.35;
      overflow-wrap: anywhere;
    }
    .chevron {
      flex: none;
      width: 7px;
      height: 7px;
      margin-right: 2px;
      border-top: 1.5px solid var(--faint);
      border-right: 1.5px solid var(--faint);
      transform: rotate(45deg);
      transition: border-color 120ms ease, transform 120ms ease;
    }
    .socials {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
      margin-top: 20px;
    }
    .social {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 1px solid var(--line-strong);
      border-radius: 50%;
      background: var(--surface);
      color: var(--ink);
      text-decoration: none;
      -webkit-tap-highlight-color: transparent;
      transition: color 120ms ease, border-color 120ms ease, background-color 120ms ease, transform 160ms cubic-bezier(.22, 1, .36, 1);
    }
    .social:hover {
      color: var(--accent);
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .social:focus-visible {
      outline: 2px solid var(--focus);
      outline-offset: 2px;
      color: var(--accent);
      border-color: var(--accent);
    }
    .social:active { transform: scale(.985); transition-duration: 80ms; }
    .social svg { display: block; width: 18px; height: 18px; }
    .empty {
      margin: 30px 0 0;
      padding: 26px 20px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--surface);
      color: var(--muted);
      text-align: center;
      font-size: 14px;
      line-height: 1.5;
    }
    footer {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 5px;
      margin-top: auto;
      padding-top: 44px;
      color: var(--faint);
      font-size: 12px;
      line-height: 1.2;
    }
    .brand {
      color: var(--ink);
      font-family: "Tanker", "Satoshi", sans-serif;
      font-size: 14px;
      font-weight: 400;
      line-height: 1;
      letter-spacing: .01em;
    }
    @keyframes fade-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes row-in {
      from { opacity: 0; transform: translate3d(0, 8px, 0); }
      to { opacity: 1; transform: translate3d(0, 0, 0); }
    }
    @media (max-width: 420px) {
      main { padding-top: calc(32px + env(safe-area-inset-top)); }
      h1 { font-size: 28px; }
      .links { margin-top: 26px; }
      footer { padding-top: 36px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .avatar, h1, .headline, .bio, .link-card { animation: none; }
      .link-card, .chevron, .social { transition: none; }
      .link-card:active, .social:active { transform: none; }
      .link-card:hover .chevron { transform: rotate(45deg); }
    }
  </style>
</head>
<body>
  <main>
    <header class="profile-head">
      <img class="avatar" src="${escapeHtml(avatar)}" alt="${escapeHtml(profile.display_name)}" width="108" height="108">
      <h1>${escapeHtml(profile.display_name)}</h1>
      ${profile.headline ? `<p class="headline">${escapeHtml(profile.headline)}</p>` : ''}
      ${profile.bio ? `<p class="bio">${escapeHtml(profile.bio)}</p>` : ''}
    </header>
    ${
      cards.length > 0
        ? `<nav class="links" aria-label="Links">${cards
            .map(
              (link) => `<a class="link-card" href="${escapeHtml(safeHref(link.url))}"${externalAttrs(link.url)}>
                <span class="link-icon">${icon(link.kind)}</span>
                <span class="link-label">${escapeHtml(link.label ?? link.kind)}</span>
                <span class="chevron" aria-hidden="true"></span>
              </a>`
            )
            .join('')}</nav>`
        : '<p class="empty">This profile has no links yet.</p>'
    }
    ${
      socialLinks.length > 0
        ? `<nav class="socials" aria-label="Social profiles">${socialLinks
            .map(
              (link) => `<a class="social" href="${escapeHtml(safeHref(link.url))}"${externalAttrs(link.url)} aria-label="${escapeHtml(link.label ?? link.kind)}">${icon(link.kind)}</a>`
            )
            .join('')}</nav>`
        : ''
    }
    <footer>Powered by <span class="brand">Tapify</span></footer>
  </main>
</body>
</html>`;
}
