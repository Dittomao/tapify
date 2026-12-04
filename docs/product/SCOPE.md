# Product Scope

## The product

Tapify is a **QR redirect bridge** for physical cards.

A printed QR code always opens:

```
https://<domain>/q/<code>
```

The server looks up `<code>` in D1, finds the current destination, and returns a **302** redirect. The destination can be changed in the dashboard at any time. The QR itself never changes.

## In scope

### QR creation

- Create one QR at a time.
- Create many QRs in bulk.
- Generate a unique code per QR.
- Generate a printable QR image as **SVG** and **PNG**.
- Download a CSV manifest with code, serial, label, URL, destination and status.

### Redirect bridge

- `GET /q/:code` looks up the code and redirects.
- `302 Found` + `Cache-Control: no-store` (never 301).
- Unassigned QR → activation page.
- Active redirect QR → destination URL.
- Active profile QR → hosted profile page at `/p/<code>`.
- Disabled QR → friendly inactive page.
- Unknown code → not-found page.

### Hosted profile page

- A QR can use a hosted profile page instead of one external URL.
- Profile content: optional picture, display name, optional headline, optional bio.
- Up to 12 links, ordered: Instagram, YouTube, TikTok, X, Facebook, Google review, WhatsApp, email, website, phone and custom links.
- Links are normalized to safe `https:`, `mailto:` or `tel:` URLs.
- `/p/<code>` is server-rendered with Open Graph and Twitter metadata for link previews.
- A bundled default avatar and preview image are used when no picture is uploaded.
- Link cards and social icons are shown on the page; Tapify branding sits in the footer.
- Scans are counted on `/q/<code>`, never on direct `/p/<code>` views.

### Admin dashboard

- Single admin login.
- Search by code, serial or label.
- Create, edit, disable and re-enable QR codes.
- Change the destination in real time.
- Switch a card between redirect and profile mode.
- Edit profile content and upload/replace the profile picture.
- Copy the redirect URL.
- Download the QR image.

### First-scan activation

- An unassigned QR opens a neutral "not active yet" page.
- Setup is open to the first scanner; no login or password is required.
- The scanner chooses one mode: redirect URL or hosted profile page.
- Submitting activates the card; later scans use the selected mode.
- After activation, the public route never shows an edit form.
- Later edits happen only in `/admin`; client portal logins are read-only.

### Bulk generation

- Generate a chosen number of unassigned codes.
- Download a ZIP of SVGs/PNGs and a CSV manifest.
- Activate each card by scanning, or assign destinations in bulk later.

### NFC setup guide

- A public `/guides/nfc` page explains how to read and write an NTAG213 tag with the third-party NFC Tools app.
- A tag contains one direct URL record. It does not use the Tapify `/q/<code>` redirect.
- Tapify does not write, track, disable or update NFC tags.
- The guide is linked from first-scan setup, card creation, card detail, bulk generation and the dashboard.

### Analytics

- Total scans per QR.
- Last scan time.
- Scans today / last 7 days / last 30 days.
- Daily chart.
- Change history for destinations.

## Out of scope (for now)

- Card design studio
- PDF/PNG card sheet generation
- Physical inventory
- Manufacturing statuses
- NFC writing, tag provisioning and diagnostics inside Tapify; the public guide only explains how to use NFC Tools
- Reseller accounts and rewards
- Online payments
- Per-link click analytics (only QR scans are counted)

## Product rules

1. One QR = one active destination type: a redirect URL or a hosted profile page.
2. The QR always encodes the redirect URL, never the final destination.
3. A QR should be disabled rather than deleted. The administrator may permanently delete a card after typing its code; this removes its profile/analytics and records an audit snapshot. Disabling is the safer option for printed cards.
4. First-scan activation is open to whoever scans an unassigned card.
5. After activation, only the admin can edit; client portal logins are read-only.
6. The final domain must be chosen before printing physical cards.
7. Test on a subdomain; do not print test-domain cards unless that subdomain will stay alive forever.
