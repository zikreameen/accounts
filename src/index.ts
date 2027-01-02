import {
  generateConsoleId,
  generateShieldAlias,
  hashPassword,
  verifyWebAuthnES256,
  randomToken,
  sha256b64url,
  signJwt,
  verifyJwt,
  verifyPassword,
} from "./crypto";
import {
  AliasRow,
  ConsoleAccountRow,
  PasskeyRow,
  UserRow,
  renderAccountHub,
  renderConsentPage,
  renderOAuthAppsPage,
  renderSignInPage,
} from "./views";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ISSUER: string;
  COOKIE_DOMAIN: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  JWT_SECRET: string;
  SESSION_DAYS?: string;
  MAX_CONSOLE_IDS_PER_USER?: string;
  SHIELD_DOMAIN?: string;
  RP_ID?: string;
  RESEND_API_KEY?: string;
  RESEND_SENDER_EMAIL?: string;
  RESEND_SENDER_NAME?: string;
  BREVO_API_KEY?: string;
  BREVO_SENDER_EMAIL?: string;
  BREVO_SENDER_NAME?: string;
}

const COOKIE_NAME = "zeaipc_sso";
const ALLOWED_SUFFIXES = ["zeaipc.in", "zeaipc.info", "zeaipc.in.net", "zikriyonai.web.app"];

function isAllowedOrigin(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h === "127.0.0.1") return true;
    return ALLOWED_SUFFIXES.some((s) => h === s || h.endsWith("." + s));
  } catch {
    return false;
  }
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") || "";
  if (origin && isAllowedOrigin(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      Vary: "Origin",
    };
  }
  return {};
}

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...extra },
  });
}

function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function getCookie(req: Request, name: string): string | null {
  const raw = req.headers.get("Cookie") || "";
  const m = raw.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? decodeURIComponent(m[1]) : null;
}

