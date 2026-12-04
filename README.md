# Tapify

**Tapify is a QR redirect bridge and admin dashboard.** One printed QR code points to a permanent Tapify URL. The dashboard decides where that URL currently sends the visitor. Change the destination anytime without reprinting the card.

```
QR / card  ->  tapify domain /q/CODE  ->  D1 lookup  ->  302  ->  destination URL or /p/CODE
```

## Current status

The application is implemented: React dashboard, Express local preview, Cloudflare Worker + D1 production path, redirect bridge, hosted profile pages, client portal and analytics. Use `pnpm dev` for the local preview and `pnpm check` before opening a PR.

- **In scope:** QR creation (single + bulk), QR image download, redirect bridge, admin login, destination mapping, hosted profile pages, first-scan activation, per-QR analytics.
- **Out of scope for now:** card design, printing/PDF, physical inventory, NFC writing, reseller program, per-link analytics.
- **Hosting decision:** Cloudflare Workers + D1 (not Supabase).
- **Redirect rule:** always **302 + `Cache-Control: no-store`**, never 301.
- **Mapping rule:** one QR = one active destination type (redirect URL or hosted profile page). The printed QR never changes.

Read [`CONTEXT.md`](CONTEXT.md) first. It is the one-page memory for every new machine or coding agent.

## Stack

| Layer | Choice |
|---|---|
| Hosting / API / redirect | Cloudflare Workers |
| Database | Cloudflare D1 (SQLite) |
| Dashboard | React + TypeScript + Vite |
| Styling | Tailwind CSS |
| QR images | `qrcode` library, SVG + PNG |
| Auth | Single admin login + signed session |
| Analytics | D1 totals + daily counters |

## Repository map

| Path | Purpose |
|---|---|
| `CONTEXT.md` | Current product state, decisions, open questions, next tasks |
| `AGENTS.md` | Rules every coding agent must follow |
| `CONTRIBUTING.md` | Branch, commit, PR and migration rules |
| `docs/product/` | Scope and roadmap |
| `docs/architecture/` | System, data model, operations |
| `docs/decisions/` | Architecture decision records (ADRs) |
| `docs/research/` | Video analysis, transcript, OCR, APK report, evidence |
| `apps/web/` | Dashboard and edge worker (to be scaffolded) |
| `packages/core/` | Shared domain logic (to be scaffolded) |
| `packages/qr/` | QR generation (to be scaffolded) |
| `migrations/` | D1 SQL migrations, append-only |
| `scripts/` | Checks, backups, exports |
| `tests/` | Unit and integration tests |

## Quick start

The application scaffold is not built yet. The context check runs now:

```bash
corepack pnpm install
corepack pnpm check
```

If `corepack enable` works on your machine, plain `pnpm install` and `pnpm check` are equivalent.

When the app scaffold lands, this section will add:

```bash
pnpm dev
pnpm db:migrate:local
```

## Documentation

- [Product scope](docs/product/SCOPE.md)
- [Roadmap](docs/product/ROADMAP.md)
- [System architecture](docs/architecture/SYSTEM.md)
- [Data model](docs/architecture/DATA_MODEL.md)
- [Operations](docs/architecture/OPERATIONS.md)
- [Video analysis](docs/research/video/VIDEO_ANALYSIS.md)
- [Cleaned transcript](docs/research/video/TRANSCRIPT_EN.md)
- [APK report](docs/research/apk/APK_REPORT.md)

## License

Public source, proprietary licence. The repository is visible for transparency and review; reuse is not permitted without permission. See [`LICENSE`](LICENSE) and [`SECURITY.md`](SECURITY.md).
