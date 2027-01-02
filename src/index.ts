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
import { buildSamlMetadata, buildSignedSamlResponse, parseSamlRequest, renderSamlPostForm } from "./saml";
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
  ADMIN_CONSOLE_ID?: string;
  RESEND_API_KEY?: string;
  RESEND_SENDER_EMAIL?: string;
  RESEND_SENDER_NAME?: string;
  BREVO_API_KEY?: string;
  BREVO_SENDER_EMAIL?: string;
  BREVO_SENDER_NAME?: string;
  SAML_CERT_PEM?: string;
  SAML_PRIVATE_KEY_PEM?: string;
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
  const now = Math.floor(Date.now() / 1000);
  type SessRow = { id: string; user_id: string; active_console_id: string | null; expires_at: number };
  let sess: SessRow | null = null;

  if (sid) {
    sess = await env.DB.prepare(
      "SELECT id, user_id, active_console_id, expires_at FROM sessions WHERE id = ? AND expires_at > ?"
    )
      .bind(sid, now)
      .first<SessRow>();
  }

  // Native apps: "Authorization: Bearer <access_token>" (ZEAIPC JWT, typ access/id) — cookie ke bina bhi chalega.
  if (!sess) {
    const auth = req.headers.get("Authorization") || "";
    const tok = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    if (!tok) return null;
    const payload = await verifyJwt(tok, env.JWT_SECRET);
    if (!payload || typeof payload.sub !== "string" || !payload.sub) return null;
    const typ = String(payload.typ || "");
    if (typ !== "access" && typ !== "id") return null;
    const uid = payload.sub;
    const row = await env.DB.prepare(
      "SELECT id, user_id, active_console_id, expires_at FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC LIMIT 1"
    )
      .bind(uid, now)
      .first<SessRow>();
    if (row) {
      sess = row;
    } else {
      sess = {
        id: "bearer:" + uid,
        user_id: uid,
        active_console_id: typeof payload.console_id === "string" && payload.console_id ? payload.console_id : null,
        expires_at: typeof payload.exp === "number" ? payload.exp : now + 3600,
      };
    }
  }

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

  const consoles = consolesRes.results || [];
  // active_console_id null ho par user ke paas active Console ID hai — pehle wale par set kar do.
  await ensureActiveConsole(env, sess, consoles);

  return { session: sess, user, consoles };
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

/** Naya user bante hi ek unique ZEA-XXXX-XXXX Console ID bana kar console_accounts me daal do. */
async function createConsoleIdForUser(env: Env, userId: string, label: string = "Personal"): Promise<string> {
  let cid = generateConsoleId();
  for (let i = 0; i < 8; i++) {
    const exists = await env.DB.prepare("SELECT console_id FROM console_accounts WHERE console_id = ?").bind(cid).first();
    if (!exists) break;
    cid = generateConsoleId();
  }
  await env.DB.prepare(
    "INSERT INTO console_accounts (console_id, user_id, label, status, created_at) VALUES (?, ?, ?, 'active', ?)"
  )
    .bind(cid, userId, label, Math.floor(Date.now() / 1000))
    .run();
  return cid;
}

/** Session ka active Console ID null ho par user ke paas active console ho — pehle wale par auto-fallback. */
async function ensureActiveConsole(env: Env, sess: { id: string; active_console_id: string | null }, consoles: { console_id: string }[]): Promise<string | null> {
  if (sess.active_console_id) return sess.active_console_id;
  const first = consoles[0]?.console_id || null;
  if (first) {
    sess.active_console_id = first;
    await env.DB.prepare("UPDATE sessions SET active_console_id = ? WHERE id = ?").bind(first, sess.id).run().catch(() => {});
  }
  return first;
}

/** D1 table/column missing ho to saaf message (silent fail nahi). */
function dbMissing(cors: Record<string, string>, what: string, err: unknown) {
  return json(
    { error: `Storage missing: ${what}. D1 migration chalayein (npx wrangler d1 execute zeaipc-accounts-db --remote --file=./migrations/0004_shield_and_passkeys.sql).`, detail: String(err).slice(0, 200) },
    500,
    cors
  );
}

