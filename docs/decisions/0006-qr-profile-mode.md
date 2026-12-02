# 0006 — Hosted profile page as a second destination type

**Status:** accepted
**Date:** 2026-12-02

## Context

The product started as a pure redirect bridge: one QR, one external URL (ADR 0003). The owner now wants a second way to use a card: instead of sending every scan to one external link, the card can open a small hosted profile page with an avatar, a name, a short bio and a list of links (Instagram, YouTube, Google review, WhatsApp, email, website, phone and similar).

The physical card is already printed, so the QR must keep encoding `/q/<code>` in both modes. Activation must stay open to the first person who scans an unassigned card; after activation, clients must not be able to edit the card or profile. Only the administrator can change the mode or content.

## Decision

A QR has exactly one **destination type**, stored in `qr_links.destination_type`:

- `redirect` — the existing behaviour. `/q/<code>` validates the destination URL and returns a 302 to it.
- `profile` — `/q/<code>` records the scan and returns a 302 to the canonical hosted page at `/p/<code>`.

The two modes are mutually exclusive. A QR never resolves both a redirect URL and a profile at the same time.

### Data

- `profiles` holds one profile per QR (`qr_id` unique): display name, optional headline, optional bio, optional avatar bytes and MIME type.
- `profile_links` holds ordered links for a profile with a `kind`, optional label, normalized URL, `position` and `visible`.
- The profile picture is optional. It is resized in the browser and stored as base64 in D1 (maximum 250 KB after client-side compression). A bundled SVG is used when no picture is set.
- `qr_changes.change_kind` distinguishes `destination` edits from `profile` edits; `detail` carries a short summary.

### Routing and previews

- `GET /p/<code>` is server-rendered HTML so Open Graph and Twitter metadata are present for link previews. It is the canonical shareable URL for a profile card.
- `GET /p/<code>/avatar` serves the stored avatar with a short public cache.
- `GET /p/<code>` returns 404 for an unknown code, an unassigned card, or a redirect-mode card, and 410 for a disabled card.
- Profile scans are counted on `/q/<code>` (the printed address). Direct `/p/<code>` views are not counted as scans.
- `/p/*` must be routed through the Worker before static assets (`run_worker_first`).

### Activation and editing

- First-scan activation on an unassigned card offers both modes: redirect or profile. No password is required. The public activation route can set a profile and activate the card once.
- Profile activation claims the card with a conditional update, so two concurrent first scans cannot both succeed. It also starts from a clean profile row; a card reset to `unassigned` never carries the previous owner's avatar or links into a new activation.
- Public activation of an already active or disabled card is rejected.
- After activation, `/api/client/qr/:id` and `/api/client/qr/:id/status` reject edits with 403. Client portals are read-only.
- The administrator can switch a card between redirect and profile in `/admin/qr/<id>`. Switching keeps the inactive configuration so it can be restored, but only the selected mode is served. Switching to redirect requires a valid HTTPS destination.
- Saving a profile on an unassigned card activates it.

### Validation

- Profile links are normalized server-side. Social, review and website links must be HTTPS; email and phone become `mailto:` and `tel:`; WhatsApp accepts a phone number or a `https://wa.me/...` link.
- At most 12 links per profile. Display name is required (80 characters); headline 120; bio 280; link labels 60.
- The default profile picture is `public/assets/profile-default-avatar.svg`; the default social preview image is `public/assets/profile-og.png`.

## Consequences

- ADR 0003's "one destination per QR" still holds at the routing level; the destination is now typed.
- A card can be repurposed from redirect to profile without reprinting.
- Profile edits are admin-only after the first scan, matching the existing edit policy.
- Link-click analytics are intentionally not collected in this version; only the scan on `/q/<code>` is counted.
- The client portal shows profile cards as `/p/<code>` and does not offer edit controls.
- CSV and backup exports expose the destination type; the CSV `destination_url` column contains the canonical profile URL for profile cards.
