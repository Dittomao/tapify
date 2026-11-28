# Tapify — Current Context

**Last updated:** 2026-11-28
**Status:** context committed; application scaffold next
**Repository:** `Dittomao/tapify` (private)

## What we are building

A **QR redirect bridge** with an admin dashboard.

1. The admin creates a QR code (one at a time or in bulk).
2. The QR encodes a permanent URL: `https://<domain>/q/<code>`.
3. The QR is printed on a physical card by the owner, outside this dashboard.
4. On first scan, the QR opens an admin activation page. The admin logs in, sets the destination, and activates it.
5. Every later scan returns a **302** redirect to the configured destination.
6. The admin can edit the destination later from `/admin`. The printed QR never changes.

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
| Mapping | One QR = one destination URL |
| Activation | First scan → admin login → set destination → activate |
| Later edits | Only `/admin`, never through the public scan route |
| QR generation | Dashboard generates SVG/PNG; single + bulk |
| Analytics | Total scans, last scan, daily counts per QR |
| NFC | Deferred; the same redirect URL will work later |
| Test domain | Subdomain first; do not print cards until the final domain is chosen |
| Physical cards | Owner handles design, printing, quantities and inventory |

## Explicitly out of scope

- Card design studio
- PDF/PNG card sheet generation
- Physical inventory or manufacturing statuses
- Customer profile pages with multiple links
- NFC writing / diagnostics
- Reseller accounts and rewards
- Online payments

These can return later as separate features. Do not add them without a new decision record.

## Open questions

1. Final domain name (short, permanent, owned by the owner).
2. Expected scans per day (free-tier sizing).
3. Whether the first-scan activation uses a full admin login or a single long passphrase.
4. Whether a branded one-button landing page is ever needed; current default is direct 302.
5. Whether bulk destination assignment by CSV is needed after printing.

## Next tasks

1. Scaffold the React dashboard and Cloudflare Worker.
2. Implement `qr_links` + D1 migration and local database.
3. Implement `/q/:code` redirect with 302 + `no-store`.
4. Implement admin login and session.
5. Implement create/edit/disable QR and SVG/PNG download.
6. Implement bulk QR creation + ZIP/CSV.
7. Implement first-scan activation.
8. Implement scan counters and daily analytics.
9. Deploy to a test subdomain.
10. Print one physical test card and verify the whole loop.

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