/** WebAuthn rpId: env.RP_ID (e.g. zeaipc.in) agar hostname ka valid suffix ho, warna actual hostname. */
function webauthnRpId(env: Env, url: URL): string {
  const configured = String(env.RP_ID || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const host = url.hostname.toLowerCase();
  if (configured && (host === configured || host.endsWith("." + configured))) return configured;
  return host;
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

    // 1b. robots.txt — auth / OAuth / SAML endpoints ko search engines se door rakho
    if (url.pathname === "/robots.txt") {
      return new Response("User-agent: *\nDisallow: /\n", {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
      });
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
      // Optional tables — missing ho to hub phir bhi khule (empty list ke saath).
      const aRes = await env.DB.prepare(
        "SELECT alias, label, status, forwarded_count FROM email_aliases WHERE user_id = ? ORDER BY created_at DESC"
      ).bind(ctx.user.id).all<AliasRow>().catch(() => ({ results: [] as AliasRow[] }));
      const pRes = await env.DB.prepare(
        "SELECT credential_id, label, created_at FROM passkeys WHERE user_id = ? ORDER BY created_at DESC"
      ).bind(ctx.user.id).all<PasskeyRow>().catch(() => ({ results: [] as PasskeyRow[] }));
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

      // Naye account ke liye turant ek Console ID bana do (session bhi usi par).
      const consoleId = await createConsoleIdForUser(env, userId, "Personal");
      const { sid, maxAge } = await createSession(env, req, userId, consoleId);
      return json(
        { ok: true, user: { id: userId, email, name }, console_id: consoleId },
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
      let createdConsoleId: string | null = null;
      if (!user) {
        userId = "usr_" + randomToken(12);
        await env.DB.prepare(
          "INSERT INTO users (id, email, name, google_sub, picture, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
          .bind(userId, email, profile.name || email, profile.sub, profile.picture || "", profile.email_verified ? 1 : 0, now, now)
          .run();
        // Naye Google account ke liye bhi turant ek Console ID bana do.
        createdConsoleId = await createConsoleIdForUser(env, userId, "Personal");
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

      const { sid, maxAge } = await createSession(env, req, userId, firstConsole?.console_id ?? createdConsoleId ?? null);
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

    // 8b. Native Android Zero-Chrome Google Sign-In — POST { id_token }
    if (url.pathname === "/api/auth/google/mobile" && req.method === "POST") {
      const body = (await req.json().catch(() => ({}))) as { id_token?: string };
      const idToken = (body.id_token || "").trim();
      if (!idToken) return json({ error: "id_token required" }, 400, cors);

      // Google tokeninfo se id_token verify karo
      let info: any = null;
      try {
        const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
        if (res.ok) info = await res.json();
      } catch {
        info = null;
      }
      if (!info || !info.sub || !info.email) {
        return json({ error: "Invalid Google id_token" }, 401, cors);
      }
      if (String(info.aud || "") !== String(env.GOOGLE_CLIENT_ID || "")) {
        return json({ error: "Google token audience mismatch" }, 401, cors);
      }
      if (String(info.email_verified) === "false") {
        return json({ error: "Google email not verified" }, 401, cors);
      }

      const email = String(info.email).toLowerCase();
      const now = Math.floor(Date.now() / 1000);
      const gsub = String(info.sub);

      let user = await env.DB.prepare("SELECT id FROM users WHERE email = ? OR google_sub = ?")
        .bind(email, gsub)
        .first<{ id: string }>();

      let userId: string;
      let createdConsoleId: string | null = null;
      if (!user) {
        userId = "usr_" + randomToken(12);
        await env.DB.prepare(
          "INSERT INTO users (id, email, name, google_sub, picture, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
          .bind(userId, email, info.name || email, gsub, info.picture || "", 1, now, now)
          .run();
        // Naye Google account ke liye turant ek unique ZEA-XXXX-XXXX Console ID
        createdConsoleId = await createConsoleIdForUser(env, userId, "Personal");
      } else {
        userId = user.id;
        await env.DB.prepare(
          "UPDATE users SET google_sub = ?, picture = COALESCE(NULLIF(?, ''), picture), email_verified = 1, updated_at = ? WHERE id = ?"
        )
          .bind(gsub, info.picture || "", now, userId)
          .run();
      }

      const firstConsole = await env.DB.prepare(
        "SELECT console_id FROM console_accounts WHERE user_id = ? AND status = 'active' ORDER BY created_at ASC LIMIT 1"
      )
        .bind(userId)
        .first<{ console_id: string }>();
      const activeCid = firstConsole?.console_id ?? createdConsoleId ?? null;

      // D1 session + .zeaipc.in cookie
      const { sid, maxAge } = await createSession(env, req, userId, activeCid);

      const uRow = await env.DB.prepare(
        "SELECT id, email, name, picture, email_verified, (CASE WHEN password_hash IS NOT NULL AND password_hash != '' THEN 1 ELSE 0 END) AS has_password FROM users WHERE id = ?"
      )
        .bind(userId)
        .first<UserRow>();
      const adminInfo = await getAdminAccess(env, activeCid);
      const exp = now + 3600;
      const claims = {
        iss: env.ISSUER,
        aud: "zeaipc-mobile",
        sub: userId,
        email,
        name: uRow?.name ?? (info.name || email),
        picture: uRow?.picture ?? (info.picture || ""),
        email_verified: true,
        console_id: activeCid,
        is_admin: adminInfo.is_admin,
        role: adminInfo.is_admin ? "ADMIN" : "USER",
        admin_access_level: adminInfo.access_level,
        admin_permissions: adminInfo.permissions,
        iat: now,
        exp,
      };
      const accessToken = await signJwt({ ...claims, typ: "access" }, env.JWT_SECRET);

      return json(
        {
          ok: true,
          access_token: accessToken,
          expires_in: 3600,
          user: {
            sub: userId,
            email,
            name: uRow?.name ?? (info.name || email),
            picture: uRow?.picture ?? (info.picture || ""),
            email_verified: true,
            console_id: activeCid,
            is_admin: adminInfo.is_admin,
            role: adminInfo.is_admin ? "ADMIN" : "USER",
            admin_access_level: adminInfo.access_level,
            admin_permissions: adminInfo.permissions,
          },
          console_id: activeCid,
          is_admin: adminInfo.is_admin,
          role: adminInfo.is_admin ? "ADMIN" : "USER",
          admin_access_level: adminInfo.access_level,
          admin_permissions: adminInfo.permissions,
        },
        200,
        { ...cors, "Set-Cookie": sessionCookie(env, sid, maxAge) }
      );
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
      try {
        await env.DB.prepare(
          "INSERT INTO email_aliases (alias, user_id, label, status, forwarded_count, created_at) VALUES (?, ?, ?, 'active', 0, ?)"
        ).bind(alias, ctx.user.id, label, Math.floor(Date.now() / 1000)).run();
      } catch (err) {
        return dbMissing(cors, "email_aliases (migration 0004)", err);
      }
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
      const rpId = webauthnRpId(env, url);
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
        { challenge, rpId: webauthnRpId(env, url) },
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
          is_admin: (await getAdminAccess(env, ctx.session.active_console_id)).is_admin,
          role: (await getAdminAccess(env, ctx.session.active_console_id)).is_admin ? "ADMIN" : "USER",
          admin_access_level: (await getAdminAccess(env, ctx.session.active_console_id)).access_level,
          admin_permissions: (await getAdminAccess(env, ctx.session.active_console_id)).permissions,
          exp: ctx.session.expires_at,
        },
      }, 200, cors);
    }

    // 11b. Session info API (active Console ID auto-fallback ke saath)
    if (url.pathname === "/api/session" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ authenticated: false, user: null, consoles: [], active_console_id: null }, 200, cors);
      const adminInfo = await getAdminAccess(env, ctx.session.active_console_id);
      return json(
        {
          authenticated: true,
          user: {
            sub: ctx.user.id,
            email: ctx.user.email,
            name: ctx.user.name,
            picture: ctx.user.picture,
            console_id: ctx.session.active_console_id,
            is_admin: adminInfo.is_admin,
            role: adminInfo.is_admin ? "ADMIN" : "USER",
            admin_access_level: adminInfo.access_level,
            admin_permissions: adminInfo.permissions,
          },
          consoles: ctx.consoles,
          active_console_id: ctx.session.active_console_id,
        },
        200,
        cors
      );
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
        "SELECT client_id, app_name, redirect_uris, is_first_party, require_console_id, owner_user_id FROM oauth_clients WHERE client_id = ?"
      )
        .bind(clientId)
        .first<{ client_id: string; app_name: string; redirect_uris: string; is_first_party: number; require_console_id: number; owner_user_id?: string | null }>();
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

      let branding: any = null;
      if (!client.is_first_party && client.owner_user_id) {
        branding = await env.DB.prepare(
          "SELECT app_name, logo_url, privacy_url, terms_url, support_email FROM oauth_branding WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1"
        ).bind(client.owner_user_id).first().catch(() => null);
      }

      return html(
        renderConsentPage({
          appName: (branding && branding.app_name) || client.app_name,
          appLogo: (branding && branding.logo_url) || "",
          privacyUrl: (branding && branding.privacy_url) || "",
          termsUrl: (branding && branding.terms_url) || "",
          supportEmail: (branding && branding.support_email) || "",
          isFirstParty: Boolean(client.is_first_party),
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
      let selectedCid = String(fd.get("console_id") || "").trim() || null;
      if (!selectedCid) selectedCid = ctx.session.active_console_id || ctx.consoles[0]?.console_id || null;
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
      let effectiveCid = row.console_id;
      if (!effectiveCid) {
        const fc = await env.DB.prepare("SELECT console_id FROM console_accounts WHERE user_id = ? AND status = 'active' ORDER BY created_at ASC LIMIT 1")
          .bind(user.id).first<{ console_id: string }>();
        effectiveCid = fc?.console_id || null;
        // Session row me bhi active_console_id set kar do taaki agli baar wahi use ho.
        if (effectiveCid) {
          await env.DB.prepare("UPDATE sessions SET active_console_id = ? WHERE user_id = ? AND active_console_id IS NULL")
            .bind(effectiveCid, user.id).run().catch(() => {});
        }
      }
      const adminInfo = await getAdminAccess(env, effectiveCid);
      const claims = {
        iss: env.ISSUER,
        aud: clientId,
        sub: user.id,
        email: tokenEmail,
        name: user.name,
        picture: finalPic,
        email_verified: !!user.email_verified,
        console_id: effectiveCid,
        is_admin: adminInfo.is_admin,
        role: adminInfo.is_admin ? "ADMIN" : "USER",
        admin_access_level: adminInfo.access_level,
        admin_permissions: adminInfo.permissions,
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
          console_id: effectiveCid,
          is_admin: adminInfo.is_admin,
          role: adminInfo.is_admin ? "ADMIN" : "USER",
          admin_access_level: adminInfo.access_level,
          admin_permissions: adminInfo.permissions,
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
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ ok: false, error: "unauthorized" }, 401, cors);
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
          headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: `${senderName} <${senderEmail}>`,
            to: [ctx.user.email],
            subject: "[Shield Test] ZEAIPC Resend Self-Check",
            html: htmlContent,
            text: textContent,
          }),
        });
        const raw = await res.text().catch(() => "");
        return json({ provider: "resend", ok: res.ok, status: res.status, senderEmail, keyPrefix: resendKey.slice(0, 6) + "...", to: ctx.user.email, response: raw }, 200, cors);
      }
      if (brevoKey) {
        const res = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: { "api-key": brevoKey, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            sender: { name: senderName, email: senderEmail },
            to: [{ email: ctx.user.email }],
            subject: "[Shield Test] ZEAIPC Brevo Self-Check",
            htmlContent,
            textContent,
          }),
        });
        const raw = await res.text().catch(() => "");
        return json({ provider: "brevo", ok: res.ok, status: res.status, senderEmail, keyPrefix: brevoKey.slice(0, 8) + "...", to: ctx.user.email, response: raw }, 200, cors);
      }
      return json({ ok: false, error: "NO_EMAIL_API_KEY_SET" }, 200, cors);
    }

    // === v4 Feature 1: Shield Mail In-App OTP Viewer + Safe Reply Proxy ===
    if (url.pathname === "/api/shield/messages" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const res = await env.DB.prepare(
        "SELECT id, alias, from_addr, subject, snippet, otp_code, created_at FROM shield_messages WHERE user_id = ? ORDER BY created_at DESC LIMIT 20"
      ).bind(ctx.user.id).all();
      return json({ messages: res.results || [] }, 200, cors);
    }

    if (url.pathname.startsWith("/api/shield/messages/") && req.method === "DELETE") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const id = decodeURIComponent(url.pathname.split("/").pop() || "");
      await env.DB.prepare("DELETE FROM shield_messages WHERE id = ? AND user_id = ?").bind(id, ctx.user.id).run();
      return json({ ok: true }, 200, cors);
    }

    if (url.pathname === "/api/shield/reply" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const body = await req.json<any>().catch(() => ({}));
      const alias = String(body.alias || "").trim().toLowerCase();
      const to = String(body.to || "").trim();
      const subject = String(body.subject || "Re: Shield Mail").trim().slice(0, 200);
      const text = String(body.text || "").trim().slice(0, 8000);
      if (!alias || !to || !to.includes("@") || !text) {
        return json({ error: "alias, valid recipient email, and message text are required" }, 400, cors);
      }
      const owned = await env.DB.prepare(
        "SELECT alias, status FROM email_aliases WHERE LOWER(alias) = ? AND user_id = ?"
      ).bind(alias, ctx.user.id).first<{ alias: string; status: string }>();
      if (!owned || owned.status !== "active") {
        return json({ error: "Active Shield Mail alias not found" }, 403, cors);
      }
      const resendKey = (env.RESEND_API_KEY || "").trim();
      if (!resendKey) {
        return json({ error: "RESEND_API_KEY is not configured for Safe Reply" }, 400, cors);
      }
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: `ZEAIPC Shield <${owned.alias}>`,
          to: [to],
          subject,
          text,
          html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:14px;line-height:1.6;color:#111827;white-space:pre-wrap;">${escapeEmailHtml(text)}</div>`,
        }),
      });
      if (!res.ok) {
        const err = await res.text().catch(() => "");
        return json({ error: "Reply failed", status: res.status, details: err }, 502, cors);
      }
      return json({ ok: true, from: owned.alias, to }, 200, cors);
    }

    // === v4 Feature 2: ZEAIPC 2FA (TOTP RFC 6238 + Recovery Codes) ===
    if (url.pathname === "/api/2fa/status" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      try {
        const row = await env.DB.prepare(
          "SELECT enabled, recovery_hashes FROM user_totp WHERE user_id = ?"
        ).bind(ctx.user.id).first<{ enabled: number; recovery_hashes: string }>();
        let remaining = 0;
        try { remaining = JSON.parse(row?.recovery_hashes || "[]").length; } catch {}
        return json({ enabled: !!(row && row.enabled === 1), remainingRecoveryCodes: remaining }, 200, cors);
    
      } catch (err) {
        return dbMissing(cors, "user_totp (migration 0004)", err);
      }
    }
    if (url.pathname === "/api/2fa/setup" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      try {
        const secretBytes = new Uint8Array(20);
        crypto.getRandomValues(secretBytes);
        const secretB32 = base32Encode(secretBytes);
        const now = Math.floor(Date.now() / 1000);
        await env.DB.prepare(
          "INSERT INTO user_totp (user_id, secret_b32, enabled, recovery_hashes, created_at, updated_at) VALUES (?, ?, 0, '[]', ?, ?) ON CONFLICT(user_id) DO UPDATE SET secret_b32 = excluded.secret_b32, enabled = 0, recovery_hashes = '[]', updated_at = excluded.updated_at"
        ).bind(ctx.user.id, secretB32, now, now).run();
        const label = encodeURIComponent(`ZEAIPC:${ctx.user.email}`);
        const otpauthUri = `otpauth://totp/${label}?secret=${secretB32}&issuer=ZEAIPC&digits=6&period=30`;
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(otpauthUri)}`;
        return json({ secret: secretB32, otpauthUri, qrUrl }, 200, cors);
    
      } catch (err) {
        return dbMissing(cors, "user_totp (migration 0004)", err);
      }
    }
    if (url.pathname === "/api/2fa/enable" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      try {
        const body = await req.json<any>().catch(() => ({}));
        const code = String(body.code || "").replace(/\s+/g, "");
        const row = await env.DB.prepare(
          "SELECT secret_b32 FROM user_totp WHERE user_id = ?"
        ).bind(ctx.user.id).first<{ secret_b32: string }>();
        if (!row) return json({ error: "Start 2FA setup first" }, 400, cors);
        const ok = await verifyTotpCode(row.secret_b32, code);
        if (!ok) return json({ error: "Invalid 6-digit authenticator code" }, 400, cors);

        const recoveryCodes: string[] = [];
        const recoveryHashes: string[] = [];
        for (let i = 0; i < 8; i++) {
          const b = new Uint8Array(5);
          crypto.getRandomValues(b);
          const rc = Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
          const fmt = `${rc.slice(0, 5)}-${rc.slice(5)}`;
          recoveryCodes.push(fmt);
          recoveryHashes.push(await sha256Hex(fmt));
        }
        const now = Math.floor(Date.now() / 1000);
        await env.DB.prepare(
          "UPDATE user_totp SET enabled = 1, recovery_hashes = ?, updated_at = ? WHERE user_id = ?"
        ).bind(JSON.stringify(recoveryHashes), now, ctx.user.id).run();
        return json({ ok: true, enabled: true, recoveryCodes }, 200, cors);
    
      } catch (err) {
        return dbMissing(cors, "user_totp (migration 0004)", err);
      }
    }
    if (url.pathname === "/api/2fa/disable" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      try {
        const body = await req.json<any>().catch(() => ({}));
        const code = String(body.code || "").trim().toUpperCase();
        const row = await env.DB.prepare(
          "SELECT secret_b32, recovery_hashes FROM user_totp WHERE user_id = ?"
        ).bind(ctx.user.id).first<{ secret_b32: string; recovery_hashes: string }>();
        if (!row) return json({ ok: true, enabled: false }, 200, cors);
        const totpOk = /^\d{6}$/.test(code) ? await verifyTotpCode(row.secret_b32, code) : false;
        let recoveryOk = false;
        if (!totpOk && code) {
          const hash = await sha256Hex(code);
          try {
            const list: string[] = JSON.parse(row.recovery_hashes || "[]");
            recoveryOk = list.includes(hash);
          } catch {}
        }
        if (!totpOk && !recoveryOk) {
          return json({ error: "Enter a valid 6-digit TOTP code or recovery code" }, 400, cors);
        }
        await env.DB.prepare("DELETE FROM user_totp WHERE user_id = ?").bind(ctx.user.id).run();
        return json({ ok: true, enabled: false }, 200, cors);
    
      } catch (err) {
        return dbMissing(cors, "user_totp (migration 0004)", err);
      }
    }
    // === v4 Feature 3: Developer API Keys (zca_live_...) & Webhooks ===
    if (url.pathname === "/api/dev/keys" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const res = await env.DB.prepare(
        "SELECT id, console_id, name, key_prefix, scopes, requests_count, last_used_at, status, created_at, service_id, allowed_domains, expires_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC"
      ).bind(ctx.user.id).all().catch(() =>
        env.DB.prepare("SELECT id, console_id, name, key_prefix, scopes, requests_count, last_used_at, status, created_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC").bind(ctx.user.id).all()
      );
      return json({ keys: res.results || [] }, 200, cors);
    }

    if (url.pathname === "/api/dev/keys" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const body = await req.json<any>().catch(() => ({}));
      const name = String(body.name || "").trim().slice(0, 80) || "Untitled Key";
      const scopes = String(body.scopes || "profile:read").trim().slice(0, 400);
      const envMode = body.environment === "test" ? "test" : "live";
      const serviceId = String(body.service_id || "platform").trim().slice(0, 40);
      const allowedDomains = String(body.allowed_domains || "").trim().slice(0, 240);
      const rawBytes = new Uint8Array(24);
      crypto.getRandomValues(rawBytes);
      const prefix = envMode === "test" ? "zca_test_" : "zca_live_";
      const fullKey = prefix + Array.from(rawBytes).map((b) => b.toString(16).padStart(2, "0")).join("");
      const keyPrefix = fullKey.slice(0, 15) + "...";
      const keyHash = await sha256Hex(fullKey);
      const id = "key_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO api_keys (id, user_id, console_id, name, key_prefix, key_hash, scopes, requests_count, status, created_at, service_id, allowed_domains) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'active', ?, ?, ?)"
      ).bind(id, ctx.user.id, ctx.session.active_console_id || "", name, keyPrefix, keyHash, scopes, now, serviceId, allowedDomains).run().catch(() =>
        env.DB.prepare(
          "INSERT INTO api_keys (id, user_id, console_id, name, key_prefix, key_hash, scopes, requests_count, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'active', ?)"
        ).bind(id, ctx.user.id, ctx.session.active_console_id || "", name, keyPrefix, keyHash, scopes, now).run()
      );
      return json({ ok: true, id, name, key_prefix: keyPrefix, scopes, environment: envMode, service_id: serviceId, allowed_domains: allowedDomains, api_key: fullKey }, 201, cors);
    }

    if (url.pathname.startsWith("/api/dev/keys/") && req.method === "DELETE") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const id = decodeURIComponent(url.pathname.split("/").pop() || "");
      await env.DB.prepare("DELETE FROM api_keys WHERE id = ? AND user_id = ?").bind(id, ctx.user.id).run();
      return json({ ok: true }, 200, cors);
    }

    if (url.pathname === "/api/v1/verify-key" && req.method === "GET") {
      const auth = req.headers.get("authorization") || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : (url.searchParams.get("key") || "").trim();
      if (!token.startsWith("zca_live_")) return json({ valid: false, error: "missing_or_invalid_key" }, 401, cors);
      const keyHash = await sha256Hex(token);
      const row = await env.DB.prepare(
        "SELECT id, user_id, console_id, name, scopes, status FROM api_keys WHERE key_hash = ?"
      ).bind(keyHash).first<{ id: string; user_id: string; console_id: string; name: string; scopes: string; status: string }>();
      if (!row || row.status !== "active") return json({ valid: false, error: "key_not_found_or_revoked" }, 401, cors);
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare("UPDATE api_keys SET requests_count = requests_count + 1, last_used_at = ? WHERE id = ?")
        .bind(now, row.id).run();
      return json({ valid: true, key_id: row.id, user_id: row.user_id, console_id: row.console_id, scopes: row.scopes.split(",").map((s) => s.trim()).filter(Boolean) }, 200, cors);
    }

    if (url.pathname === "/api/dev/webhooks" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const res = await env.DB.prepare(
        "SELECT id, url, events, status, created_at FROM webhooks WHERE user_id = ? ORDER BY created_at DESC"
      ).bind(ctx.user.id).all();
      return json({ webhooks: res.results || [] }, 200, cors);
    }

    if (url.pathname === "/api/dev/webhooks" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const body = await req.json<any>().catch(() => ({}));
      const whUrl = String(body.url || "").trim();
      const events = String(body.events || "shield.email_received").trim().slice(0, 200);
      if (!whUrl.startsWith("https://")) return json({ error: "Webhook URL must start with https://" }, 400, cors);
      const sb = new Uint8Array(16);
      crypto.getRandomValues(sb);
      const secret = "whsec_" + Array.from(sb).map((b) => b.toString(16).padStart(2, "0")).join("");
      const id = "wh_" + crypto.randomUUID().replace(/-/g, "").slice(0, 14);
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO webhooks (id, user_id, url, secret, events, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)"
      ).bind(id, ctx.user.id, whUrl, secret, events, now).run();
      return json({ ok: true, id, url: whUrl, events, secret }, 201, cors);
    }

    if (url.pathname.startsWith("/api/dev/webhooks/") && req.method === "DELETE") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const id = decodeURIComponent(url.pathname.split("/").pop() || "");
      await env.DB.prepare("DELETE FROM webhooks WHERE id = ? AND user_id = ?").bind(id, ctx.user.id).run();
      return json({ ok: true }, 200, cors);
    }

    // === v5 Enterprise Console APIs (APIs Library, Scoped Key Rotate, OAuth Branding, Audit Logs, RBAC Team, Super Admin) ===
    if (url.pathname.startsWith("/api/dev/keys/") && url.pathname.endsWith("/rotate") && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const parts = url.pathname.split("/");
      const oldId = decodeURIComponent(parts[parts.length - 2] || "");
      const prev = await env.DB.prepare("SELECT id, name, scopes, console_id FROM api_keys WHERE id = ? AND user_id = ?")
        .bind(oldId, ctx.user.id).first<{ id: string; name: string; scopes: string; console_id: string }>();
      if (!prev) return json({ error: "API key not found" }, 404, cors);
      const rawBytes = new Uint8Array(24);
      crypto.getRandomValues(rawBytes);
      const fullKey = "zca_live_" + Array.from(rawBytes).map((b) => b.toString(16).padStart(2, "0")).join("");
      const keyPrefix = fullKey.slice(0, 15) + "...";
      const keyHash = await sha256Hex(fullKey);
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare("UPDATE api_keys SET key_prefix = ?, key_hash = ?, status = 'active', last_used_at = ? WHERE id = ? AND user_id = ?")
        .bind(keyPrefix, keyHash, now, oldId, ctx.user.id).run();
      await logAudit(env, ctx.user.id, ctx.session.active_console_id || "", "api_key.rotated", prev.name, `prefix=${keyPrefix}`);
      return json({ ok: true, id: oldId, key_prefix: keyPrefix, api_key: fullKey }, 200, cors);
    }

    if (url.pathname === "/api/enterprise/apis" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const cid = ctx.session.active_console_id || "";
      let saved: any[] = [];
      try {
        const r = await env.DB.prepare("SELECT service_id, enabled, daily_quota, requests_today FROM enabled_apis WHERE user_id = ? AND console_id = ?")
          .bind(ctx.user.id, cid).all();
        saved = r.results || [];
      } catch {}
      const map = new Map(saved.map((x: any) => [x.service_id, x]));
      const services = ENTERPRISE_SERVICE_CATALOG.map((svc) => {
        const row = map.get(svc.id);
        return {
          ...svc,
          enabled: row ? row.enabled === 1 : svc.defaultEnabled,
          daily_quota: row ? row.daily_quota : svc.defaultQuota,
          requests_today: row ? row.requests_today : 0,
        };
      });
      return json({ services }, 200, cors);
    }

    if (url.pathname === "/api/enterprise/apis/toggle" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const body = await req.json<any>().catch(() => ({}));
      const serviceId = String(body.service_id || "").trim();
      const enabled = body.enabled ? 1 : 0;
      const svc = ENTERPRISE_SERVICE_CATALOG.find((s) => s.id === serviceId);
      if (!svc) return json({ error: "Unknown service_id" }, 400, cors);
      const cid = ctx.session.active_console_id || "";
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO enabled_apis (user_id, console_id, service_id, enabled, daily_quota, requests_today, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?) ON CONFLICT(user_id, console_id, service_id) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at"
      ).bind(ctx.user.id, cid, serviceId, enabled, svc.defaultQuota, now).run();
      await logAudit(env, ctx.user.id, cid, enabled ? "api.enabled" : "api.disabled", svc.name, serviceId);
      return json({ ok: true, service_id: serviceId, enabled: enabled === 1 }, 200, cors);
    }

    if (url.pathname === "/api/enterprise/branding" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const cid = ctx.session.active_console_id || "";
      const row = await env.DB.prepare("SELECT * FROM oauth_branding WHERE user_id = ? AND console_id = ?")
        .bind(ctx.user.id, cid).first().catch(() => null);
      return json({ branding: row || {
        app_name: "ZEAIPC App",
        logo_url: "https://accounts.zeaipc.in/images/zeaipc.png",
        support_email: ctx.user.email,
        homepage_url: "https://zeaipc.in",
        privacy_url: "https://zeaipc.in/privacy",
        terms_url: "https://zeaipc.in/terms",
        authorized_domains: "zeaipc.in",
        publish_status: "testing",
        test_console_ids: cid,
      }}, 200, cors);
    }

    if (url.pathname === "/api/enterprise/branding" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const body = await req.json<any>().catch(() => ({}));
      const cid = ctx.session.active_console_id || "";
      const id = "brd_" + ctx.user.id.slice(0, 8) + "_" + (cid || "default");
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO oauth_branding (id, user_id, console_id, app_name, logo_url, support_email, homepage_url, privacy_url, terms_url, authorized_domains, publish_status, test_console_ids, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, console_id) DO UPDATE SET app_name=excluded.app_name, logo_url=excluded.logo_url, support_email=excluded.support_email, homepage_url=excluded.homepage_url, privacy_url=excluded.privacy_url, terms_url=excluded.terms_url, authorized_domains=excluded.authorized_domains, publish_status=excluded.publish_status, test_console_ids=excluded.test_console_ids, updated_at=excluded.updated_at"
      ).bind(
        id, ctx.user.id, cid,
        String(body.app_name || "ZEAIPC App").trim().slice(0, 80),
        String(body.logo_url || "").trim().slice(0, 300),
        String(body.support_email || ctx.user.email).trim().slice(0, 120),
        String(body.homepage_url || "").trim().slice(0, 200),
        String(body.privacy_url || "").trim().slice(0, 200),
        String(body.terms_url || "").trim().slice(0, 200),
        String(body.authorized_domains || "").trim().slice(0, 300),
        body.publish_status === "published" ? "published" : "testing",
        String(body.test_console_ids || "").trim().slice(0, 300),
        now
      ).run();
      await logAudit(env, ctx.user.id, cid, "oauth_branding.updated", String(body.app_name || "ZEAIPC App"), `status=${body.publish_status || "testing"}`);
      return json({ ok: true }, 200, cors);
    }

    if (url.pathname === "/api/enterprise/oauth/clients" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const isAdmin = isSuperAdminConsole(ctx.session.active_console_id, env);
      const res = isAdmin
        ? await env.DB.prepare("SELECT client_id, app_name AS name, redirect_uris, is_first_party, owner_user_id, created_at FROM oauth_clients ORDER BY created_at DESC").all()
        : await env.DB.prepare("SELECT client_id, app_name AS name, redirect_uris, is_first_party, owner_user_id, created_at FROM oauth_clients WHERE owner_user_id = ? OR is_first_party = 1 ORDER BY created_at DESC").bind(ctx.user.id).all();
      return json({ clients: res.results || [] }, 200, cors);
    }

    if (url.pathname === "/api/enterprise/oauth/clients" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const body = await req.json<any>().catch(() => ({}));
      const name = String(body.name || "").trim().slice(0, 80);
      const urisRaw = String(body.redirect_uris || "").split(",").map((u) => u.trim()).filter((u) => u.startsWith("https://") || u.startsWith("http://localhost") || u.startsWith("http://127.0.0.1"));
      if (!name || !urisRaw.length) return json({ error: "App name and at least one valid redirect URI are required" }, 400, cors);
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "app";
      const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
      const clientId = `${slug}-${rand}`;
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO oauth_clients (client_id, app_name, redirect_uris, is_first_party, require_console_id, owner_user_id, created_at) VALUES (?, ?, ?, 0, ?, ?, ?)"
      ).bind(clientId, name, JSON.stringify(urisRaw), body.require_console_id ? 1 : 0, ctx.user.id, now).run();
      await logAudit(env, ctx.user.id, ctx.session.active_console_id || "", "oauth_client.created", name, `client_id=${clientId}`);
      return json({ ok: true, client_id: clientId, name, redirect_uris: urisRaw }, 201, cors);
    }

    if (url.pathname.startsWith("/api/enterprise/oauth/clients/") && req.method === "DELETE") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const cid = decodeURIComponent(url.pathname.split("/").pop() || "");
      const isAdmin = isSuperAdminConsole(ctx.session.active_console_id, env);
      if (isAdmin) {
        await env.DB.prepare("DELETE FROM oauth_clients WHERE client_id = ? AND is_first_party = 0").bind(cid).run();
      } else {
        await env.DB.prepare("DELETE FROM oauth_clients WHERE client_id = ? AND owner_user_id = ? AND is_first_party = 0").bind(cid, ctx.user.id).run();
      }
      await logAudit(env, ctx.user.id, ctx.session.active_console_id || "", "oauth_client.deleted", cid, "");
      return json({ ok: true }, 200, cors);
    }

    if (url.pathname === "/api/enterprise/audit" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const isAdmin = isSuperAdminConsole(ctx.session.active_console_id, env);
      const res = isAdmin
        ? await env.DB.prepare("SELECT id, console_id, action, resource, details, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 100").all().catch(() => ({ results: [] }))
        : await env.DB.prepare("SELECT id, console_id, action, resource, details, created_at FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 50").bind(ctx.user.id).all().catch(() => ({ results: [] }));
      return json({ logs: (res as any).results || [] }, 200, cors);
    }

    if (url.pathname === "/api/enterprise/team" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const res = await env.DB.prepare("SELECT id, member_console_id, role, created_at FROM project_members WHERE owner_user_id = ? ORDER BY created_at DESC")
        .bind(ctx.user.id).all().catch(() => ({ results: [] }));
      return json({ members: (res as any).results || [] }, 200, cors);
    }

    if (url.pathname === "/api/enterprise/team" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const body = await req.json<any>().catch(() => ({}));
      const memberCid = String(body.member_console_id || "").trim().toUpperCase();
      const role = ["admin", "developer", "viewer"].includes(body.role) ? body.role : "developer";
      if (!/^ZEA-[A-Z0-9-]+$/.test(memberCid)) return json({ error: "Valid Console ID required (e.g. ZEA-1234-5678)" }, 400, cors);
      const id = "tm_" + crypto.randomUUID().replace(/-/g, "").slice(0, 14);
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare("INSERT INTO project_members (id, owner_user_id, owner_console_id, member_console_id, role, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(id, ctx.user.id, ctx.session.active_console_id || "", memberCid, role, now).run();
      await logAudit(env, ctx.user.id, ctx.session.active_console_id || "", "team.member_added", memberCid, `role=${role}`);
      return json({ ok: true, id, member_console_id: memberCid, role }, 201, cors);
    }

    if (url.pathname.startsWith("/api/enterprise/team/") && req.method === "DELETE") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const id = decodeURIComponent(url.pathname.split("/").pop() || "");
      await env.DB.prepare("DELETE FROM project_members WHERE id = ? AND owner_user_id = ?").bind(id, ctx.user.id).run();
      return json({ ok: true }, 200, cors);
    }

    if (url.pathname === "/api/enterprise/admin/stats" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      if (!isSuperAdminConsole(ctx.session.active_console_id, env)) {
        return json({ error: "forbidden_super_admin_only" }, 403, cors);
      }
      const q = async (sql: string) => ((await env.DB.prepare(sql).first<{ c: number }>().catch(() => ({ c: 0 })))?.c) || 0;
      return json({
        super_admin_console_id: ctx.session.active_console_id,
        users: await q("SELECT COUNT(*) AS c FROM users"),
        console_ids: await q("SELECT COUNT(*) AS c FROM console_accounts"),
        oauth_clients: await q("SELECT COUNT(*) AS c FROM oauth_clients"),
        api_keys: await q("SELECT COUNT(*) AS c FROM api_keys"),
        shield_aliases: await q("SELECT COUNT(*) AS c FROM email_aliases"),
        shield_messages: await q("SELECT COUNT(*) AS c FROM shield_messages"),
      }, 200, cors);
    }


    // ── v5: Public Status Page API (Live Uptime + 24h checks) ──
    if (url.pathname === "/api/status" && req.method === "GET") {
      const checks = await env.DB.prepare(
        "SELECT service_key, service_name, target_url, status, http_code, latency_ms, checked_at FROM service_status_logs ORDER BY checked_at DESC LIMIT 200"
      ).all<any>().catch(() => ({ results: [] as any[] }));
      const rows = checks.results || [];
      const latestMap: Record<string, any> = {};
      const historyMap: Record<string, any[]> = {};
      for (const r of rows) {
        if (!latestMap[r.service_key]) latestMap[r.service_key] = r;
        if (!historyMap[r.service_key]) historyMap[r.service_key] = [];
        if (historyMap[r.service_key].length < 24) historyMap[r.service_key].push(r);
      }
      const services = STATUS_TARGETS.map((t) => {
        const latest = latestMap[t.key];
        const hist = (historyMap[t.key] || []).slice().reverse();
        const upCount = hist.filter((h) => h.status === "operational").length;
        return {
          key: t.key,
          name: t.name,
          url: t.url,
          status: latest?.status || "operational",
          http_code: latest?.http_code || 200,
          latency_ms: latest?.latency_ms || 0,
          checked_at: latest?.checked_at || Math.floor(Date.now() / 1000),
          uptime_pct: hist.length ? Math.round((upCount / hist.length) * 1000) / 10 : 100,
          history: hist,
        };
      });
      const overall = services.some((sv) => sv.status === "outage") ? "outage" : services.some((sv) => sv.status === "degraded") ? "degraded" : "operational";
      return json({ overall, updated_at: Math.floor(Date.now() / 1000), services }, 200, cors);
    }

    // ── v5: Developer Console Analytics ──
    if (url.pathname === "/api/dev/analytics" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const cid = ctx.session.active_console_id || "";
      const logsRes = await env.DB.prepare(
        "SELECT environment, status_code, latency_ms, endpoint, created_at FROM api_usage_logs WHERE console_id = ? ORDER BY created_at DESC LIMIT 500"
      ).bind(cid).all<any>().catch(() => ({ results: [] as any[] }));
      const logs = logsRes.results || [];
      const keysRes = await env.DB.prepare(
        "SELECT key_prefix, requests_count FROM api_keys WHERE user_id = ?"
      ).bind(ctx.user.id).all<any>().catch(() => ({ results: [] as any[] }));
      const keyRows = keysRes.results || [];
      const liveTotal = keyRows.filter((k) => String(k.key_prefix).startsWith("zca_live_")).reduce((a, b) => a + (Number(b.requests_count) || 0), 0);
      const testTotal = keyRows.filter((k) => String(k.key_prefix).startsWith("zca_test_")).reduce((a, b) => a + (Number(b.requests_count) || 0), 0);
      const errCount = logs.filter((l) => Number(l.status_code) >= 400).length;
      const avgLatency = logs.length ? Math.round(logs.reduce((a, b) => a + (Number(b.latency_ms) || 0), 0) / logs.length) : 0;
      const byDay: Record<string, { day: string; live: number; test: number }> = {};
      for (const l of logs) {
        const d = new Date((Number(l.created_at) || 0) * 1000).toISOString().slice(5, 10);
        if (!byDay[d]) byDay[d] = { day: d, live: 0, test: 0 };
        if (l.environment === "test") byDay[d].test++; else byDay[d].live++;
      }
      return json({
        total_requests: liveTotal + testTotal,
        live_requests: liveTotal,
        test_requests: testTotal,
        error_rate_pct: logs.length ? Math.round((errCount / logs.length) * 1000) / 10 : 0,
        avg_latency_ms: avgLatency,
        daily_series: Object.values(byDay).slice(-7),
      }, 200, cors);
    }

    // ── v5: Billing Plans (Spark Free, Daily, Pay-As-You-Go Blaze, Fixed) ──
    if (url.pathname === "/api/billing/plans" && req.method === "GET") {
      const res = await env.DB.prepare("SELECT id, name, category, price_inr, monthly_credits, daily_credits, description, features_json FROM plans WHERE is_active = 1 ORDER BY price_inr ASC").all<any>().catch(() => ({ results: [] as any[] }));
      return json({ plans: (res.results || []).map((pl) => ({ ...pl, features: JSON.parse(pl.features_json || "[]") })) }, 200, cors);
    }

    if (url.pathname === "/api/billing/select-plan" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const cid = ctx.session.active_console_id || "";
      if (!cid) return json({ error: "console_id_required" }, 400, cors);
      const body = await req.json<any>().catch(() => ({}));
      const planId = String(body.plan_id || "spark_free");
      const plan = await env.DB.prepare("SELECT id, daily_credits, monthly_credits FROM plans WHERE id = ?").bind(planId).first<any>();
      if (!plan) return json({ error: "plan_not_found" }, 404, cors);
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO credit_wallets (id, console_id, service_scope, plan_id, balance, daily_allowance, last_daily_reset, updated_at) VALUES (?, ?, 'all', ?, 0, ?, '', ?) ON CONFLICT(console_id, service_scope) DO UPDATE SET plan_id = excluded.plan_id, daily_allowance = excluded.daily_allowance, updated_at = excluded.updated_at"
      ).bind("wal_" + crypto.randomUUID().slice(0, 12), cid, plan.id, plan.daily_credits, now).run();
      return json({ ok: true, console_id: cid, plan_id: plan.id, daily_allowance: plan.daily_credits }, 200, cors);
    }

    // ── v5: Unified Credits Wallet & Daily Refill ──
    if (url.pathname === "/api/credits/wallet" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const cid = url.searchParams.get("console_id") || ctx.session.active_console_id || "";
      if (!cid) return json({ error: "console_id_required" }, 400, cors);
      const wallets = await env.DB.prepare("SELECT service_scope, plan_id, balance, daily_allowance, last_daily_reset, updated_at FROM credit_wallets WHERE console_id = ? ORDER BY service_scope ASC").bind(cid).all<any>().catch(() => ({ results: [] as any[] }));
      const ledger = await env.DB.prepare("SELECT id, service_scope, delta, tx_type, reason, granted_by, created_at FROM credit_ledger WHERE console_id = ? ORDER BY created_at DESC LIMIT 30").bind(cid).all<any>().catch(() => ({ results: [] as any[] }));
      return json({ console_id: cid, wallets: wallets.results || [], ledger: ledger.results || [] }, 200, cors);
    }

    if (url.pathname === "/api/credits/claim-daily" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const cid = ctx.session.active_console_id || "";
      if (!cid) return json({ error: "console_id_required" }, 400, cors);
      const today = new Date().toISOString().slice(0, 10);
      const now = Math.floor(Date.now() / 1000);
      const w = await env.DB.prepare("SELECT id, balance, daily_allowance, last_daily_reset FROM credit_wallets WHERE console_id = ? AND service_scope = 'all'").bind(cid).first<any>();
      if (w && w.last_daily_reset === today) {
        return json({ ok: false, error: "already_claimed_today", next_reset: "tomorrow UTC" }, 409, cors);
      }
      const grant = Number(w?.daily_allowance || 100);
      await env.DB.prepare(
        "INSERT INTO credit_wallets (id, console_id, service_scope, plan_id, balance, daily_allowance, last_daily_reset, updated_at) VALUES (?, ?, 'all', 'spark_free', ?, ?, ?, ?) ON CONFLICT(console_id, service_scope) DO UPDATE SET balance = balance + excluded.daily_allowance, last_daily_reset = excluded.last_daily_reset, updated_at = excluded.updated_at"
      ).bind("wal_" + crypto.randomUUID().slice(0, 12), cid, grant, grant, today, now).run();
      await env.DB.prepare(
        "INSERT INTO credit_ledger (id, console_id, service_scope, delta, tx_type, reason, granted_by, created_at) VALUES (?, ?, 'all', ?, 'daily_refill', 'Daily Console ID credit refill', 'system', ?)"
      ).bind("led_" + crypto.randomUUID().slice(0, 14), cid, grant, now).run();
      return json({ ok: true, console_id: cid, credited: grant, date: today }, 200, cors);
    }

    // ── v5: Ecosystem Admin Credit Grant (Full OR Service-Scoped) ──
    if (url.pathname === "/api/admin/credits/grant" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const admin = await getAdminAccess(env, ctx.session.active_console_id);
      if (!admin.is_admin || (admin.access_level !== "full" && !admin.permissions.includes("credits:grant"))) {
        return json({ error: "forbidden" }, 403, cors);
      }
      const body = await req.json<any>().catch(() => ({}));
      const targetCid = String(body.console_id || "").trim();
      const serviceScope = String(body.service_scope || "all").trim().toLowerCase();
      const amount = Math.floor(Number(body.amount || 0));
      const reason = String(body.reason || "Admin credit grant").trim().slice(0, 180);
      const allowedScopes = new Set(["all", "zikriyonai", "zikriyondb", "api", "qabifly", "shield"]);
      if (!targetCid || !allowedScopes.has(serviceScope) || !Number.isFinite(amount) || amount === 0) {
        return json({ error: "invalid_grant_params" }, 400, cors);
      }
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO credit_wallets (id, console_id, service_scope, plan_id, balance, daily_allowance, last_daily_reset, updated_at) VALUES (?, ?, ?, 'spark_free', ?, 100, '', ?) ON CONFLICT(console_id, service_scope) DO UPDATE SET balance = MAX(0, balance + ?), updated_at = ?"
      ).bind("wal_" + crypto.randomUUID().slice(0, 12), targetCid, serviceScope, Math.max(0, amount), now, amount, now).run();
      await env.DB.prepare(
        "INSERT INTO credit_ledger (id, console_id, service_scope, delta, tx_type, reason, granted_by, created_at) VALUES (?, ?, ?, ?, 'admin_grant', ?, ?, ?)"
      ).bind("led_" + crypto.randomUUID().slice(0, 14), targetCid, serviceScope, amount, reason, ctx.session.active_console_id || "admin", now).run();
      return json({ ok: true, console_id: targetCid, service_scope: serviceScope, delta: amount }, 200, cors);
    }

    // ── v5: Ecosystem Admin Approval & Selective RBAC (UI Only) ──
    if (url.pathname === "/api/admin/admins" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const admin = await getAdminAccess(env, ctx.session.active_console_id);
      if (!admin.is_admin || (admin.access_level !== "full" && !admin.permissions.includes("admins:manage"))) {
        return json({ error: "forbidden" }, 403, cors);
      }
      const res = await env.DB.prepare("SELECT console_id, access_level, permissions_json, approved_by, note, status, created_at, updated_at FROM ecosystem_admins ORDER BY updated_at DESC").all<any>().catch(() => ({ results: [] as any[] }));
      return json({
        super_admin: env.ADMIN_CONSOLE_ID || "ZEA-7308-7143",
        my_access: admin,
        admins: (res.results || []).map((r) => ({ ...r, permissions: JSON.parse(r.permissions_json || "[]") })),
      }, 200, cors);
    }

    if (url.pathname === "/api/admin/admins/approve" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const admin = await getAdminAccess(env, ctx.session.active_console_id);
      if (!admin.is_admin || (admin.access_level !== "full" && !admin.permissions.includes("admins:manage"))) {
        return json({ error: "forbidden" }, 403, cors);
      }
      const body = await req.json<any>().catch(() => ({}));
      const targetCid = String(body.console_id || "").trim();
      const accessLevel = body.access_level === "full" ? "full" : "selective";
      const permissions = Array.isArray(body.permissions) ? body.permissions.map((x: any) => String(x)).slice(0, 20) : [];
      const note = String(body.note || "").trim().slice(0, 140);
      if (!targetCid) return json({ error: "console_id_required" }, 400, cors);
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO ecosystem_admins (console_id, access_level, permissions_json, approved_by, note, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'active', ?, ?) ON CONFLICT(console_id) DO UPDATE SET access_level = excluded.access_level, permissions_json = excluded.permissions_json, approved_by = excluded.approved_by, note = excluded.note, status = 'active', updated_at = excluded.updated_at"
      ).bind(targetCid, accessLevel, JSON.stringify(permissions), ctx.session.active_console_id || "super", note, now, now).run();
      return json({ ok: true, console_id: targetCid, access_level: accessLevel, permissions }, 200, cors);
    }

    if (url.pathname === "/api/admin/admins/revoke" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const admin = await getAdminAccess(env, ctx.session.active_console_id);
      if (!admin.is_admin || (admin.access_level !== "full" && !admin.permissions.includes("admins:manage"))) {
        return json({ error: "forbidden" }, 403, cors);
      }
      const body = await req.json<any>().catch(() => ({}));
      const targetCid = String(body.console_id || "").trim();
      if (!targetCid || targetCid === (env.ADMIN_CONSOLE_ID || "ZEA-7308-7143")) {
        return json({ error: "cannot_revoke_super_admin" }, 400, cors);
      }
      await env.DB.prepare("UPDATE ecosystem_admins SET status = 'revoked', updated_at = ? WHERE console_id = ?")
        .bind(Math.floor(Date.now() / 1000), targetCid).run();
      return json({ ok: true, console_id: targetCid, status: "revoked" }, 200, cors);
    }


    // ── v6: Admin FREE Plan Assignment for ANY Console ID & Service Scope (No Payment Needed) ──
    if (url.pathname === "/api/admin/plans/assign" && req.method === "POST") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const admin = await getAdminAccess(env, ctx.session.active_console_id);
      if (!admin.is_admin || (admin.access_level !== "full" && !admin.permissions.includes("plans:manage"))) {
        return json({ error: "forbidden" }, 403, cors);
      }
      const body = await req.json<any>().catch(() => ({}));
      const targetCid = String(body.console_id || "").trim();
      const planId = String(body.plan_id || "spark_free").trim();
      const serviceScope = String(body.service_scope || "all").trim().toLowerCase();
      const bonusCredits = Math.max(0, Math.floor(Number(body.bonus_credits || 0)));
      const note = String(body.note || "Free plan override by Ecosystem Admin").trim().slice(0, 180);
      const allowedScopes = new Set(["all", "zikriyonai", "zikriyondb", "api", "qabifly", "shield"]);
      if (!targetCid || !allowedScopes.has(serviceScope)) {
        return json({ error: "invalid_params" }, 400, cors);
      }
      const plan = await env.DB.prepare("SELECT id, name, daily_credits, monthly_credits FROM plans WHERE id = ?").bind(planId).first<any>();
      if (!plan) return json({ error: "plan_not_found" }, 404, cors);
      const now = Math.floor(Date.now() / 1000);
      const customDaily = body.daily_credits !== undefined && body.daily_credits !== "" ? Math.max(0, Math.floor(Number(body.daily_credits))) : Number(plan.daily_credits || 100);
      await env.DB.prepare(
        "INSERT INTO credit_wallets (id, console_id, service_scope, plan_id, balance, daily_allowance, last_daily_reset, updated_at) VALUES (?, ?, ?, ?, ?, ?, '', ?) ON CONFLICT(console_id, service_scope) DO UPDATE SET plan_id = excluded.plan_id, daily_allowance = excluded.daily_allowance, balance = balance + ?, updated_at = excluded.updated_at"
      ).bind("wal_" + crypto.randomUUID().slice(0, 12), targetCid, serviceScope, plan.id, bonusCredits, customDaily, now, bonusCredits).run();
      await env.DB.prepare(
        "INSERT INTO credit_ledger (id, console_id, service_scope, delta, tx_type, reason, granted_by, created_at) VALUES (?, ?, ?, ?, 'admin_plan_free', ?, ?, ?)"
      ).bind("led_" + crypto.randomUUID().slice(0, 14), targetCid, serviceScope, bonusCredits, `Plan ${plan.name} assigned FREE (${customDaily}/day). ${note}`, ctx.session.active_console_id || "admin", now).run();
      return json({ ok: true, console_id: targetCid, service_scope: serviceScope, plan_id: plan.id, plan_name: plan.name, daily_credits: customDaily, bonus_credits: bonusCredits }, 200, cors);
    }

    // ── v6: Admin Lookup All Wallets for Ecosystem Overview ──
    if (url.pathname === "/api/admin/wallets" && req.method === "GET") {
      const ctx = await getSessionCtx(req, env);
      if (!ctx) return json({ error: "unauthorized" }, 401, cors);
      const admin = await getAdminAccess(env, ctx.session.active_console_id);
      if (!admin.is_admin || (admin.access_level !== "full" && !admin.permissions.includes("users:view") && !admin.permissions.includes("plans:manage") && !admin.permissions.includes("credits:grant"))) {
        return json({ error: "forbidden" }, 403, cors);
      }
      const res = await env.DB.prepare(
        "SELECT console_id, service_scope, plan_id, balance, daily_allowance, last_daily_reset, updated_at FROM credit_wallets ORDER BY updated_at DESC LIMIT 100"
      ).all<any>().catch(() => ({ results: [] as any[] }));
      return json({ wallets: res.results || [] }, 200, cors);
    }


    // ── v7: SAML 2.0 Identity Provider (Zoho Directory, Okta, Enterprise SPs) ──
    if (url.pathname === "/saml/metadata" && req.method === "GET") {
      const xml = buildSamlMetadata(env);
      return new Response(xml, {
        status: 200,
        headers: { "Content-Type": "application/samlmetadata+xml; charset=utf-8", ...cors },
      });
    }

    if (url.pathname === "/api/saml/info" && req.method === "GET") {
      const iss = (env.ISSUER || "https://accounts.zeaipc.in").replace(/\/+$/, "");
      return json({
        enabled: true,
        signed_ready: !!(env.SAML_CERT_PEM && env.SAML_PRIVATE_KEY_PEM),
        entity_id: iss,
        sso_url: `${iss}/saml/sso`,
        slo_url: `${iss}/saml/slo`,
        metadata_url: `${iss}/saml/metadata`,
        name_id_format: "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress",
        attributes: ["email", "name", "console_id", "role", "is_admin"],
      }, 200, cors);
    }

    if (url.pathname === "/saml/sso" && (req.method === "GET" || req.method === "POST")) {
      let samlReqB64 = url.searchParams.get("SAMLRequest") || "";
      let relayState = url.searchParams.get("RelayState") || "";
      let explicitAcs = url.searchParams.get("acs_url") || "";
      let explicitSp = url.searchParams.get("sp_entity_id") || "";
      if (req.method === "POST") {
        const fd = await req.formData().catch(() => null);
        if (fd) {
          samlReqB64 = String(fd.get("SAMLRequest") || samlReqB64);
          relayState = String(fd.get("RelayState") || relayState);
          explicitAcs = String(fd.get("acs_url") || explicitAcs);
          explicitSp = String(fd.get("sp_entity_id") || explicitSp);
        }
      }
      const parsed = await parseSamlRequest(samlReqB64);
      const acsUrl = parsed.acsUrl || explicitAcs;
      if (!acsUrl) {
        return json({ error: "missing_acs_url", hint: "Provide SAMLRequest with AssertionConsumerServiceURL or ?acs_url=..." }, 400, cors);
      }
      try {
        const parsedAcs = new URL(acsUrl);
        if (!["https:", "http:"].includes(parsedAcs.protocol)) throw new Error("bad_proto");
      } catch {
        return json({ error: "invalid_acs_url" }, 400, cors);
      }
      const ctx = await getSessionCtx(req, env);
      if (!ctx) {
        const nextUrl = encodeURIComponent(url.pathname + url.search);
        return Response.redirect(`${env.ISSUER}/login?next=${nextUrl}`, 302);
      }
      const activeCid = ctx.session.active_console_id || ctx.consoles[0]?.console_id || "";
      const adminInfo = await getAdminAccess(env, activeCid);
      const { samlResponseB64 } = await buildSignedSamlResponse(
        env,
        {
          userId: ctx.user.id,
          email: ctx.user.email,
          name: ctx.user.name || ctx.user.email,
          consoleId: activeCid,
          isAdmin: adminInfo.is_admin,
          role: adminInfo.is_admin ? "ADMIN" : "USER",
        },
        { acsUrl, spIssuer: parsed.issuer || explicitSp, inResponseTo: parsed.requestId }
      );
      return html(renderSamlPostForm(acsUrl, samlResponseB64, relayState));
    }

    if (url.pathname === "/saml/slo" && (req.method === "GET" || req.method === "POST")) {
      const sid = getCookie(req, COOKIE_NAME);
      if (sid) {
        await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run().catch(() => {});
      }
      const ret = url.searchParams.get("return_to") || "https://zeaipc.in/";
      return new Response(null, {
        status: 302,
        headers: { Location: ret, "Set-Cookie": clearCookie(env) },
      });
    }

    return json({ error: "not_found" }, 404, cors);
  },
  async email(message: ForwardableEmailMessage, env: Env): Promise<void> {
    await handleIncomingEmail(message, env);
  },
  async scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    await runStatusChecks(env);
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
    "SELECT a.alias, a.status, a.user_id, u.email AS owner_email FROM email_aliases a JOIN users u ON u.id = a.user_id WHERE LOWER(a.alias) = ?"
  ).bind(toAddr).first<{ alias: string; status: string; user_id: string; owner_email: string }>();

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

  // Store lightweight preview + extracted OTP for In-App OTP Viewer (auto-prune > 25 per user)
  try {
    const otp = extractOtpCode(subject, cleanText);
    const msgId = "smsg_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const nowSec = Math.floor(Date.now() / 1000);
    await env.DB.prepare(
      "INSERT INTO shield_messages (id, user_id, alias, from_addr, subject, snippet, otp_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(msgId, row.user_id, row.alias, fromOrig, subject.slice(0, 200), cleanText.slice(0, 280), otp, nowSec).run();
    await env.DB.prepare(
      "DELETE FROM shield_messages WHERE user_id = ? AND id NOT IN (SELECT id FROM shield_messages WHERE user_id = ? ORDER BY created_at DESC LIMIT 25)"
    ).bind(row.user_id, row.user_id).run();
    await dispatchWebhooks(env, row.user_id, "shield.email_received", { alias: row.alias, from: fromOrig, subject, otp_detected: !!otp });
  } catch (e) {
    console.error("shield_messages save error:", e);
  }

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


// === v4 Crypto, TOTP (RFC 6238), OTP Extractor & Webhook Dispatcher ===
const B32_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHA[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32_ALPHA[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str: string): Uint8Array {
  const clean = str.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = B32_ALPHA.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

async function computeTotp(secretB32: string, step: number): Promise<string> {
  const keyBytes = base32Decode(secretB32);
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const buf = new ArrayBuffer(8);
  const view = new DataView(buf);
  view.setUint32(0, Math.floor(step / 0x100000000), false);
  view.setUint32(4, step >>> 0, false);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, buf));
  const offset = sig[sig.length - 1] & 0x0f;
  const code = ((sig[offset] & 0x7f) << 24) | ((sig[offset + 1] & 0xff) << 16) | ((sig[offset + 2] & 0xff) << 8) | (sig[offset + 3] & 0xff);
  return String(code % 1000000).padStart(6, "0");
}

async function verifyTotpCode(secretB32: string, code: string): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  const step = Math.floor(Date.now() / 30000);
  for (let w = -1; w <= 1; w++) {
    if ((await computeTotp(secretB32, step + w)) === code) return true;
  }
  return false;
}

/** Super Admin Console ID — ZEA-7308-7143 (env ADMIN_CONSOLE_ID se override ho sakta hai). */
const DEFAULT_SUPER_ADMIN_CONSOLE_ID = "ZEA-7308-7143";

function superAdminConsoleId(env: Env): string {
  return String(env.ADMIN_CONSOLE_ID || DEFAULT_SUPER_ADMIN_CONSOLE_ID).trim().toUpperCase();
}

function isSuperAdminConsole(consoleId: string | null | undefined, env: Env): boolean {
  if (!consoleId) return false;
  return consoleId.trim().toUpperCase() === superAdminConsoleId(env);
}

/** Enterprise Console "APIs Library" catalog — kaun sa ZEAIPC service is Console ID ke liye on/off hai. */
const ENTERPRISE_SERVICE_CATALOG: {
  id: string;
  name: string;
  description: string;
  category: string;
  docs_url: string;
  defaultEnabled: boolean;
  defaultQuota: number;
}[] = [
  {
    id: "zikriyon-ai",
    name: "Zikriyon AI",
    description: "Chat, code and reasoning models (zikriyonai-7b) over the ZikriyonAI API.",
    category: "ai",
    docs_url: "https://developers.zeaipc.info/api",
    defaultEnabled: true,
    defaultQuota: 5000,
  },
  {
    id: "zikriyondb",
    name: "ZikriyonDB",
    description: "Multi-tenant Rust SQL database over HTTP REST — per-database endpoint.",
    category: "data",
    docs_url: "https://zeaipc.in/zikriyondb",
    defaultEnabled: true,
    defaultQuota: 10000,
  },
  {
    id: "shield-mail",
    name: "Shield Mail",
    description: "Private @zeaipc.info aliases with OTP viewer and Safe Reply.",
    category: "mail",
    docs_url: "https://accounts.zeaipc.in#shield",
    defaultEnabled: true,
    defaultQuota: 1000,
  },
  {
    id: "zinkyte",
    name: "Zinkyte Search",
    description: "Hindi & Hinglish native search API with typo tolerance.",
    category: "search",
    docs_url: "https://zinkyte.zeaipc.in",
    defaultEnabled: false,
    defaultQuota: 2000,
  },
  {
    id: "qabifly",
    name: "QabiFly",
    description: "Commerce and checkout APIs for ZEAIPC storefronts.",
    category: "commerce",
    docs_url: "https://zeaipc.in/qabifly",
    defaultEnabled: false,
    defaultQuota: 2000,
  },
  {
    id: "accounts",
    name: "ZEAIPC Accounts SSO",
    description: "OAuth2 + PKCE identity API (openid, email, profile, console_id).",
    category: "identity",
    docs_url: "https://developers.zeaipc.info/sso",
    defaultEnabled: true,
    defaultQuota: 20000,
  },
];

/** Enterprise audit log — console.zeaipc.in par dikhta hai (RBAC + Super Admin actions). */
async function logAudit(
  env: Env,
  userId: string,
  consoleId: string,
  action: string,
  resource: string,
  details: string = ""
): Promise<void> {
  try {
    const id = "aud_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    await env.DB.prepare(
      "INSERT INTO audit_logs (id, user_id, console_id, action, resource, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
      .bind(id, userId, consoleId || "", action, String(resource || "").slice(0, 200), String(details || "").slice(0, 400), Math.floor(Date.now() / 1000))
      .run();
  } catch (err) {
    // Audit log fail hone par main request fail nahi honi chahiye.
    console.error("logAudit failed:", action, err);
  }
}

async function sha256Hex(str: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function extractOtpCode(subject: string, body: string): string {
  const combined = `${subject}\n${body}`;
  const labeled = combined.match(/(?:otp|code|pin|verification|passcode|token)[^\d]{0,18}(\b\d{4,8}\b)/i);
  if (labeled) return labeled[1];
  const standalone = subject.match(/\b(\d{4,8})\b/);
  return standalone ? standalone[1] : "";
}

async function dispatchWebhooks(env: Env, userId: string, event: string, payload: Record<string, any>): Promise<void> {
  try {
    const res = await env.DB.prepare(
      "SELECT url, secret, events FROM webhooks WHERE user_id = ? AND status = 'active'"
    ).bind(userId).all<{ url: string; secret: string; events: string }>();
    const hooks = res.results || [];
    const bodyStr = JSON.stringify({ event, timestamp: Math.floor(Date.now() / 1000), data: payload });
    for (const h of hooks) {
      if (h.events && !h.events.includes("*") && !h.events.includes(event)) continue;
      const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(h.secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(bodyStr));
      const sigHex = Array.from(new Uint8Array(sigBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
      fetch(h.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ZEAIPC-Event": event, "X-ZEAIPC-Signature": `sha256=${sigHex}` },
        body: bodyStr,
      }).catch(() => {});
    }
  } catch {}
}

const STATUS_TARGETS = [
  { key: "accounts", name: "Accounts SSO", url: "https://accounts.zeaipc.in/.well-known/openid-configuration" },
  { key: "console", name: "Cloud Console", url: "https://console.zeaipc.in/" },
  { key: "zikriyonai_api", name: "ZikriyonAI Inference API", url: "https://api.zikriyonai.zeaipc.in.net/health" },
  { key: "zeaipc_web", name: "ZEAIPC Main Site", url: "https://zeaipc.in/" },
  { key: "shield_mail", name: "Shield Mail Relay", url: "https://accounts.zeaipc.in/api/status" },
];

async function getAdminAccess(env: Env, consoleId: string | null | undefined): Promise<{ is_admin: boolean; access_level: "full" | "selective" | "none"; permissions: string[] }> {
  const cid = (consoleId || "").trim();
  if (!cid) return { is_admin: false, access_level: "none", permissions: [] };
  if (isSuperAdminConsole(cid, env)) {
    return {
      is_admin: true,
      access_level: "full",
      permissions: ["credits:grant", "admins:manage", "keys:manage", "apis:manage", "users:view", "audit:view", "status:manage", "plans:manage"],
    };
  }
  const row = await env.DB.prepare(
    "SELECT access_level, permissions_json FROM ecosystem_admins WHERE console_id = ? AND status = 'active'"
  ).bind(cid).first<{ access_level: string; permissions_json: string }>().catch(() => null);
  if (!row) return { is_admin: false, access_level: "none", permissions: [] };
  const perms = JSON.parse(row.permissions_json || "[]");
  return {
    is_admin: true,
    access_level: row.access_level === "full" ? "full" : "selective",
    permissions: Array.isArray(perms) ? perms : [],
  };
}

async function runStatusChecks(env: Env): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  for (const t of STATUS_TARGETS) {
    const start = Date.now();
    let status = "outage";
    let httpCode = 0;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch(t.url, { method: "GET", signal: ctrl.signal });
      clearTimeout(timer);
      httpCode = res.status;
      status = res.ok ? (Date.now() - start > 2500 ? "degraded" : "operational") : "outage";
    } catch {
      status = "outage";
    }
    const latency = Date.now() - start;
    await env.DB.prepare(
      "INSERT INTO service_status_logs (id, service_key, service_name, target_url, status, http_code, latency_ms, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind("st_" + crypto.randomUUID().slice(0, 14), t.key, t.name, t.url, status, httpCode, latency, now).run().catch(() => {});
  }
}