function sessionCookie(env: Env, value: string, maxAge: number): string {
  const dom = env.COOKIE_DOMAIN ? `; Domain=${env.COOKIE_DOMAIN}` : "";
  return `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/${dom}; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function clearCookie(env: Env): string {
  const dom = env.COOKIE_DOMAIN ? `; Domain=${env.COOKIE_DOMAIN}` : "";
  return `${COOKIE_NAME}=; Path=/${dom}; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

async function getSessionCtx(req: Request, env: Env) {
  const sid = getCookie(req, COOKIE_NAME);
  if (!sid) return null;
  const now = Math.floor(Date.now() / 1000);
  const sess = await env.DB.prepare(
    "SELECT id, user_id, active_console_id, expires_at FROM sessions WHERE id = ? AND expires_at > ?"
  )
    .bind(sid, now)
    .first<{ id: string; user_id: string; active_console_id: string | null; expires_at: number }>();
  if (!sess) return null;

  const user = await env.DB.prepare(
    "SELECT id, email, name, picture, email_verified, (CASE WHEN password_hash IS NOT NULL AND password_hash != '' THEN 1 ELSE 0 END) AS has_password FROM users WHERE id = ?"
  )
    .bind(sess.user_id)
    .first<UserRow>();
  if (!user) return null;

  const consolesRes = await env.DB.prepare(
    "SELECT console_id, label, status, picture FROM console_accounts WHERE user_id = ? AND status = 'active' ORDER BY created_at ASC"
  )
    .bind(user.id)
    .all<ConsoleAccountRow>();

  return { session: sess, user, consoles: consolesRes.results || [] };
}

async function createSession(env: Env, req: Request, userId: string, activeConsoleId: string | null) {
  const days = parseInt(env.SESSION_DAYS || "14", 10);
  const maxAge = days * 86400;
  const now = Math.floor(Date.now() / 1000);
  const sid = randomToken(32);
  await env.DB.prepare(
    "INSERT INTO sessions (id, user_id, active_console_id, user_agent, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  )
    .bind(sid, userId, activeConsoleId, (req.headers.get("User-Agent") || "").slice(0, 200), now + maxAge, now)
    .run();
  return { sid, maxAge };
}

async function issueAuthCode(env: Env, params: {
  clientId: string;
  userId: string;
  consoleId: string | null;
  redirectUri: string;
  scope: string;
  codeChallenge: string;
  codeChallengeMethod: string;
}) {
  const rawCode = randomToken(32);
  const codeHash = await sha256b64url(rawCode);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    "INSERT INTO auth_codes (code_hash, client_id, user_id, console_id, redirect_uri, scope, code_challenge, code_challenge_method, expires_at, used) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)"
  )
    .bind(
      codeHash,
      params.clientId,
      params.userId,
      params.consoleId,
      params.redirectUri,
      params.scope,
      params.codeChallenge,
      params.codeChallengeMethod,
      now + 120
    )
    .run();
  return rawCode;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const cors = corsHeaders(req);

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    // Serve static assets (/images/zeaipc.png, /sso-client.js)
    if (url.pathname.startsWith("/images/") || url.pathname === "/sso-client.js" || url.pathname === "/button.js") {
      return env.ASSETS.fetch(req);
    }

    // 1. Health check (for UptimeRobot)
    if (url.pathname === "/health") {
      return json({ service: "accounts.zeaipc.in", status: "ok", ts: Date.now() }, 200, cors);
    }

    // 2. OpenID Connect Discovery
    if (url.pathname === "/.well-known/openid-configuration") {
      const iss = env.ISSUER;
      return json({
        issuer: iss,
        authorization_endpoint: `${iss}/oauth/authorize`,
        token_endpoint: `${iss}/oauth/token`,
        userinfo_endpoint: `${iss}/oauth/userinfo`,
        end_session_endpoint: `${iss}/oauth/logout`,
        jwks_uri: `${iss}/.well-known/jwks.json`,
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code"],
        code_challenge_methods_supported: ["S256"],
        scopes_supported: ["openid", "email", "profile", "console_id"],
      }, 200, cors);
    }

    if (url.pathname === "/.well-known/jwks.json") {
      return json({ keys: [] }, 200, cors);
    }

    // 3. Home / Account Hub
    if (url.pathname === "/" || url.pathname === "/account") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return Response.redirect(`${env.ISSUER}/signin`, 302);
      const sRes = await env.DB.prepare(
        "SELECT id, user_agent, expires_at, created_at, active_console_id FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC"
      ).bind(ctx.user.id, Math.floor(Date.now() / 1000)).all<{ id: string; user_agent: string; expires_at: number; created_at: number; active_console_id: string | null }>();
      const aRes = await env.DB.prepare(
        "SELECT alias, label, status, forwarded_count FROM email_aliases WHERE user_id = ? ORDER BY created_at DESC"
      ).bind(ctx.user.id).all<AliasRow>();
      const pRes = await env.DB.prepare(
        "SELECT credential_id, label, created_at FROM passkeys WHERE user_id = ? ORDER BY created_at DESC"
      ).bind(ctx.user.id).all<PasskeyRow>();
      return html(renderAccountHub(ctx.user, ctx.consoles, ctx.session.active_console_id, sRes.results || [], ctx.session.id, aRes.results || [], pRes.results || [], env.SHIELD_DOMAIN || "zeaipc.info"));
    }

    // 4. Sign In UI
    if (url.pathname === "/signin" && req.method === "GET") {
      const rawReturn = url.searchParams.get("return_to") || "/";
      const safeReturn = rawReturn.startsWith("/") ? rawReturn : isAllowedOrigin(rawReturn) ? rawReturn : "/";
      const ctx = await getSessionCtx(req, env);
      if (ctx) return Response.redirect(new URL(safeReturn, env.ISSUER).toString(), 302);
      return html(renderSignInPage(safeReturn));
    }

    // 5. Email + Password Signup
    if (url.pathname === "/api/auth/signup" && req.method === "POST") {
      const body = (await req.json().catch(() => ({}))) as { name?: string; email?: string; password?: string };
      const email = (body.email || "").trim().toLowerCase();
      const password = body.password || "";
      const name = (body.name || "").trim() || email.split("@")[0];
      if (!email.includes("@") || password.length < 6) {
        return json({ error: "Valid email and password (min 6 chars) required." }, 400);
      }
      const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
      if (existing) return json({ error: "An account with this email already exists." }, 409);

      const userId = "usr_" + randomToken(12);
      const pwHash = await hashPassword(password);
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO users (id, email, name, password_hash, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)"
      )
        .bind(userId, email, name, pwHash, now, now)
        .run();

      const { sid, maxAge } = await createSession(env, req, userId, null);
      return json(
        { ok: true, user: { id: userId, email, name } },
        201,
        { "Set-Cookie": sessionCookie(env, sid, maxAge) }
      );
    }

    // 6. Email + Password Login
    if (url.pathname === "/api/auth/login" && req.method === "POST") {
      const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
      const email = (body.email || "").trim().toLowerCase();
      const password = body.password || "";
      const user = await env.DB.prepare(
        "SELECT id, email, name, password_hash FROM users WHERE email = ?"
      )
        .bind(email)
        .first<{ id: string; email: string; name: string; password_hash: string | null }>();
      if (!user || !user.password_hash || !(await verifyPassword(password, user.password_hash))) {
        return json({ error: "Invalid email or password." }, 401);
      }
      const firstConsole = await env.DB.prepare(
        "SELECT console_id FROM console_accounts WHERE user_id = ? AND status = 'active' ORDER BY created_at ASC LIMIT 1"
      )
        .bind(user.id)
        .first<{ console_id: string }>();

      const { sid, maxAge } = await createSession(env, req, user.id, firstConsole?.console_id ?? null);
      return json(
        { ok: true, user: { id: user.id, email: user.email, name: user.name } },
        200,
        { "Set-Cookie": sessionCookie(env, sid, maxAge) }
      );
    }

    // 7. Google SSO Redirect
    if (url.pathname === "/auth/google" && req.method === "GET") {
      const rawReturn = url.searchParams.get("return_to") || "/";
      const safeReturn = rawReturn.startsWith("/") ? rawReturn : isAllowedOrigin(rawReturn) ? rawReturn : "/";
      const state = await signJwt(
        { typ: "gstate", return_to: safeReturn, exp: Math.floor(Date.now() / 1000) + 600 },
        env.JWT_SECRET
      );
      const g = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      g.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
      g.searchParams.set("redirect_uri", `${env.ISSUER}/callback/google`);
      g.searchParams.set("response_type", "code");
      g.searchParams.set("scope", "openid email profile");
      g.searchParams.set("state", state);
      g.searchParams.set("prompt", "select_account");
      return Response.redirect(g.toString(), 302);
    }

    // 8. Google SSO Callback
    if (url.pathname === "/callback/google" && req.method === "GET") {
      const code = url.searchParams.get("code");
      const rawState = url.searchParams.get("state") || "";
      const st = await verifyJwt(rawState, env.JWT_SECRET);
      if (!st || st.typ !== "gstate" || !code) {
        return Response.redirect(`${env.ISSUER}/signin`, 302);
      }

      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET || "",
          redirect_uri: `${env.ISSUER}/callback/google`,
          grant_type: "authorization_code",
        }),
      });
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenRes.ok || !tokenData.access_token) {
        return Response.redirect(`${env.ISSUER}/signin`, 302);
      }

      const pRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const profile = (await pRes.json()) as {
        sub?: string;
        email?: string;
        name?: string;
        picture?: string;
        email_verified?: boolean;
      };
      if (!pRes.ok || !profile.email || !profile.sub) {
        return Response.redirect(`${env.ISSUER}/signin`, 302);
      }

      const email = profile.email.toLowerCase();
      const now = Math.floor(Date.now() / 1000);
      let user = await env.DB.prepare("SELECT id FROM users WHERE email = ? OR google_sub = ?")
        .bind(email, profile.sub)
        .first<{ id: string }>();

      let userId: string;
      if (!user) {
        userId = "usr_" + randomToken(12);
        await env.DB.prepare(
          "INSERT INTO users (id, email, name, google_sub, picture, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
          .bind(userId, email, profile.name || email, profile.sub, profile.picture || "", profile.email_verified ? 1 : 0, now, now)
          .run();
      } else {
        userId = user.id;
        await env.DB.prepare(
          "UPDATE users SET google_sub = ?, picture = COALESCE(NULLIF(?, ''), picture), email_verified = 1, updated_at = ? WHERE id = ?"
        )
          .bind(profile.sub, profile.picture || "", now, userId)
          .run();
      }

      const firstConsole = await env.DB.prepare(
        "SELECT console_id FROM console_accounts WHERE user_id = ? AND status = 'active' ORDER BY created_at ASC LIMIT 1"
      )
        .bind(userId)
        .first<{ console_id: string }>();

      const { sid, maxAge } = await createSession(env, req, userId, firstConsole?.console_id ?? null);
      const returnTo = typeof st.return_to === "string" ? st.return_to : "/";
      const target = returnTo.startsWith("/") ? `${env.ISSUER}${returnTo}` : returnTo;

      return new Response(null, {
        status: 302,
        headers: {
          Location: target,
          "Set-Cookie": sessionCookie(env, sid, maxAge),
        },
      });
    }

    // 9. Multi-Account Console ID APIs
    if (url.pathname === "/api/console/create" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const max = parseInt(env.MAX_CONSOLE_IDS_PER_USER || "10", 10);
      if (ctx.consoles.length >= max) {
        return json({ error: `Maximum ${max} Console IDs allowed per email.` }, 400);
      }
      const body = (await req.json().catch(() => ({}))) as { label?: string };
      const label = (body.label || "Workspace").trim().slice(0, 60);

      let cid = generateConsoleId();
      for (let i = 0; i < 5; i++) {
        const exists = await env.DB.prepare("SELECT console_id FROM console_accounts WHERE console_id = ?").bind(cid).first();
        if (!exists) break;
        cid = generateConsoleId();
      }

      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO console_accounts (console_id, user_id, label, status, created_at) VALUES (?, ?, ?, 'active', ?)"
      )
        .bind(cid, ctx.user.id, label, now)
        .run();

      await env.DB.prepare("UPDATE sessions SET active_console_id = ? WHERE id = ?")
        .bind(cid, ctx.session.id)
        .run();

      return json({ ok: true, console_id: cid, label }, 201);
    }

    if (url.pathname === "/api/console/switch" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const body = (await req.json().catch(() => ({}))) as { console_id?: string | null };
      const target = body.console_id || null;
      if (target) {
        const owns = ctx.consoles.some((c) => c.console_id === target);
        if (!owns) return json({ error: "Console ID not found for this account." }, 403);
      }
      await env.DB.prepare("UPDATE sessions SET active_console_id = ? WHERE id = ?")
        .bind(target, ctx.session.id)
        .run();
      return json({ ok: true, active_console_id: target });
    }


    // 9b. Console ID Rename & Delete
    if (url.pathname === "/api/console/rename" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const b = (await req.json().catch(() => ({}))) as { console_id?: string; label?: string };
      const label = (b.label || "").trim().slice(0, 60);
      if (!b.console_id || !label) return json({ error: "console_id and label required." }, 400);
      await env.DB.prepare("UPDATE console_accounts SET label = ? WHERE console_id = ? AND user_id = ?")
        .bind(label, b.console_id, ctx.user.id).run();
      return json({ ok: true });
    }

    if (url.pathname === "/api/console/delete" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const b = (await req.json().catch(() => ({}))) as { console_id?: string };
      if (!b.console_id) return json({ error: "console_id required." }, 400);
      await env.DB.prepare("DELETE FROM console_accounts WHERE console_id = ? AND user_id = ?")
        .bind(b.console_id, ctx.user.id).run();
      if (ctx.session.active_console_id === b.console_id) {
        await env.DB.prepare("UPDATE sessions SET active_console_id = NULL WHERE id = ?").bind(ctx.session.id).run();
      }
      return json({ ok: true });
    }


    // 9b2. Per-Console-ID Profile Picture (compressed data URL or https URL)
    if (url.pathname === "/api/console/picture" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const b = (await req.json().catch(() => ({}))) as { console_id?: string; picture?: string };
      const cid = (b.console_id || "").trim();
      const pic = (b.picture || "").trim();
      if (!cid || !ctx.consoles.some((c) => c.console_id === cid)) {
        return json({ error: "Console ID not found for this account." }, 403);
      }
      if (pic !== "") {
        const isHttps = /^https:\/\//.test(pic) && pic.length <= 1000;
        const isSafeData = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(pic) && pic.length <= 220000;
        if (!isHttps && !isSafeData) {
          return json({ error: "Invalid image. Upload a smaller image (under 150 KB) or use an https:// URL." }, 400);
        }
      }
      await env.DB.prepare("UPDATE console_accounts SET picture = ? WHERE console_id = ? AND user_id = ?")
        .bind(pic, cid, ctx.user.id).run();
      return json({ ok: true, console_id: cid, picture: pic });
    }

    // 9c. Change / Set Password
    if (url.pathname === "/api/auth/password" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const b = (await req.json().catch(() => ({}))) as { current_password?: string; new_password?: string };
      const newPw = b.new_password || "";
      if (newPw.length < 6) return json({ error: "New password must be at least 6 characters." }, 400);
      const row = await env.DB.prepare("SELECT password_hash FROM users WHERE id = ?")
        .bind(ctx.user.id).first<{ password_hash: string | null }>();
      if (row?.password_hash) {
        if (!b.current_password || !(await verifyPassword(b.current_password, row.password_hash))) {
          return json({ error: "Current password is incorrect." }, 401);
        }
      }
      const nextHash = await hashPassword(newPw);
      await env.DB.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
        .bind(nextHash, Math.floor(Date.now() / 1000), ctx.user.id).run();
      return json({ ok: true });
    }

    // 9d. Active Sessions Revoke
    if (url.pathname === "/api/sessions/revoke" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const b = (await req.json().catch(() => ({}))) as { session_id?: string; all_others?: boolean };
      if (b.all_others) {
        await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?")
          .bind(ctx.user.id, ctx.session.id).run();
        return json({ ok: true });
      }
      if (!b.session_id) return json({ error: "session_id required." }, 400);
      await env.DB.prepare("DELETE FROM sessions WHERE id = ? AND user_id = ?")
        .bind(b.session_id, ctx.user.id).run();
      return json({ ok: true });
    }

    // 10b. OAuth Client Delete / Revoke
    if (url.pathname === "/api/oauth/clients/delete" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const b = (await req.json().catch(() => ({}))) as { client_id?: string };
      if (!b.client_id) return json({ error: "client_id required." }, 400);
      await env.DB.prepare("DELETE FROM oauth_clients WHERE client_id = ? AND owner_user_id = ? AND is_first_party = 0")
        .bind(b.client_id, ctx.user.id).run();
      return json({ ok: true });
    }


    // 9e. ZEAIPC Shield Mail (Hide My Email) APIs
    if (url.pathname === "/api/shield/create" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const b = (await req.json().catch(() => ({}))) as { label?: string };
      const label = (b.label || "Private Relay").trim().slice(0, 60);
      const domain = env.SHIELD_DOMAIN || "zeaipc.info";
      let alias = generateShieldAlias(domain);
      for (let i = 0; i < 5; i++) {
        const exists = await env.DB.prepare("SELECT alias FROM email_aliases WHERE alias = ?").bind(alias).first();
        if (!exists) break;
        alias = generateShieldAlias(domain);
      }
      await env.DB.prepare(
        "INSERT INTO email_aliases (alias, user_id, label, status, forwarded_count, created_at) VALUES (?, ?, ?, 'active', 0, ?)"
      ).bind(alias, ctx.user.id, label, Math.floor(Date.now() / 1000)).run();
      return json({ ok: true, alias, label }, 201);
    }

    if (url.pathname === "/api/shield/toggle" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const b = (await req.json().catch(() => ({}))) as { alias?: string; status?: string };
      const next = b.status === "paused" ? "paused" : "active";
      await env.DB.prepare("UPDATE email_aliases SET status = ? WHERE alias = ? AND user_id = ?")
        .bind(next, b.alias || "", ctx.user.id).run();
      return json({ ok: true, status: next });
    }

    if (url.pathname === "/api/shield/delete" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const b = (await req.json().catch(() => ({}))) as { alias?: string };
      await env.DB.prepare("DELETE FROM email_aliases WHERE alias = ? AND user_id = ?")
        .bind(b.alias || "", ctx.user.id).run();
      return json({ ok: true });
    }

    // 9f. WebAuthn Passkey / Fingerprint APIs
    if (url.pathname === "/api/passkey/register/options" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const challenge = randomToken(32);
      const challJwt = await signJwt({ typ: "pkreg", uid: ctx.user.id, c: challenge, exp: Math.floor(Date.now() / 1000) + 300 }, env.JWT_SECRET);
      const rpId = url.hostname.endsWith(".zeaipc.in") ? "zeaipc.in" : url.hostname;
      return json(
        {
          challenge,
          rp: { id: rpId, name: "ZEAIPC Accounts" },
          user: { id: b64urlEncodeStr(ctx.user.id), name: ctx.user.email, displayName: ctx.user.name },
        },
        200,
        { "Set-Cookie": `zeaipc_pk=${encodeURIComponent(challJwt)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=300` }
      );
    }

    if (url.pathname === "/api/passkey/register/verify" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const pkCookie = getCookie(req, "zeaipc_pk") || "";
      const st = await verifyJwt(pkCookie, env.JWT_SECRET);
      if (!st || st.typ !== "pkreg" || st.uid !== ctx.user.id) return json({ error: "Passkey challenge expired." }, 400);
      const b = (await req.json().catch(() => ({}))) as { credential_id?: string; public_key_spki?: string; label?: string };
      if (!b.credential_id || !b.public_key_spki) return json({ error: "Missing passkey public key." }, 400);
      await env.DB.prepare(
        "INSERT OR REPLACE INTO passkeys (credential_id, user_id, public_key_spki, algorithm, label, created_at) VALUES (?, ?, ?, -7, ?, ?)"
      ).bind(b.credential_id, ctx.user.id, b.public_key_spki, (b.label || "Device Passkey").slice(0, 60), Math.floor(Date.now() / 1000)).run();
      return json({ ok: true }, 201, { "Set-Cookie": "zeaipc_pk=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });
    }

    if (url.pathname === "/api/passkey/auth/options" && req.method === "POST") {
      const challenge = randomToken(32);
      const challJwt = await signJwt({ typ: "pkauth", c: challenge, exp: Math.floor(Date.now() / 1000) + 300 }, env.JWT_SECRET);
      return json(
        { challenge, rpId: url.hostname.endsWith(".zeaipc.in") ? "zeaipc.in" : url.hostname },
        200,
        { "Set-Cookie": `zeaipc_pk=${encodeURIComponent(challJwt)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=300` }
      );
    }

    if (url.pathname === "/api/passkey/auth/verify" && req.method === "POST") {
      const pkCookie = getCookie(req, "zeaipc_pk") || "";
      const st = await verifyJwt(pkCookie, env.JWT_SECRET);
      if (!st || st.typ !== "pkauth") return json({ error: "Passkey challenge expired." }, 400);
      const b = (await req.json().catch(() => ({}))) as { id?: string; authenticatorData?: string; clientDataJSON?: string; signature?: string };
      if (!b.id || !b.authenticatorData || !b.clientDataJSON || !b.signature) return json({ error: "Invalid passkey assertion." }, 400);
      const row = await env.DB.prepare("SELECT user_id, public_key_spki FROM passkeys WHERE credential_id = ?")
        .bind(b.id).first<{ user_id: string; public_key_spki: string }>();
      if (!row) return json({ error: "Passkey not recognized." }, 401);
      const okSig = await verifyWebAuthnES256(row.public_key_spki, b.authenticatorData, b.clientDataJSON, b.signature);
      if (!okSig) return json({ error: "Passkey signature verification failed." }, 401);
      const firstConsole = await env.DB.prepare(
        "SELECT console_id FROM console_accounts WHERE user_id = ? AND status = 'active' ORDER BY created_at ASC LIMIT 1"
      ).bind(row.user_id).first<{ console_id: string }>();
      const { sid, maxAge } = await createSession(env, req, row.user_id, firstConsole?.console_id ?? null);
      return json({ ok: true }, 200, {
        "Set-Cookie": sessionCookie(env, sid, maxAge),
      });
    }

    if (url.pathname === "/api/passkey/delete" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const b = (await req.json().catch(() => ({}))) as { credential_id?: string };
      await env.DB.prepare("DELETE FROM passkeys WHERE credential_id = ? AND user_id = ?")
        .bind(b.credential_id || "", ctx.user.id).run();
      return json({ ok: true });
    }

    // 10. OAuth Client Manager UI & API (for "Continue with ZEAIPC" apps)
    if (url.pathname === "/developers/oauth" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return Response.redirect(`${env.ISSUER}/signin?return_to=/developers/oauth`, 302);
      const res = await env.DB.prepare(
        "SELECT client_id, app_name, redirect_uris FROM oauth_clients WHERE owner_user_id = ? ORDER BY created_at DESC"
      )
        .bind(ctx.user.id)
        .all<{ client_id: string; app_name: string; redirect_uris: string }>();
      return html(renderOAuthAppsPage(res.results || []));
    }

    if (url.pathname === "/api/oauth/clients" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "Unauthorized" }, 401);
      const body = (await req.json().catch(() => ({}))) as { app_name?: string; redirect_uris?: string[] };
      const appName = (body.app_name || "").trim().slice(0, 80);
      const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.filter((u) => u.startsWith("https://") || u.startsWith("http://localhost")) : [];
      if (!appName || !uris.length) return json({ error: "App name and at least one valid redirect URI required." }, 400);

      const clientId = "zapp_" + randomToken(10);
      const clientSecret = "zsec_" + randomToken(24);
      const secretHash = await sha256b64url(clientSecret);
      await env.DB.prepare(
        "INSERT INTO oauth_clients (client_id, client_secret_hash, app_name, redirect_uris, is_first_party, owner_user_id, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)"
      )
        .bind(clientId, secretHash, appName, JSON.stringify(uris), ctx.user.id, Math.floor(Date.now() / 1000))
        .run();

      return json({ ok: true, client_id: clientId, client_secret: clientSecret, redirect_uris: uris }, 201);
    }

    // 11. Silent SSO Session Check (auto-login across zeaipc.in, zeaipc.info, etc.)
    if (url.pathname === "/oauth/session" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ authenticated: false, user: null }, 200, cors);
      return json({
        authenticated: true,
        user: {
          sub: ctx.user.id,
          email: ctx.user.email,
          name: ctx.user.name,
          picture: (ctx.consoles.find((c) => c.console_id === ctx.session.active_console_id)?.picture) || ctx.user.picture,
          verified: !!ctx.user.email_verified,
          console_id: ctx.session.active_console_id,
          console_accounts: ctx.consoles,
          exp: ctx.session.expires_at,
        },
      }, 200, cors);
    }

    // 12. OAuth2 Authorization Endpoint ("Continue with ZEAIPC")
    if (url.pathname === "/oauth/authorize" && req.method === "GET") {
      const clientId = url.searchParams.get("client_id") || "";
      const redirectUri = url.searchParams.get("redirect_uri") || "";
      const scope = url.searchParams.get("scope") || "openid email profile";
      const state = url.searchParams.get("state") || "";
      const codeChallenge = url.searchParams.get("code_challenge") || "";
      const codeChallengeMethod = url.searchParams.get("code_challenge_method") || "S256";

      const client = await env.DB.prepare(
        "SELECT client_id, app_name, redirect_uris, is_first_party, require_console_id FROM oauth_clients WHERE client_id = ?"
      )
        .bind(clientId)
        .first<{ client_id: string; app_name: string; redirect_uris: string; is_first_party: number; require_console_id: number }>();
      if (!client) return json({ error: "invalid_client" }, 400);

      const allowedUris = JSON.parse(client.redirect_uris) as string[];
      if (!allowedUris.includes(redirectUri)) {
        return json({ error: "invalid_redirect_uri", error_description: "Redirect URI not registered for this client." }, 400);
      }
      if (!codeChallenge || codeChallengeMethod !== "S256") {
        return json({ error: "invalid_request", error_description: "PKCE S256 code_challenge is required." }, 400);
      }

      const ctx = await getSessionCtx(req, env);
      if (!ctx) {
        return Response.redirect(`${env.ISSUER}/signin?return_to=${encodeURIComponent(url.pathname + url.search)}`, 302);
      }

      // First-party apps with only 1 mode can auto-consent; otherwise show account/Console-ID picker!
      if (client.is_first_party && ctx.consoles.length === 0 && !client.require_console_id) {
        const code = await issueAuthCode(env, {
          clientId,
          userId: ctx.user.id,
          consoleId: null,
          redirectUri,
          scope,
          codeChallenge,
          codeChallengeMethod,
        });
        const back = new URL(redirectUri);
        back.searchParams.set("code", code);
        if (state) back.searchParams.set("state", state);
        return Response.redirect(back.toString(), 302);
      }

      return html(
        renderConsentPage({
          appName: client.app_name,
          clientId,
          redirectUri,
          scope,
          state,
          codeChallenge,
          codeChallengeMethod,
          user: ctx.user,
          consoles: ctx.consoles,
          requireConsoleId: !!client.require_console_id,
        })
      );
    }

    // 13. Consent Submit -> issue one-time Authorization Code
    if (url.pathname === "/oauth/consent" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return Response.redirect(`${env.ISSUER}/signin`, 302);
      const fd = await req.formData();
      const clientId = String(fd.get("client_id") || "");
      const redirectUri = String(fd.get("redirect_uri") || "");
      const scope = String(fd.get("scope") || "openid email profile");
      const state = String(fd.get("state") || "");
      const codeChallenge = String(fd.get("code_challenge") || "");
      const codeChallengeMethod = String(fd.get("code_challenge_method") || "S256");
      const selectedCid = String(fd.get("console_id") || "") || null;
      const hideEmail = String(fd.get("hide_email") || "0") === "1";
      let finalScope = scope;
      if (hideEmail) {
        const shieldDomain = env.SHIELD_DOMAIN || "zeaipc.info";
        let ex = await env.DB.prepare("SELECT alias FROM email_aliases WHERE user_id = ? AND client_id = ? AND status = 'active' LIMIT 1")
          .bind(ctx.user.id, clientId).first<{ alias: string }>();
        if (!ex) {
          const alias = generateShieldAlias(shieldDomain);
          await env.DB.prepare("INSERT INTO email_aliases (alias, user_id, label, client_id, status, forwarded_count, created_at) VALUES (?, ?, ?, ?, 'active', 0, ?)")
            .bind(alias, ctx.user.id, `OAuth: ${clientId}`, clientId, Math.floor(Date.now() / 1000)).run();
          ex = { alias };
        }
        finalScope = scope + " hide_email:" + ex.alias;
      }

      if (selectedCid && !ctx.consoles.some((c) => c.console_id === selectedCid)) {
        return json({ error: "invalid_console_id" }, 403);
      }

      const code = await issueAuthCode(env, {
        clientId,
        userId: ctx.user.id,
        consoleId: selectedCid,
        redirectUri,
        scope: finalScope,
        codeChallenge,
        codeChallengeMethod,
      });
      const back = new URL(redirectUri);
      back.searchParams.set("code", code);
      if (state) back.searchParams.set("state", state);
      return Response.redirect(back.toString(), 302);
    }

    // 14. OAuth2 Token Exchange (PKCE verified)
    if (url.pathname === "/oauth/token" && req.method === "POST") {
      const ct = req.headers.get("Content-Type") || "";
      let clientId = "", redirectUri = "", code = "", codeVerifier = "";
      if (ct.includes("application/json")) {
        const b = (await req.json().catch(() => ({}))) as Record<string, string>;
        clientId = b.client_id || "";
        redirectUri = b.redirect_uri || "";
        code = b.code || "";
        codeVerifier = b.code_verifier || "";
      } else {
        const fd = await req.formData();
        clientId = String(fd.get("client_id") || "");
        redirectUri = String(fd.get("redirect_uri") || "");
        code = String(fd.get("code") || "");
        codeVerifier = String(fd.get("code_verifier") || "");
      }

      const codeHash = await sha256b64url(code);
      const now = Math.floor(Date.now() / 1000);
      const row = await env.DB.prepare(
        "SELECT * FROM auth_codes WHERE code_hash = ? AND used = 0 AND expires_at > ?"
      )
        .bind(codeHash, now)
        .first<{
          code_hash: string;
          client_id: string;
          user_id: string;
          console_id: string | null;
          redirect_uri: string;
          scope: string;
          code_challenge: string;
        }>();

      if (!row || row.client_id !== clientId || row.redirect_uri !== redirectUri) {
        return json({ error: "invalid_grant", error_description: "Code invalid or expired." }, 400, cors);
      }
      if ((await sha256b64url(codeVerifier)) !== row.code_challenge) {
        return json({ error: "invalid_grant", error_description: "PKCE verification failed." }, 400, cors);
      }

      await env.DB.prepare("UPDATE auth_codes SET used = 1 WHERE code_hash = ?").bind(codeHash).run();

      const user = await env.DB.prepare(
        "SELECT id, email, name, picture, email_verified, (CASE WHEN password_hash IS NOT NULL AND password_hash != '' THEN 1 ELSE 0 END) AS has_password FROM users WHERE id = ?"
      )
        .bind(row.user_id)
        .first<UserRow>();
      if (!user) return json({ error: "user_not_found" }, 400, cors);

      let finalPic = user.picture;
      if (row.console_id) {
        const cp = await env.DB.prepare("SELECT picture FROM console_accounts WHERE console_id = ?")
          .bind(row.console_id).first<{ picture: string }>();
        if (cp?.picture) finalPic = cp.picture;
      }
      const hideMatch = (row.scope || "").match(/hide_email:([^\s]+)/);
      const tokenEmail = hideMatch ? hideMatch[1] : user.email;
      const exp = now + 3600;
      const claims = {
        iss: env.ISSUER,
        aud: clientId,
        sub: user.id,
        email: tokenEmail,
        name: user.name,
        picture: finalPic,
        email_verified: !!user.email_verified,
        console_id: row.console_id,
        iat: now,
        exp,
      };
      const accessToken = await signJwt({ ...claims, typ: "access" }, env.JWT_SECRET);
      const idToken = await signJwt({ ...claims, typ: "id" }, env.JWT_SECRET);

      return json({
        token_type: "Bearer",
        expires_in: 3600,
        access_token: accessToken,
        id_token: idToken,
        user: {
          sub: user.id,
          email: tokenEmail,
          name: user.name,
          picture: finalPic,
          verified: !!user.email_verified,
          console_id: row.console_id,
          exp,
        },
      }, 200, cors);
    }

    // 15. UserInfo Endpoint (Bearer JWT)
    if (url.pathname === "/oauth/userinfo" && req.method === "GET") {
      const auth = req.headers.get("Authorization") || "";
      const tok = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      const payload = await verifyJwt(tok, env.JWT_SECRET);
      if (!payload) return json({ error: "invalid_token" }, 401, cors);
      return json(payload, 200, cors);
    }

    // 16. Single Sign-Out
    if (url.pathname === "/oauth/logout" && req.method === "GET") {
      const sid = getCookie(req, COOKIE_NAME);
      if (sid) {
        await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
      }
      const next = url.searchParams.get("post_logout_redirect_uri") || "https://zeaipc.in/";
      const safeNext = isAllowedOrigin(next) ? next : "https://zeaipc.in/";
      return new Response(null, {
        status: 302,
        headers: {
          Location: safeNext,
          "Set-Cookie": clearCookie(env),
        },
      });
    }

    // Live Shield Mail provider self-test endpoint (Resend primary, Brevo fallback)
    if (url.pathname === "/api/shield/test" && (req.method === "GET" || req.method === "POST")) {
      const sess = await getSessionCtx(req, env);
      if (!sess) return json({ ok: false, error: "unauthorized" }, 401, cors);

      const resendKey = (env.RESEND_API_KEY || "").trim();
      const brevoKey = (env.BREVO_API_KEY || "").trim();
      const senderEmail = (env.RESEND_SENDER_EMAIL || env.BREVO_SENDER_EMAIL || "relay@zeaipc.info").trim();
      const senderName = (env.RESEND_SENDER_NAME || env.BREVO_SENDER_NAME || "ZEAIPC Shield Mail").trim();
      const htmlContent = buildShieldHtmlEmail({
        alias: "self-test@zeaipc.info",
        fromOrig: senderEmail,
        subject: "ZEAIPC Shield Mail Self-Check",
        bodyHtml: `<p>Your ZEAIPC Shield Mail email relay is working properly.</p>`,
      });
      const textContent = "Your ZEAIPC Shield Mail email relay is working properly.";

      if (resendKey) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: `${senderName} <${senderEmail}>`,
            to: [sess.user.email],
            subject: "[Shield Test] ZEAIPC Resend Self-Check",
            html: htmlContent,
            text: textContent,
          }),
        });
        const raw = await res.text().catch(() => "");
        return json({
          provider: "resend",
          ok: res.ok,
          status: res.status,
          senderEmail,
          keyPrefix: resendKey.slice(0, 6) + "...",
          to: sess.user.email,
          response: raw,
        }, 200, cors);
      }

      if (brevoKey) {
        const res = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            "api-key": brevoKey,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            sender: { name: senderName, email: senderEmail },
            to: [{ email: sess.user.email }],
            subject: "[Shield Test] ZEAIPC Brevo Self-Check",
            htmlContent,
            textContent,
          }),
        });
        const raw = await res.text().catch(() => "");
        return json({
          provider: "brevo",
          ok: res.ok,
          status: res.status,
          senderEmail,
          keyPrefix: brevoKey.slice(0, 8) + "...",
          to: sess.user.email,
          response: raw,
        }, 200, cors);
      }

      return json({
        ok: false,
        error: "NO_EMAIL_API_KEY_SET",
        hint: "Set RESEND_API_KEY (recommended) in Cloudflare Worker Secrets.",
      }, 200, cors);
    }

    return json({ error: "not_found" }, 404, cors);
  },
  async email(message: ForwardableEmailMessage, env: Env): Promise<void> {
    await handleIncomingEmail(message, env);
  },
};

