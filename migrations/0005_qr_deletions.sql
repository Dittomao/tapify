PRAGMA foreign_keys = ON;

-- Permanent deletions are exceptional. Keep a portable audit record of the
-- card and its profile before the QR row and its child data are removed.
CREATE TABLE IF NOT EXISTS qr_deletions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  qr_id INTEGER NOT NULL,
  code TEXT NOT NULL,
  serial TEXT,
  label TEXT,
  snapshot TEXT NOT NULL,
  deleted_by TEXT NOT NULL,
  deleted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_qr_deletions_code ON qr_deletions (code);
CREATE INDEX IF NOT EXISTS idx_qr_deletions_deleted_at ON qr_deletions (deleted_at);
