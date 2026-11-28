# Roadmap

## Phase 0 — Context and repository

- [x] Commit product research, decisions and data model.
- [x] Define agent/machine rules.
- [ ] Scaffold the application.

## Phase 1 — Redirect core

- [ ] Cloudflare Worker project.
- [ ] D1 database + `0001_init.sql`.
- [ ] `GET /q/:code` with 302 + `no-store`.
- [ ] Unassigned / active / disabled / unknown behavior.
- [ ] Unit tests for redirect status and URL validation.

**Exit test:** a local code redirects to a test URL, and changing the row changes the destination on the next request.

## Phase 2 — Dashboard and QR generation

- [ ] Admin login and session.
- [ ] QR list, search, create, edit, disable.
- [ ] QR SVG/PNG generation.
- [ ] Bulk creation and ZIP/CSV download.
- [ ] Copy redirect URL.

**Exit test:** create 10 codes, download the ZIP, scan one digitally, activate it, change the destination.

## Phase 3 — First-scan activation

- [ ] Neutral unassigned page.
- [ ] Admin login from the scan page.
- [ ] Destination form and Activate button.
- [ ] After activation, no edit form on the public route.
- [ ] Audit log for activation and changes.

**Exit test:** scan an unassigned code, log in, activate it, scan again, land on the destination.

## Phase 4 — Analytics

- [ ] Scan counters.
- [ ] Last scan time.
- [ ] Daily aggregates.
- [ ] Dashboard chart.
- [ ] CSV export.

## Phase 5 — Test domain and print pilot

- [ ] Deploy to a test subdomain.
- [ ] Test from cellular data on iPhone and Android.
- [ ] Print one physical card.
- [ ] Scan, change destination, scan again.
- [ ] Choose the final short domain.
- [ ] Print the first real batch.

## Later

- [ ] NFC copy link (same URL).
- [ ] Google Maps → review link helper.
- [ ] Branded one-button landing page.
- [ ] Bulk destination assignment by CSV.
- [ ] Reseller accounts.
