# Tapify — Product

**Tapify is a QR redirect bridge and admin dashboard for physical cards.**

One printed code always opens `https://<domain>/q/CODE`. The dashboard decides where that code
currently sends people. The destination can change; the printed address never does.

## Product truth

- The QR encodes the redirect URL, never the destination.
- The redirect is always `302 Found` with `Cache-Control: no-store`.
- One QR = one destination. Cards are manufactured inactive (`unassigned`).
- A card is never deleted. It is disabled, because a printed card exists in the physical world.
- After activation, edits happen only in the dashboard. The public scan route never shows an edit form.
- Stack: React + TypeScript + Vite on Cloudflare Workers + D1. Do not introduce another database.

## People

- **Owner / admin** — a small business owner or agency that buys cards, prints them, hands them to
  clients, and checks scans. Works on desktop at a desk and on a phone while standing next to a card.
- **Client** — a business that receives a batch of cards and can edit its own destinations, view
  scans, and request more cards. Strictly isolated from other clients.

## Jobs

1. Create one QR or a bulk batch, download print-ready SVGs/PNGs, and print cards.
2. Activate an unassigned card by scanning it, or assign destinations in bulk.
3. Change a destination without reprinting the card.
4. Check whether cards are working: scans today, last 7 days, lifetime, last scan.
5. Hand cards to a client, review client requests, and keep each client's portal isolated.

## Data shown

Cards: code (6 characters), label, destination URL, status, scans, last scan, batch, owning client,
created date, destination-change history.

Analytics: total scans, scans today, 7 days, 30 days, daily series (14 days), last scan.

## Out of scope

Card design studio, PDF/PNG card-sheet generation, physical inventory, NFC writing, customer profile
pages with multiple links, reseller accounts, payments.

## Voice

Plain, specific, quiet. Say "card", "destination", "scan", "client". Do not say "seamless",
"unlock", "supercharge", "empower", or "welcome back". No emoji. Sentence case everywhere.
