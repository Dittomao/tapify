PRAGMA foreign_keys = ON;

-- Client accounts created by the main administrator to self-manage assigned QR batches.
CREATE TABLE IF NOT EXISTS client_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'disabled')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_client_accounts_email ON client_accounts (email);
CREATE INDEX IF NOT EXISTS idx_client_accounts_status ON client_accounts (status);

-- Assign ownership of printed QR cards to a client account (NULL = main admin inventory).
ALTER TABLE qr_links ADD COLUMN owner_client_id INTEGER REFERENCES client_accounts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_qr_links_owner ON qr_links (owner_client_id);

-- Client allocation requests reviewed and fulfilled at the main administrator's discretion.
CREATE TABLE IF NOT EXISTS qr_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL,
  requested_count INTEGER NOT NULL CHECK (requested_count > 0 AND requested_count <= 500),
  approved_count INTEGER,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  client_note TEXT,
  admin_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  reviewed_by TEXT,
  FOREIGN KEY (client_id) REFERENCES client_accounts (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_qr_requests_client ON qr_requests (client_id, created_at);
CREATE INDEX IF NOT EXISTS idx_qr_requests_status ON qr_requests (status, created_at);
