# ZEAIPC Accounts (`accounts.zeaipc.in`)

Central Identity Provider, Multi-Account Console ID hub, and OAuth2 + PKCE (`"Continue with ZEAIPC"`) server for the entire ZEAIPC ecosystem (`zeaipc.in`, `zeaipc.info`, `zeaipc.in.net`, `zikriyonai.web.app`).

Built on **100% Free Tier**: Cloudflare Workers + Cloudflare D1 SQL + Static Assets + GitHub Actions.

## Features
- **Real ZEAIPC Logo** (`/images/zeaipc.png`) on Sign In, Account Hub, Consent Screen & Favicon
- **Email + Password Login & Signup** (`PBKDF2-SHA256`, 100k iterations, Web Crypto)
- **Continue with Google** (Authorization Code flow using your existing Google Client ID — **zero Firebase**)
- **Multi-Account Console IDs** (`ZEA-XXXX-XXXX`) — 1 email can own multiple unique Console IDs, with account switcher UI
- **`"Continue with ZEAIPC"` OAuth2 + PKCE (S256)** provider with pre-seeded clients for `zeaipc-main`, `zikriyon-ai`, `zinkyte-search`, `zeaipc-console`, `zeaipc-developers`
- **Built-in OAuth Client Manager** at `/developers/oauth`
- **First-party cookie** (`HttpOnly; Secure; SameSite=Lax; Domain=.zeaipc.in`) — works across Safari & Brave
- **Health endpoint** at `/health` (for UptimeRobot)
- **Drop-in SDK** at `https://accounts.zeaipc.in/sso-client.js`

## Quick Deploy
```bash
npm install
npx wrangler login
npx wrangler d1 create zeaipc-accounts-db
# Copy the returned database_id into wrangler.toml
npm run db:init:remote
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put JWT_SECRET
npm run deploy
```

## Google Cloud Console Setup
Add this **Authorized Redirect URI** to your Google OAuth Client ID:
- `https://accounts.zeaipc.in/callback/google`
