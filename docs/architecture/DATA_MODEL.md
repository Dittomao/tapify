# Data Model

The database is **Cloudflare D1 (SQLite)**. The schema lives in `migrations/0001_init.sql`.

## `qr_links`

One row per printed QR code.

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER | Primary key |
| `code` | TEXT | Unique, short, random; used in `/q/<code>` |
| `serial` | TEXT | Optional human-friendly number for support |
| `label` | TEXT | E.g. “Sharma Dental — front desk” |
| `destination_url` | TEXT | Nullable until activation |
| `status` | TEXT | `unassigned`, `active`, `disabled` |
| `redirect_mode` | TEXT | `direct` now; `landing` reserved for a future button page |
| `scan_count` | INTEGER | Total redirects |
| `last_scan_at` | TEXT | ISO timestamp |
| `created_at` | TEXT | ISO timestamp |
| `activated_at` | TEXT | Nullable |
| `updated_at` | TEXT | ISO timestamp |

Indexes: unique `code`, unique `serial`, `status`, `last_scan_at`.

## `qr_daily_stats`

Daily aggregate, not one row per scan.

| Column | Type | Notes |
|---|---|---|
| `qr_id` | INTEGER | FK → `qr_links.id` |
| `day` | TEXT | `YYYY-MM-DD` |
| `scans` | INTEGER | Count for that day |

Primary key: `(qr_id, day)`.

## `qr_changes`

Audit trail for destination changes.

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER | Primary key |
| `qr_id` | INTEGER | FK → `qr_links.id` |
| `old_url` | TEXT | Previous destination |
| `new_url` | TEXT | New destination |
| `changed_by` | TEXT | Admin identifier |
| `changed_at` | TEXT | ISO timestamp |

## Status flow

```text
unassigned ──activate──> active ──disable──> disabled
     ^                       │                  │
     └──────── reset ────────┘                  │
                                                │
                     re-enable ─────────────────┘
```

- **unassigned:** printed but not configured. Scan → activation page.
- **active:** destination set. Scan → 302.
- **disabled:** intentionally off. Scan → friendly inactive page.
- A QR is never deleted; a physical card exists.
- `sold_at`/inventory are intentionally absent. The owner tracks physical stock outside this system.

## What is not stored

- Card designs or PDFs
- Physical stock counts
- Manufacturing statuses
- Customer profile pages
- NFC tag IDs
- Raw IP addresses
