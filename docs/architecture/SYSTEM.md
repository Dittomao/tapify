# System Architecture

## Overview

```text
                    ┌──────────────────────────┐
                    │  React dashboard (/admin) │
                    └─────────────┬────────────┘
                                  │ fetch /api/*
                                  v
┌──────────────┐       ┌──────────────────────────┐       ┌──────────────┐
│ Printed card │──────>│  Cloudflare Worker       │──────>│  Destination │
│ QR /q/CODE   │       │  /q/:code → D1 lookup    │  302  │  Google / IG │
└──────────────┘       └─────────────┬────────────┘       └──────────────┘
                                      │
                                      v
                            ┌──────────────────────┐
                            │  D1 (SQLite)         │
                            │  qr_links            │
                            │  profiles            │
                            │  profile_links       │
                            │  qr_daily_stats      │
                            │  qr_changes          │
                            │  qr_deletions        │
                            └──────────────────────┘
```

One Cloudflare Worker serves:

- the React dashboard (static assets),
- the admin API (`/api/*`),
- the public redirect (`/q/:code`),
- the hosted profile page and avatar (`/p/:code`, `/p/:code/avatar`),
- the first-scan activation page.

Keeping the dashboard and API on the same origin avoids cross-domain cookie problems.

## Redirect path

1. Request: `GET /q/7K2M9Q`.
2. Validate the code format.
3. Query D1: `SELECT destination_url, destination_type, status FROM qr_links WHERE code = ?`.
4. If `active`, `destination_type = 'redirect'` and the URL is valid:
   - increment counters asynchronously,
   - return `302` with `Location: <destination>`,
   - set `Cache-Control: no-store, no-cache, must-revalidate`.
5. If `active` and `destination_type = 'profile'`: increment counters and return `302` with `Location: /p/7K2M9Q`.
6. If `unassigned`: redirect to `/activate/7K2M9Q` (or render the activation page).
7. If `disabled` or unknown: render a friendly fallback page.

**Never use 301.** A 301 is cached by browsers and phones; the edit would not take effect.

## Hosted profile path

1. Request: `GET /p/7K2M9Q`.
2. Look up the QR and require `status = active` and `destination_type = 'profile'`.
3. Load `profiles` and ordered `profile_links`.
4. Render HTML on the server with Open Graph/Twitter tags, the profile card list and social icons.
5. `GET /p/7K2M9Q/avatar` serves the stored image (or the bundled default when none is set).
6. Direct profile views are not counted; the scan is counted on `/q/7K2M9Q`.

## Dashboard path

- `/login` — admin login (first-run setup claims the admin account).
- `/portal/login` — client portal login (accounts are created by the admin).
- `/admin` — overview and QR list.
- `/admin/qr/new` — create one QR.
- `/admin/qr/bulk` — create many.
- `/admin/qr/:id` — edit redirect or profile content, analytics, download, disable.
- `/activate/:code` — first-scan setup (open to the first scanner; redirect or profile).

## Auth

- One admin account, plus client accounts created from the admin dashboard.
- Admin credentials come from a Worker secret or the first-run claim; client password hashes are stored in D1 using PBKDF2-SHA256.
- Sign-in issues a signed Bearer token carrying the role (and `clientId` for clients). The dashboard keeps it in memory, not in web storage.
- Admin and client routes check the role on every API call; a client token cannot reach `/api/admin/*`.
- The admin and client sign-in screens are separate (`/login` and `/portal/login`), and the login endpoint rejects an account used on the wrong screen.
- Rate-limit login attempts.
- The public scan route never exposes edit controls after activation.

## QR generation

- QR content is always `PUBLIC_BASE_URL + "/q/" + code`.
- Error correction: Q or H.
- Margin: at least 4 modules.
- Output: SVG for print, PNG for preview.
- The QR never contains the destination URL.

## Analytics

- `qr_links.scan_count` and `last_scan_at` for totals.
- `qr_daily_stats` for one row per QR per day.
- Increment with `ctx.waitUntil()` or a batched write so the redirect is not delayed.
- Do not store raw IP addresses. Optional country/device metadata must be aggregate-only.

## Why Cloudflare instead of Supabase

- D1 is SQLite and easily handles ~2,000 rows.
- Workers run at the edge and are a natural fit for redirects.
- No free-project pausing.
- One platform for hosting, API, redirect and database.
- Data is portable: export SQLite and move to a VPS if needed.

Supabase remains an option only if the product later becomes a complex multi-user SaaS with file uploads and roles. That is not this phase.
