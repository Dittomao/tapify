PRAGMA foreign_keys = ON;

-- A QR now has exactly one destination type: an external redirect or a
-- hosted profile page. The QR itself still encodes /q/<code>.
ALTER TABLE qr_links ADD COLUMN destination_type TEXT NOT NULL DEFAULT 'redirect'
  CHECK (destination_type IN ('redirect', 'profile'));

CREATE INDEX IF NOT EXISTS idx_qr_links_destination_type ON qr_links (destination_type);

-- One profile per QR. Links live in their own table so they can be ordered
-- and, later, counted without rewriting the profile row.
CREATE TABLE IF NOT EXISTS profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  qr_id INTEGER NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  headline TEXT,
  bio TEXT,
  avatar_data TEXT,
  avatar_mime TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (qr_id) REFERENCES qr_links (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_profiles_qr ON profiles (qr_id);

CREATE TABLE IF NOT EXISTS profile_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  label TEXT,
  url TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (profile_id) REFERENCES profiles (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_profile_links_profile ON profile_links (profile_id, position);

-- Audit profile changes alongside destination changes.
ALTER TABLE qr_changes ADD COLUMN change_kind TEXT NOT NULL DEFAULT 'destination'
  CHECK (change_kind IN ('destination', 'profile'));
ALTER TABLE qr_changes ADD COLUMN detail TEXT;
