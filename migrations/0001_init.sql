PRAGMA foreign_keys = ON;

-- One row per printed QR code.
CREATE TABLE IF NOT EXISTS qr_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  serial TEXT UNIQUE,
  label TEXT,
  destination_url TEXT,
  status TEXT NOT NULL DEFAULT 'unassigned'
    CHECK (status IN ('unassigned', 'active', 'disabled')),
  redirect_mode TEXT NOT NULL DEFAULT 'direct'
    CHECK (redirect_mode IN ('direct', 'landing')),
  scan_count INTEGER NOT NULL DEFAULT 0,
  last_scan_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  activated_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_qr_links_status ON qr_links (status);
CREATE INDEX IF NOT EXISTS idx_qr_links_serial ON qr_links (serial);
CREATE INDEX IF NOT EXISTS idx_qr_links_last_scan ON qr_links (last_scan_at);

-- Daily aggregate. One row per QR per day; do not store one row per scan.
CREATE TABLE IF NOT EXISTS qr_daily_stats (
  qr_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  scans INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (qr_id, day),
  FOREIGN KEY (qr_id) REFERENCES qr_links (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_qr_daily_stats_day ON qr_daily_stats (day);

-- Audit trail for destination changes.
CREATE TABLE IF NOT EXISTS qr_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  qr_id INTEGER NOT NULL,
  old_url TEXT,
  new_url TEXT,
  changed_by TEXT,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (qr_id) REFERENCES qr_links (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_qr_changes_qr ON qr_changes (qr_id, changed_at);