function b64urlEncodeStr(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Zero-dependency MIME parser helpers for ZEAIPC Shield Mail
function escapeEmailHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function splitHeaderAndBody(raw: string): { headers: Record<string, string>; body: string } {
  const normalized = raw.replace(/\r\n/g, "\n");
  const sep = normalized.indexOf("\n\n");
  if (sep === -1) return { headers: {}, body: normalized };
  const rawHeaders = normalized.slice(0, sep);
  const body = normalized.slice(sep + 2);
  const unfolded = rawHeaders.replace(/\n[ \t]+/g, " ");
  const headers: Record<string, string> = {};
  for (const line of unfolded.split("\n")) {
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const k = line.slice(0, colon).trim().toLowerCase();
    const v = line.slice(colon + 1).trim();
    if (!headers[k]) headers[k] = v;
  }
  return { headers, body };
}

function getBoundary(contentType: string): string | null {
  const m = contentType.match(/boundary\s*=\s*(?:"([^"]+)"|([^\s;]+))/i);
  return m ? (m[1] || m[2] || "").trim() || null : null;
}

function decodeQuotedPrintableUtf8(input: string): string {
  const cleaned = input.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
      bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const code = cleaned.charCodeAt(i);
      if (code < 128) {
        bytes.push(code);
      } else {
        const enc = new TextEncoder().encode(cleaned[i]);
        for (const b of enc) bytes.push(b);
      }
    }
  }
  try {
    return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
  } catch {
    return cleaned;
  }
}

