CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price_inr INTEGER NOT NULL DEFAULT 0,
  monthly_credits INTEGER NOT NULL DEFAULT 0,
  daily_credits INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  features_json TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS credit_wallets (
  id TEXT PRIMARY KEY,
  console_id TEXT NOT NULL,
  service_scope TEXT NOT NULL DEFAULT 'all',
  plan_id TEXT NOT NULL DEFAULT 'spark_free',
  balance INTEGER NOT NULL DEFAULT 0,
  daily_allowance INTEGER NOT NULL DEFAULT 100,
  last_daily_reset TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_credit_wallets_console_scope ON credit_wallets(console_id, service_scope);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id TEXT PRIMARY KEY,
  console_id TEXT NOT NULL,
  service_scope TEXT NOT NULL DEFAULT 'all',
  delta INTEGER NOT NULL,
  tx_type TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  granted_by TEXT NOT NULL DEFAULT 'system',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_credit_ledger_console ON credit_ledger(console_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ecosystem_admins (
  console_id TEXT PRIMARY KEY,
  access_level TEXT NOT NULL DEFAULT 'selective',
  permissions_json TEXT NOT NULL DEFAULT '[]',
  approved_by TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS api_usage_logs (
  id TEXT PRIMARY KEY,
  key_id TEXT NOT NULL,
  console_id TEXT NOT NULL,
  service_id TEXT NOT NULL DEFAULT 'platform',
  environment TEXT NOT NULL DEFAULT 'live',
  endpoint TEXT NOT NULL,
  status_code INTEGER NOT NULL DEFAULT 200,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_usage_logs_console ON api_usage_logs(console_id, created_at DESC);

CREATE TABLE IF NOT EXISTS service_status_logs (
  id TEXT PRIMARY KEY,
  service_key TEXT NOT NULL,
  service_name TEXT NOT NULL,
  target_url TEXT NOT NULL,
  status TEXT NOT NULL,
  http_code INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  checked_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_service_status_checked ON service_status_logs(service_key, checked_at DESC);

INSERT OR IGNORE INTO plans (id, name, category, price_inr, monthly_credits, daily_credits, description, features_json, is_active, created_at) VALUES
('spark_free', 'Spark Free', 'firebase', 0, 1000, 100, 'Generous free starter tier per Console ID with daily refills.', '["100 daily credits","1,000 monthly bonus","100k API calls/mo","Shield Mail included"]', 1, strftime('%s','now')),
('daily_starter', 'Daily Builder', 'daily', 99, 5000, 350, 'Liberal daily credit refill ideal for students and indie hackers.', '["350 daily credits","5,000 monthly credits","Test & Live API keys","Priority ZikriyonAI queue"]', 1, strftime('%s','now')),
('payg_blaze', 'Blaze Pay-As-You-Go', 'payg', 0, 0, 100, 'No fixed fee. Pay only for credits consumed across ZEAIPC services.', '["No monthly commitment","100 free daily credits","Service-scoped wallets","Auto-spend alerts"]', 1, strftime('%s','now')),
('pro_fixed', 'Pro Fixed', 'fixed', 499, 40000, 1000, 'Predictable fixed monthly plan for growing teams and apps.', '["1,000 daily credits","40,000 monthly credits","RBAC team seats","Webhook retry logs"]', 1, strftime('%s','now')),
('enterprise_custom', 'Enterprise', 'fixed', 2499, 250000, 5000, 'High-volume ecosystem credits with dedicated admin governance.', '["5,000 daily credits","250,000 monthly credits","Selective Admin RBAC","Audit log CSV export"]', 1, strftime('%s','now'));
