# 0005 — First-scan activation, dashboard-only edits

**Status:** accepted
**Date:** 2026-11-28

## Context

The owner wants to scan a newly manufactured QR, enter the admin password, set the destination, and activate it. After that, changes should happen only from the dashboard.

A bare global password on a public page is risky. Anyone who finds an unactivated card could attempt to brute-force it.

## Decision

First scan of an `unassigned` QR:

1. Show a neutral “This card is not active yet” page.
2. Offer an **Admin login** action.
3. After login, show the destination form.
4. Submit → validate URL → set `status = active`, `destination_url`, `activated_at`.
5. Show success with a test link.

After activation:

- `/q/<code>` returns the 302.
- `/activate/<code>` never shows the edit form; it redirects or shows “already active.”
- All edits happen in `/admin`.

## Consequences

- The admin stays logged in on their phone during a batch activation session.
- Login is rate-limited.
- A future per-card setup PIN can be added as an extra factor.
- The public scan route never becomes a public edit route.
