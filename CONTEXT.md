# Tapify — Current Context

**Last updated:** 2026-12-02
**Status:** redirect bridge, dashboard, client portal and hosted profile pages implemented
**Repository:** `Dittomao/tapify` (public source; proprietary licence)

## What we are building

A **QR redirect bridge** with an admin dashboard and an optional hosted profile page.

1. The admin creates a QR code (one at a time or in bulk).
2. The QR encodes a permanent URL: `https://<domain>/q/<code>`.
3. The QR is printed on a physical card by the owner, outside this dashboard.
4. On first scan, the QR opens a public activation page. The first scanner chooses one destination type: a redirect URL or a hosted profile page, and activates the card.
5. Every later scan returns a **302** redirect: either to the configured destination URL, or to `/p/<code>` for a profile card.
6. After activation, only the admin can edit the destination or profile from `/admin`. The printed QR never changes.

## The one-sentence model

The QR is a street address. The dashboard is the forwarding address book. The destination can change; the address never does.

## Current decisions

| Decision | Choice |
|---|---|
| Hosting | Cloudflare Workers |
| Database | Cloudflare D1 (SQLite) |
| Why not Supabase | Free projects can pause; D1 is enough for ~2,000 rows and has no project pausing |
| Dashboard | React + TypeScript + Vite |
| Redirect status | **302 Found**, never 301 |
| Caching | `Cache-Control: no-store` |
| Mapping | One QR = one active destination type: redirect URL or hosted profile page |
| Activation | First scan → public setup (redirect or profile) → active |
| Profile pages | Hosted at `/p/<code>` with avatar, name, bio and up to 12 links; server-rendered OG previews |
| Profile edits | Admin only after activation; clients are read-only |
| Later edits | Only `/admin`, never through the public scan route |
| Deletion | Admin-only permanent delete with typed code confirmation and a `qr_deletions` audit snapshot; disabling remains the default |
| QR generation | Dashboard generates SVG/PNG; single + bulk |
| Analytics | Total scans, last scan, daily counts per QR |
| NFC | Deferred; the same redirect URL will work later |
| Test domain | Subdomain first; do not print cards until the final domain is chosen |
| Physical cards | Owner handles design, printing, quantities and inventory |

## Explicitly out of scope

- Card design studio
- PDF/PNG card sheet generation
- Physical inventory or manufacturing statuses
- NFC writing / diagnostics
- Reseller accounts and rewards
- Online payments

These can return later as separate features. Do not add them without a new decision record.

## Open questions

1. Final domain name (short, permanent, owned by the owner).
2. Expected scans per day (free-tier sizing).
3. Whether a branded one-button landing page is ever needed; redirect cards use a direct 302, profile cards use `/p/<code>`.
4. Whether bulk destination assignment by CSV is needed after printing.
5. Whether per-link click analytics should be added later.

## Next tasks

1. Apply pending D1 migrations (automatic on production deploys) and verify the new schema.
2. Deploy the Worker with `/p/*` in `run_worker_first` and verify OG previews on a test subdomain.
3. Print one physical test card and verify redirect, profile and first-scan setup end to end.
4. Decide the final domain before printing production cards.
5. Consider per-link analytics only after the profile feature is live.

## Source-of-truth documents

- [Product scope](docs/product/SCOPE.md)
- [Roadmap](docs/product/ROADMAP.md)
- [System architecture](docs/architecture/SYSTEM.md)
- [Data model](docs/architecture/DATA_MODEL.md)
- [Operations](docs/architecture/OPERATIONS.md)
- [Decision records](docs/decisions/)
- [Video analysis](docs/research/video/VIDEO_ANALYSIS.md)
- [Cleaned transcript](docs/research/video/TRANSCRIPT_EN.md)
- [APK report](docs/research/apk/APK_REPORT.md)
