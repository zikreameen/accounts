CREATE TABLE IF NOT EXISTS oauth_branding (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  console_id TEXT DEFAULT '',
  app_name TEXT NOT NULL DEFAULT 'ZEAIPC App',
  logo_url TEXT DEFAULT '',
  support_email TEXT DEFAULT '',
  homepage_url TEXT DEFAULT '',
  privacy_url TEXT DEFAULT '',
  terms_url TEXT DEFAULT '',
  authorized_domains TEXT DEFAULT '',
  publish_status TEXT NOT NULL DEFAULT 'testing',
  test_console_ids TEXT DEFAULT '',
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_oauth_branding_user_cid ON oauth_branding(user_id, console_id);

CREATE TABLE IF NOT EXISTS enabled_apis (
  user_id TEXT NOT NULL,
  console_id TEXT DEFAULT '',
  service_id TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  daily_quota INTEGER NOT NULL DEFAULT 10000,
  requests_today INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, console_id, service_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  console_id TEXT DEFAULT '',
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  details TEXT DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS project_members (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,
  owner_console_id TEXT DEFAULT '',
  member_console_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'developer',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_project_members_owner ON project_members(owner_user_id);

ALTER TABLE api_keys ADD COLUMN service_id TEXT DEFAULT 'platform';
ALTER TABLE api_keys ADD COLUMN allowed_domains TEXT DEFAULT '';
ALTER TABLE api_keys ADD COLUMN expires_at INTEGER;
