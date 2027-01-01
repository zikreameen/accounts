/* ZEAIPC Accounts SSO Client SDK v2.0 — https://accounts.zeaipc.in/sso-client.js */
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

  async function checkSession() {
    try {
      var res = await fetch(ISSUER + "/oauth/session", { credentials: "include" });
      if (!res.ok) return null;
      var data = await res.json();
      return data && data.authenticated ? data.user : null;
    } catch (e) {
      return null;
    }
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

  global.ZEAIPC_SSO = {
    issuer: ISSUER,
    checkSession: checkSession,
    login: login,
    handleCallback: handleCallback,
    logout: logout
  };
})(window);
