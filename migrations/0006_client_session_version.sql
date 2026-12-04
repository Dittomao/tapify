-- Revoke a client's existing sessions when its password, email or status changes.
ALTER TABLE client_accounts ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1;