function decodeBase64Utf8(input: string): string {
  const clean = input.replace(/[^A-Za-z0-9+/=]/g, "");
  try {
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return input;
  }
}

function decodeTransferEncoding(body: string, encoding: string): string {
  const enc = (encoding || "").toLowerCase().trim();
  if (enc === "base64") return decodeBase64Utf8(body);
  if (enc === "quoted-printable") return decodeQuotedPrintableUtf8(body);
  return body;
}

function parseMimeEmail(raw: string, depth = 0): { text: string; html: string } {
  if (depth > 5) return { text: "", html: "" };
  const { headers, body } = splitHeaderAndBody(raw);
  const ct = (headers["content-type"] || "text/plain").toLowerCase();
  const cte = headers["content-transfer-encoding"] || "";

  if (ct.includes("multipart/")) {
    const boundary = getBoundary(headers["content-type"] || "");
    if (!boundary) return { text: body.trim(), html: "" };
    const parts = body.split(`--${boundary}`);
    let text = "";
    let html = "";
    for (let i = 1; i < parts.length; i++) {
      let part = parts[i];
      if (part.startsWith("--")) break;
      part = part.replace(/^\r?\n/, "");
      const parsed = parseMimeEmail(part, depth + 1);
      if (!text && parsed.text) text = parsed.text;
      if (!html && parsed.html) html = parsed.html;
      if (text && html) break;
    }
    return { text, html };
  }

  const decoded = decodeTransferEncoding(body, cte).trim();
  if (ct.includes("text/html")) return { text: "", html: decoded };
  if (ct.includes("text/plain")) return { text: decoded, html: "" };
  return { text: "", html: "" };
}

