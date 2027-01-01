# Ready-to-Use Setup Prompts (Copy & Paste)

## Prompt 1 — Push to GitHub `zikreameen/accounts` (Sarvam AI / Coding Agent)
> Extract `zeaipc-accounts.zip` and push all files inside `zeaipc-accounts/` directly to the root of my GitHub repository `zikreameen/accounts` on the `main` branch. Make sure `.github/workflows/deploy.yml`, `migrations/`, `public/images/zeaipc.png`, `public/sso-client.js`, `src/`, `wrangler.toml`, `package.json`, and `tsconfig.json` are all at the root level of the repo. Do not commit any secrets or `.env` files. Commit message: `feat: initial ZEAIPC Accounts SSO hub (accounts.zeaipc.in)`.

## Prompt 2 — Cloudflare D1 Database & Deploy
> Inside `zikreameen/accounts`, run `npm install`, then create a Cloudflare D1 database named `zeaipc-accounts-db` with `npx wrangler d1 create zeaipc-accounts-db`. Paste the returned `database_id` into `wrangler.toml`. Run `npm run db:init:remote` to apply the schema and seed the first-party OAuth clients (`zeaipc-main`, `zikriyon-ai`, `zinkyte-search`, `zeaipc-console`, `zeaipc-developers`). Then ask me to set `GOOGLE_CLIENT_SECRET` and a random 64-char `JWT_SECRET` using `npx wrangler secret put`, and deploy with `npm run deploy`.

## Prompt 3 — GitHub Auto-Deploy Secrets
In GitHub repo **`zikreameen/accounts` → Settings → Secrets and variables → Actions**, add:
- `CLOUDFLARE_API_TOKEN` (from Cloudflare Dashboard → My Profile → API Tokens → Create Token → "Edit Cloudflare Workers")
- `CLOUDFLARE_ACCOUNT_ID` (from Cloudflare Dashboard sidebar)

## Prompt 4 — Google Cloud Console & UptimeRobot
1. **Google Cloud Console → APIs & Services → Credentials → your OAuth Client ID (`969730786541-...`):**
   - Add Authorized Redirect URI: `https://accounts.zeaipc.in/callback/google`
2. **UptimeRobot (Free):**
   - Add HTTP(s) monitor for `https://accounts.zeaipc.in/health` every 5 minutes.
