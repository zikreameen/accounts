-- Pre-registered first-party ZEAIPC OAuth2 clients

INSERT OR IGNORE INTO oauth_clients (client_id, client_secret_hash, app_name, redirect_uris, is_first_party, require_console_id, created_at) VALUES
(
  'zeaipc-main',
  NULL,
  'ZEAIPC Main Website',
  '["https://zeaipc.in/login","https://zeaipc.in/dashboard","http://localhost:4321/login"]',
  1,
  0,
  strftime('%s','now')
),
(
  'zikriyon-ai',
  NULL,
  'Zikriyon AI',
  '["https://zikriyonai.zeaipc.in/api/auth/zeaipc/callback","https://zikriyonai.web.app/api/auth/zeaipc/callback","http://localhost:3000/api/auth/zeaipc/callback"]',
  1,
  0,
  strftime('%s','now')
),
(
  'zinkyte-search',
  NULL,
  'Zinkyte Search Engine',
  '["https://zinkyte.zeaipc.in/auth/callback","http://localhost:3001/auth/callback"]',
  1,
  0,
  strftime('%s','now')
),
(
  'zeaipc-console',
  NULL,
  'ZEAIPC Developer Console',
  '["https://console.zeaipc.in/auth/callback","https://zeaipc.in/dashboard"]',
  1,
  1,
  strftime('%s','now')
),
(
  'zeaipc-developers',
  NULL,
  'ZEAIPC Developers & Docs',
  '["https://developers.zeaipc.info/auth/callback","https://zeaipc.info/auth/callback"]',
  1,
  0,
  strftime('%s','now')
);