function buildShieldHtmlEmail(params: {
  alias: string;
  fromOrig: string;
  subject: string;
  bodyHtml: string;
}): string {
  const logoUrl = "https://accounts.zeaipc.in/images/zeaipc.png";
  const safeAlias = escapeEmailHtml(params.alias);
  const safeFrom = escapeEmailHtml(params.fromOrig);
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f7fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f7fb;padding:20px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="padding:16px 20px;background:#0b1220;color:#f8fafc;">
              <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
                <tr>
                  <td width="44" valign="middle">
                    <img src="${logoUrl}" alt="ZEAIPC" width="36" height="36" style="display:block;border-radius:50%;border:2px solid #22c55e;background:#ffffff;">
                  </td>
                  <td valign="middle" style="padding-left:10px;">
                    <div style="font-size:15px;font-weight:700;letter-spacing:0.2px;color:#ffffff;">ZEAIPC Shield Mail</div>
                    <div style="font-size:12px;color:#94a3b8;">Forwarded privately to protect your real email</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:12px 20px;background:#eef6ff;border-bottom:1px solid #dbeafe;font-size:12.5px;line-height:1.55;color:#1e3a8a;">
              <div><strong>From:</strong> ${safeFrom}</div>
              <div><strong>Alias:</strong> ${safeAlias}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px;font-size:14px;line-height:1.6;color:#111827;word-break:break-word;">
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:14px 20px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11.5px;line-height:1.5;color:#64748b;text-align:center;">
              Protected by <a href="https://accounts.zeaipc.in" style="color:#2563eb;text-decoration:none;font-weight:600;">ZEAIPC Shield Mail</a>. Don't reply directly if you want to keep your real email address private.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// Cloudflare Email Worker handler for ZEAIPC Shield Mail (*@zeaipc.info -> Resend primary, Brevo optional, safe native forward fallback)
async function handleIncomingEmail(message: ForwardableEmailMessage, env: Env): Promise<void> {
  const toAddr = (message.to || "").trim().toLowerCase();
  const row = await env.DB.prepare(
    "SELECT a.alias, a.status, u.email AS owner_email FROM email_aliases a JOIN users u ON u.id = a.user_id WHERE LOWER(a.alias) = ?"
  ).bind(toAddr).first<{ alias: string; status: string; owner_email: string }>();

  if (!row || row.status !== "active") {
    message.setReject("Shield Mail alias is inactive or does not exist.");
    return;
  }

  const resendKey = (env.RESEND_API_KEY || "").trim();
  const brevoKey = (env.BREVO_API_KEY || "").trim();
  const senderEmail = (env.RESEND_SENDER_EMAIL || env.BREVO_SENDER_EMAIL || "relay@zeaipc.info").trim();
  const senderName = (env.RESEND_SENDER_NAME || env.BREVO_SENDER_NAME || "ZEAIPC Shield Mail").trim();

  const rawText = await new Response(message.raw).text();
  const subject = message.headers.get("subject") || "(No subject)";
  const fromOrig = message.from || "unknown@sender";
  const parsed = parseMimeEmail(rawText);
  const cleanText = (parsed.text || parsed.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || "(Empty email body)").slice(0, 40000);
  const bodyHtml = parsed.html
    ? parsed.html.slice(0, 100000)
    : `<div style="white-space:pre-wrap;">${escapeEmailHtml(cleanText)}</div>`;
  const htmlContent = buildShieldHtmlEmail({
    alias: row.alias,
    fromOrig,
    subject,
    bodyHtml,
  });
  const textContent = `Forwarded privately by ZEAIPC Shield Mail\nFrom: ${fromOrig}\nAlias: ${row.alias}\n\n---\n${cleanText}`;

  // 1. Primary: Resend API (free tier 3,000 emails/month, zero Read-only lock issues)
  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: `${senderName} <${senderEmail}>`,
          to: [row.owner_email],
          subject: `[Shield: ${row.alias}] ${subject}`,
          html: htmlContent,
          text: textContent,
        }),
      });
      if (res.ok) {
        await env.DB.prepare("UPDATE email_aliases SET forwarded_count = forwarded_count + 1 WHERE alias = ?")
          .bind(row.alias).run();
        return;
      }
      console.error("Resend Shield Mail failed:", res.status, await res.text().catch(() => ""));
    } catch (err) {
      console.error("Resend Shield Mail exception:", err);
    }
  }

  // 2. Optional legacy: Brevo API
  if (brevoKey) {
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: row.owner_email }],
          subject: `[Shield: ${row.alias}] ${subject}`,
          htmlContent,
          textContent,
        }),
      });
      if (res.ok) {
        await env.DB.prepare("UPDATE email_aliases SET forwarded_count = forwarded_count + 1 WHERE alias = ?")
          .bind(row.alias).run();
        return;
      }
      console.error("Brevo Shield Mail failed:", res.status, await res.text().catch(() => ""));
    } catch (err) {
      console.error("Brevo Shield Mail exception:", err);
    }
  }

  // 3. Safe fallback: Cloudflare native forwarding (ensures OTP emails are never silently dropped)
  await message.forward(row.owner_email);
  await env.DB.prepare("UPDATE email_aliases SET forwarded_count = forwarded_count + 1 WHERE alias = ?")
    .bind(row.alias).run();
}
