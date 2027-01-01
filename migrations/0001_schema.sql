-- ZEAIPC Accounts (accounts.zeaipc.in) — Cloudflare D1 SQL Schema

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT,
  google_sub TEXT UNIQUE,
  picture TEXT DEFAULT '',
  email_verified INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Optional Multi-Account Console IDs (1 email -> many unique ZEA-XXXX-XXXX accounts)
CREATE TABLE IF NOT EXISTS console_accounts (
  console_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Default Console',
  status TEXT NOT NULL DEFAULT 'active',
  picture TEXT DEFAULT '',
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_console_accounts_user ON console_accounts(user_id);

-- Active SSO sessions (stored in HttpOnly cookie on Domain=.zeaipc.in)
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  active_console_id TEXT,
  user_agent TEXT DEFAULT '',
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);

-- OAuth2 clients for "Continue with ZEAIPC" (internal & external apps)
CREATE TABLE IF NOT EXISTS oauth_clients (
  client_id TEXT PRIMARY KEY,
  client_secret_hash TEXT,
  app_name TEXT NOT NULL,
  redirect_uris TEXT NOT NULL, -- JSON array of exact allowed redirect URIs
  is_first_party INTEGER DEFAULT 0,
  require_console_id INTEGER DEFAULT 0,
  owner_user_id TEXT,
  created_at INTEGER NOT NULL
);

-- Short-lived one-time Authorization Codes (PKCE S256)
CREATE TABLE IF NOT EXISTS auth_codes (
  code_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  console_id TEXT,
  redirect_uri TEXT NOT NULL,
  scope TEXT DEFAULT 'openid email profile',
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL DEFAULT 'S256',
  expires_at INTEGER NOT NULL,
  used INTEGER DEFAULT 0
);
