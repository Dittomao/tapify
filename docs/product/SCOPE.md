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
- Active QR → destination.
- Disabled QR → friendly inactive page.
- Unknown code → not-found page.

### Admin dashboard

- Single admin login.
- Search by code, serial or label.
- Create, edit, disable and re-enable QR codes.
- Change the destination in real time.
- Copy the redirect URL.
- Download the QR image.

### First-scan activation

- An unassigned QR opens a neutral "not active yet" page.
- The admin logs in.
- The admin sets the destination and presses **Activate QR code**.
- After activation, the scan route redirects and never shows the edit form.
- Later edits happen only in `/admin`.

### Bulk generation

- Generate a chosen number of unassigned codes.
- Download a ZIP of SVGs/PNGs and a CSV manifest.
- Activate each card by scanning, or assign destinations in bulk later.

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
- Customer profile pages with multiple links
- NFC writing and diagnostics
- Reseller accounts and rewards
- Online payments

## Product rules

1. One QR = one destination.
2. The QR always encodes the redirect URL, never the final destination.
3. A QR is never deleted; it is disabled.
4. The admin can edit after activation only through the dashboard.
5. The final domain must be chosen before printing physical cards.
6. Test on a subdomain; do not print test-domain cards unless that subdomain will stay alive forever.
