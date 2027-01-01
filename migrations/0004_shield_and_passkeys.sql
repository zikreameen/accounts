CREATE TABLE IF NOT EXISTS email_aliases (alias TEXT PRIMARY KEY, user_id TEXT NOT NULL, label TEXT NOT NULL DEFAULT 'Private Relay', client_id TEXT, status TEXT NOT NULL DEFAULT 'active', forwarded_count INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);

CREATE INDEX IF NOT EXISTS idx_email_aliases_user ON email_aliases(user_id);

CREATE TABLE IF NOT EXISTS passkeys (credential_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, public_key_spki TEXT NOT NULL, algorithm INTEGER NOT NULL DEFAULT -7, label TEXT NOT NULL DEFAULT 'Device Passkey', created_at INTEGER NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);

CREATE INDEX IF NOT EXISTS idx_passkeys_user ON passkeys(user_id);
