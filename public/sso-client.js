/* ZEAIPC Accounts SSO Client SDK v3.0 (Instant No-Reload Switcher) — https://accounts.zeaipc.in/sso-client.js */
(function (global) {
  "use strict";
  var ISSUER = "https://accounts.zeaipc.in";

  function b64url(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function rand(n) {
    var a = new Uint8Array(n || 32);
    crypto.getRandomValues(a);
    return b64url(a);
  }
  async function sha256(str) {
    var d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return b64url(new Uint8Array(d));
  }
  function esc(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  async function fetchSessionFull() {
    try {
      var res = await fetch(ISSUER + "/oauth/session", { credentials: "include", cache: "no-store" });
      if (!res.ok) return null;
      var data = await res.json();
      return data && data.authenticated ? data : null;
    } catch (e) {
      return null;
    }
  }

  async function checkSession() {
    var data = await fetchSessionFull();
    return data ? data.user : null;
  }

  async function login(opts) {
    opts = opts || {};
    var state = rand(24);
    var verifier = rand(48);
    var challenge = await sha256(verifier);
    sessionStorage.setItem("zeaipc_state", state);
    sessionStorage.setItem("zeaipc_verifier", verifier);
    var p = new URLSearchParams({
      response_type: "code",
      client_id: opts.clientId || "zeaipc-main",
      redirect_uri: opts.redirectUri || (location.origin + "/login"),
      scope: opts.scope || "openid email profile console_id",
      state: state,
      code_challenge: challenge,
      code_challenge_method: "S256"
    });
    location.assign(ISSUER + "/oauth/authorize?" + p.toString());
  }

  async function handleCallback(opts) {
    opts = opts || {};
    var p = new URLSearchParams(location.search);
    if (p.get("error")) return { ok: false, error: p.get("error_description") || p.get("error") };
    var code = p.get("code");
    if (!code) return null;
    if (p.get("state") !== sessionStorage.getItem("zeaipc_state")) {
      return { ok: false, error: "Invalid state (PKCE check failed)." };
    }
    var res = await fetch(ISSUER + "/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        grant_type: "authorization_code",
        code: code,
        client_id: opts.clientId || "zeaipc-main",
        redirect_uri: opts.redirectUri || (location.origin + "/login"),
        code_verifier: sessionStorage.getItem("zeaipc_verifier") || ""
      })
    });
    var data = await res.json();
    sessionStorage.removeItem("zeaipc_state");
    sessionStorage.removeItem("zeaipc_verifier");
    history.replaceState(null, "", location.pathname);
    if (!res.ok) return { ok: false, error: data.error_description || "Token exchange failed." };
    return { ok: true, user: data.user, access_token: data.access_token, id_token: data.id_token };
  }

  function logout(returnTo) {
    var next = returnTo || (location.origin + "/");
    location.assign(ISSUER + "/oauth/logout?post_logout_redirect_uri=" + encodeURIComponent(next));
  }

  function applyTheme(mode) {
    try { localStorage.setItem("zeaipc_theme", mode); } catch (e) {}
    var dark = mode === "dark" || (mode === "system" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme-pref", mode);
    var m = document.getElementById("themeColorMeta");
    if (m) m.content = dark ? "#070b18" : "#e6eeff";
  }

  async function switchConsoleId(consoleId) {
    var res = await fetch(ISSUER + "/api/console/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ console_id: consoleId })
    });
    if (!res.ok) return null;
    var fresh = await fetchSessionFull();
    if (fresh) {
      window.dispatchEvent(new CustomEvent("zeaipc:account-switched", { detail: fresh }));
    }
    return fresh;
  }

  function injectSwitcherStyles() {
    if (document.getElementById("zeaipc-sw-style")) return;
    var s = document.createElement("style");
    s.id = "zeaipc-sw-style";
    s.textContent = [
      ".zsw-wrap{position:relative;display:inline-flex;align-items:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}",
      ".zsw-pill{display:inline-flex;align-items:center;gap:8px;padding:4px 10px 4px 4px;border-radius:999px;border:1px solid rgba(148,163,184,.35);background:rgba(15,23,42,.04);color:inherit;cursor:pointer;font-size:13px;font-weight:600;transition:background .15s,transform .12s;}",
      ".zsw-pill:active{transform:scale(.97);}",
      "html[data-theme='dark'] .zsw-pill{background:rgba(255,255,255,.06);border-color:rgba(148,163,184,.28);color:#f1f5f9;}",
      ".zsw-pill img,.zsw-pill .zsw-ini{width:30px;height:30px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:#2563eb;color:#fff;font-size:13px;font-weight:700;}",
      ".zsw-menu{position:absolute;right:0;top:calc(100% + 10px);width:300px;max-width:92vw;background:#fff;color:#0f172a;border:1px solid #e2e8f0;border-radius:16px;box-shadow:0 16px 40px rgba(2,6,23,.18);padding:14px;z-index:99999;display:none;}",
      "html[data-theme='dark'] .zsw-menu{background:#0f172a;color:#f8fafc;border-color:rgba(148,163,184,.22);box-shadow:0 18px 46px rgba(0,0,0,.55);}",
      ".zsw-menu.open{display:block;}",
      ".zsw-head{display:flex;gap:10px;align-items:center;padding-bottom:12px;border-bottom:1px solid rgba(148,163,184,.2);}",
      ".zsw-head img,.zsw-head .zsw-ini{width:44px;height:44px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:#2563eb;color:#fff;font-weight:700;flex-shrink:0;}",
      ".zsw-name{font-size:14px;font-weight:700;line-height:1.25;}",
      ".zsw-email{font-size:12px;opacity:.72;word-break:break-all;}",
      ".zsw-badge{display:inline-block;margin-top:4px;font-size:11px;padding:2px 8px;border-radius:999px;background:rgba(37,99,235,.12);color:#2563eb;font-weight:600;}",
      "html[data-theme='dark'] .zsw-badge{background:rgba(59,130,246,.2);color:#93c5fd;}",
      ".zsw-sec{padding:10px 0;border-bottom:1px solid rgba(148,163,184,.2);}",
      ".zsw-lbl{font-size:11px;font-weight:700;opacity:.6;text-transform:uppercase;letter-spacing:.4px;margin-bottom:6px;}",
      ".zsw-cid{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:10px;border:1px solid transparent;background:transparent;color:inherit;cursor:pointer;font-size:12.5px;text-align:left;transition:background .15s;}",
      ".zsw-cid:hover{background:rgba(148,163,184,.14);}",
      ".zsw-cid.active{background:rgba(37,99,235,.1);border-color:rgba(37,99,235,.28);}",
      ".zsw-cid[disabled]{opacity:.6;cursor:wait;}",
      ".zsw-links{display:grid;gap:4px;padding-top:10px;}",
      ".zsw-link{display:block;padding:8px 10px;border-radius:10px;text-decoration:none;color:inherit;font-size:13px;font-weight:500;}",
      ".zsw-link:hover{background:rgba(148,163,184,.14);}",
      ".zsw-themes{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:6px;}",
      ".zsw-thbtn{padding:6px;border-radius:8px;border:1px solid rgba(148,163,184,.28);background:transparent;color:inherit;font-size:11.5px;font-weight:600;cursor:pointer;}",
      ".zsw-out{width:100%;margin-top:8px;padding:8px 10px;border-radius:10px;border:1px solid rgba(239,68,68,.35);background:rgba(239,68,68,.08);color:#ef4444;font-weight:600;font-size:13px;cursor:pointer;}",
      "@media(max-width:900px){.zsw-pname{display:none;}.zsw-pill{padding:3px;}}@media(max-width:640px){.zsw-menu{position:fixed!important;top:64px!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;width:calc(100vw - 24px)!important;max-width:340px!important;max-height:calc(100vh - 84px)!important;overflow-y:auto!important;}}"
    ].join("");
    document.head.appendChild(s);
  }

  var _boundTargets = [];

  function drawSwitcher(el, data, opts, keepOpen) {
    if (!data || !data.user) {
      el.innerHTML = '<a href="' + ISSUER + '" style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:999px;background:#2563eb;color:#fff;text-decoration:none;font-size:13px;font-weight:600;">Sign in</a>';
      return;
    }
    var u = data.user;
    var consoles = data.consoles || (u && u.console_accounts) || [];
    var initial = esc((u.name || u.email || "Z").charAt(0).toUpperCase());
    var avatarHtml = u.picture ? '<img src="' + esc(u.picture) + '" alt="">' : '<span class="zsw-ini">' + initial + '</span>';
    var cidRows = consoles.map(function (c) {
      var active = c.console_id === u.console_id;
      return '<button type="button" class="zsw-cid' + (active ? ' active' : '') + '" data-cid="' + esc(c.console_id) + '">' +
        '<span><strong>' + esc(c.label || c.console_id) + '</strong><br><small style="opacity:.68;">' + esc(c.console_id) + '</small></span>' +
        '<span style="font-size:11.5px;font-weight:700;color:' + (active ? '#22c55e' : '#3b82f6') + ';">' + (active ? "Active" : "Switch") + '</span></button>';
    }).join("");

    el.innerHTML =
      '<div class="zsw-wrap">' +
        '<button type="button" class="zsw-pill" aria-label="ZEAIPC Account">' + avatarHtml +
          '<span class="zsw-pname">' + esc(u.console_id || (u.name || "Account").split(" ")[0]) + '</span>' +
        '</button>' +
        '<div class="zsw-menu' + (keepOpen ? ' open' : '') + '" role="menu">' +
          '<div class="zsw-head">' + avatarHtml +
            '<div><div class="zsw-name">' + esc(u.name || "ZEAIPC User") + '</div>' +
            '<div class="zsw-email">' + esc(u.email || "") + '</div>' +
            (u.console_id ? '<span class="zsw-badge">' + esc(u.console_id) + '</span>' : '') +
            '</div></div>' +
          (consoles.length ? '<div class="zsw-sec"><div class="zsw-lbl">Instant Switch Console ID</div>' + cidRows + '</div>' : '') +
          '<div class="zsw-sec"><div class="zsw-lbl">Theme</div><div class="zsw-themes">' +
            '<button type="button" class="zsw-thbtn" data-th="light">Light</button>' +
            '<button type="button" class="zsw-thbtn" data-th="dark">Dark</button>' +
            '<button type="button" class="zsw-thbtn" data-th="system">System</button>' +
          '</div></div>' +
          '<div class="zsw-links">' +
            '<a class="zsw-link" href="https://console.zeaipc.in">ZEAIPC Console</a>' +
            '<a class="zsw-link" href="' + ISSUER + '">Manage Account &amp; Passkeys</a>' +
            '<a class="zsw-link" href="' + ISSUER + '/developers/oauth">OAuth &amp; Developer Keys</a>' +
          '</div>' +
          '<button type="button" class="zsw-out">Sign out</button>' +
        '</div>' +
      '</div>';

    var wrap = el.querySelector(".zsw-wrap");
    var pill = el.querySelector(".zsw-pill");
    var menu = el.querySelector(".zsw-menu");
    pill.addEventListener("click", function (e) {
      e.stopPropagation();
      menu.classList.toggle("open");
    });
    document.addEventListener("click", function (e) {
      if (!wrap.contains(e.target)) menu.classList.remove("open");
    }, { once: false });

    el.querySelectorAll("[data-cid]").forEach(function (btn) {
      btn.addEventListener("click", async function (e) {
        e.stopPropagation();
        var cid = btn.getAttribute("data-cid");
        if (cid === u.console_id) return;
        el.querySelectorAll("[data-cid]").forEach(function (b) { b.disabled = true; });
        var fresh = await switchConsoleId(cid);
        if (fresh) {
          drawSwitcher(el, fresh, opts, false);
          if (typeof opts.onSwitch === "function") opts.onSwitch(fresh);
        } else {
          el.querySelectorAll("[data-cid]").forEach(function (b) { b.disabled = false; });
        }
      });
    });
    el.querySelectorAll("[data-th]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        applyTheme(btn.getAttribute("data-th"));
      });
    });
    el.querySelector(".zsw-out").addEventListener("click", function () {
      logout(opts.logoutRedirect || location.origin + "/");
    });
  }

  async function renderAccountSwitcher(target, opts) {
    opts = opts || {};
    var el = typeof target === "string" ? document.querySelector(target) : target;
    if (!el) return null;
    injectSwitcherStyles();
    var data = await fetchSessionFull();
    drawSwitcher(el, data, opts, false);
    if (_boundTargets.indexOf(el) === -1) {
      _boundTargets.push(el);
      window.addEventListener("zeaipc:account-switched", function (ev) {
        if (ev && ev.detail) drawSwitcher(el, ev.detail, opts, false);
      });
    }
    return data;
  }

  global.ZEAIPC_SSO = {
    issuer: ISSUER,
    checkSession: checkSession,
    fetchSessionFull: fetchSessionFull,
    switchConsoleId: switchConsoleId,
    renderAccountSwitcher: renderAccountSwitcher,
    applyTheme: applyTheme,
    login: login,
    handleCallback: handleCallback,
    logout: logout
  };
})(window);
