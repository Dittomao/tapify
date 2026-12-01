-- First-class batch correlation for bulk-generated QR codes.
-- Append-only migration per AGENTS.md.

ALTER TABLE qr_links ADD COLUMN batch_id TEXT;
ALTER TABLE qr_links ADD COLUMN batch_name TEXT;

CREATE INDEX IF NOT EXISTS idx_qr_links_batch ON qr_links (batch_id);
