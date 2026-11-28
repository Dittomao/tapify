# 0001 — Use Cloudflare Workers + D1

**Status:** accepted
**Date:** 2026-11-28

## Context

Tapify is a redirect bridge with a small admin dashboard. Expected scale: up to ~2,000 QR codes, with an unknown but modest number of scans per day. The owner wants to avoid recurring costs and avoid a free database that pauses.

Supabase provides Postgres, auth and storage, but a free project can pause after inactivity. For a product where printed cards must keep working, a paused database is unacceptable. Supabase would also require a separate host for the dashboard and redirect.

## Decision

Use **Cloudflare Workers + D1**:

- one Worker serves the dashboard, API and `/q/:code` redirect,
- D1 stores `qr_links`, `qr_daily_stats` and `qr_changes`,
- custom domain + SSL are provided by Cloudflare,
- the free tier is sufficient at this scale,
- SQLite data can be exported and moved to a VPS later.

## Consequences

- We build the admin login ourselves (one admin, signed session).
- We are Cloudflare-specific at the deployment layer, but the data is standard SQLite and portable.
- If scan volume grows beyond the free tier, a paid Workers plan is inexpensive.
- Do not introduce Supabase or another database without a new decision record.
