# Data Model

The database is **Cloudflare D1 (SQLite)**. Migrations are append-only: `migrations/0001_init.sql` through `migrations/0005_qr_deletions.sql`.

## `qr_links`

One row per printed QR code.

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER | Primary key |
| `code` | TEXT | Unique, short, random; used in `/q/<code>` |
| `serial` | TEXT | Optional human-friendly number for support |
| `label` | TEXT | E.g. “Sharma Dental — front desk” |
| `destination_url` | TEXT | Nullable until activation; kept when a card is in profile mode |
| `destination_type` | TEXT | `redirect` or `profile`; exactly one is active |
| `status` | TEXT | `unassigned`, `active`, `disabled` |
| `redirect_mode` | TEXT | Reserved legacy field; `direct` |
| `scan_count` | INTEGER | Total redirects from `/q/<code>` |
| `last_scan_at` | TEXT | ISO timestamp |
| `created_at` | TEXT | ISO timestamp |
| `activated_at` | TEXT | Nullable |
| `updated_at` | TEXT | ISO timestamp |

Indexes: unique `code`, unique `serial`, `status`, `last_scan_at`, `destination_type`.

## `profiles`

One hosted profile page per QR (at most one row per `qr_id`).

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER | Primary key |
| `qr_id` | INTEGER | Unique FK → `qr_links.id` |
| `display_name` | TEXT | Required, 80 characters |
| `headline` | TEXT | Optional, 120 characters |
| `bio` | TEXT | Optional, 280 characters |
| `avatar_data` | TEXT | Optional base64 image bytes |
| `avatar_mime` | TEXT | `image/png`, `image/jpeg` or `image/webp` |
| `created_at` | TEXT | ISO timestamp |
| `updated_at` | TEXT | ISO timestamp |

The avatar is compressed in the browser to a square of at most 512 px and 250 KB.

## `profile_links`

Ordered links shown on a hosted profile page.

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER | Primary key |
| `profile_id` | INTEGER | FK → `profiles.id` |
| `kind` | TEXT | `instagram`, `youtube`, `tiktok`, `x`, `facebook`, `google_review`, `whatsapp`, `email`, `website`, `phone`, `custom` |
| `label` | TEXT | Optional display label, 60 characters |
| `url` | TEXT | Normalized `https:`, `mailto:` or `tel:` URL |
| `position` | INTEGER | Sort order, 0-based |
| `visible` | INTEGER | `1` for visible; reserved for future hiding |
| `created_at` | TEXT | ISO timestamp |
| `updated_at` | TEXT | ISO timestamp |

Maximum 12 links per profile.

## `qr_daily_stats`

Daily aggregate, not one row per scan.

| Column | Type | Notes |
|---|---|---|
| `qr_id` | INTEGER | FK → `qr_links.id` |
| `day` | TEXT | `YYYY-MM-DD` |
| `scans` | INTEGER | Count for that day |

Primary key: `(qr_id, day)`.

## `qr_changes`

Audit trail for destination and profile changes.

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER | Primary key |
| `qr_id` | INTEGER | FK → `qr_links.id` |
| `old_url` | TEXT | Previous destination or profile path |
| `new_url` | TEXT | New destination or profile path |
| `changed_by` | TEXT | Admin identifier or `first-scan` |
| `changed_at` | TEXT | ISO timestamp |
| `change_kind` | TEXT | `destination` or `profile` |
| `detail` | TEXT | Optional summary, such as link count |

## `qr_deletions`

Portable audit record written immediately before an administrator permanently deletes a QR. The QR row itself is removed.

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER | Primary key |
| `qr_id` | INTEGER | Original QR id; no foreign key because the QR row is removed |
| `code` | TEXT | Deleted code |
| `serial` | TEXT | Original serial, if any |
| `label` | TEXT | Original label, if any |
| `snapshot` | TEXT | JSON snapshot of the QR and its profile |
| `deleted_by` | TEXT | Administrator identifier |
| `deleted_at` | TEXT | ISO timestamp |

Indexes: `code`, `deleted_at`.

## Status flow

```text
unassigned ──activate──> active ──disable──> disabled
     ^                       │                  │
     └──────── reset ────────┘                  │
                                                │
                     re-enable ─────────────────┘
```

- **unassigned:** printed but not configured. Scan → activation page (redirect or profile setup).
- **active:** destination type configured. Scan → 302 to the URL, or 302 to `/p/<code>`.
- **disabled:** intentionally off. Scan → friendly inactive page. `/p/<code>` returns 410.
- A QR is disabled by default. An administrator can permanently delete one with typed confirmation; the deletion is recorded in `qr_deletions`, while the QR, profile, links, stats and change history are removed.
- Resetting a profile card to `unassigned` keeps the stored profile for the admin, but `/p/<code>` is no longer public. The next public activation replaces the profile from a clean row.
- `sold_at`/inventory are intentionally absent. The owner tracks physical stock outside this system.

## What is not stored

- Card designs or PDFs
- Physical stock counts
- Manufacturing statuses
- NFC tag IDs
- Raw IP addresses
- Per-link click counts (only QR scans are counted)
