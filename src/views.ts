export function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function layout(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="theme-color" content="#e6eeff" />
<title>${esc(title)}</title>
<link rel="icon" type="image/png" href="/images/zeaipc.png" />
<style>
  :root{--bg:#f4f7ff;--card:#ffffff;--ink:#0b1437;--muted:#5a6789;--pri:#1d4fe8;--pri2:#0b2fd1;--line:rgba(11,47,209,.12);--ok:#0f9f6e;--err:#c92a2a}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:radial-gradient(circle at 20% 0%,#dce8ff 0%,#f5f8ff 52%,#eef2ff 100%);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px}
  .shell{width:100%;max-width:460px}
  .shell.wide{max-width:680px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:32px;box-shadow:0 22px 55px -20px rgba(11,47,209,.18)}
  .brand{display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:18px;text-decoration:none;color:inherit}
  .brand img{width:42px;height:42px;border-radius:12px;object-fit:contain;background:#fff;box-shadow:0 6px 18px rgba(11,47,209,.15)}
  .brand b{font-size:19px;letter-spacing:.4px}
  .brand small{display:block;font-size:10px;color:var(--muted);letter-spacing:1.2px}
  h1{margin:0 0 6px;font-size:24px;text-align:center}
  .sub{margin:0 0 22px;text-align:center;color:var(--muted);font-size:14px;line-height:1.5}
  .tabs{display:grid;grid-template-columns:1fr 1fr;background:#eef3ff;border-radius:12px;padding:4px;margin-bottom:18px}
  .tab{border:0;background:transparent;padding:9px;border-radius:9px;font:600 13px inherit;color:var(--muted);cursor:pointer}
  .tab.active{background:#fff;color:var(--pri);box-shadow:0 2px 8px rgba(11,47,209,.1)}
  label{display:block;font-size:12px;font-weight:600;color:var(--ink);margin:12px 0 5px}
  input,textarea{width:100%;padding:11px 13px;border-radius:11px;border:1px solid #cfd8ee;font:14px inherit;outline:none;transition:border-color .15s,box-shadow .15s}
  input:focus,textarea:focus{border-color:var(--pri);box-shadow:0 0 0 3px rgba(29,79,232,.14)}
  .btn{width:100%;margin-top:16px;padding:12px 16px;border-radius:12px;border:0;background:var(--pri);color:#fff;font:600 14px inherit;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:10px;text-decoration:none;transition:background .15s,transform .12s}
  .btn:hover{background:var(--pri2);transform:translateY(-1px)}
  .btn.ghost{background:#fff;color:var(--ink);border:1px solid #cfd8ee}
  .btn.ghost:hover{background:#f4f7ff}
  .btn.danger{background:#fff5f5;color:var(--err);border:1px solid #ffc9c9}
  .btn.danger:hover{background:#ffe3e3}
  .btn.sm{width:auto;margin:0;padding:8px 14px;font-size:13px;border-radius:10px}
  .or{display:flex;align-items:center;gap:12px;margin:18px 0;color:var(--muted);font-size:12px}
  .or::before,.or::after{content:"";flex:1;height:1px;background:var(--line)}
  .alert{display:none;padding:10px 12px;border-radius:10px;font-size:13px;margin-bottom:14px}
  .alert.show{display:block}
  .alert.err{background:#fff5f5;color:var(--err);border:1px solid #ffc9c9}
  .alert.ok{background:#ebfbee;color:var(--ok);border:1px solid #b2f2bb}
  .acc-row{display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;margin-bottom:10px;background:#fafcff}
  .acc-row.active{border-color:var(--pri);background:#eef3ff}
  .avatar{width:42px;height:42px;border-radius:50%;object-fit:cover;background:var(--pri);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0}
  .acc-info{flex:1;min-width:0}
  .acc-info b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .acc-info span{display:block;font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .cid{display:inline-block;margin-top:3px;padding:2px 8px;border-radius:999px;background:#dbe4ff;color:#1d4fe8;font:600 11px ui-monospace,Menlo,monospace}
  .apps{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-top:14px}
  .app{padding:11px 13px;border:1px solid var(--line);border-radius:12px;text-decoration:none;color:inherit;background:#fafcff;font-size:13px}
  .app b{display:block;color:var(--ink)}
  .app small{color:var(--muted);font-size:11px}
  .foot{margin-top:18px;text-align:center;font-size:12px;color:var(--muted)}
  .foot a{color:var(--pri);text-decoration:none}
  .row-between{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
  code{background:#eef3ff;color:#1d4fe8;padding:2px 6px;border-radius:6px;font-size:12px}
  .section{margin-top:22px;padding-top:18px;border-top:1px solid var(--line)}
</style>
</head>
<body>
${body}
<div class="foot">ZEAIPC Account Center · <a href="https://zeaipc.in">zeaipc.in</a> · <a href="https://developers.zeaipc.info">Developers</a> · <a href="https://zeaipc.in/privacy">Privacy</a></div>
</body>
</html>`;
}

const BRAND_HEADER = `
<a class="brand" href="https://zeaipc.in">
  <img src="/images/zeaipc.png" alt="ZEAIPC" />
  <span><b>ZEAIPC Accounts</b><small>SINGLE SIGN-ON HUB</small></span>
</a>`;

export function renderSignInPage(returnTo: string): string {
  return layout(
    "Sign in | ZEAIPC Accounts",
    `<div class="shell">
  <div class="card">
    ${BRAND_HEADER}
    <h1 id="pageTitle">Sign in</h1>
    <p class="sub">One account for Zikriyon AI, Zinkyte Search, ZikriyonDB, Console &amp; Developers.</p>
    <div class="tabs">
      <button type="button" class="tab active" id="tabIn">Sign In</button>
      <button type="button" class="tab" id="tabUp">Create Account</button>
    </div>
    <div class="alert err" id="errBox"></div>
    <form id="authForm">
      <div id="nameWrap" style="display:none">
        <label for="name">Full Name</label>
        <input id="name" type="text" placeholder="Your name" autocomplete="name" />
      </div>
      <label for="email">Email Address</label>
      <input id="email" type="email" required placeholder="you@example.com" autocomplete="email" />
      <label for="password">Password</label>
      <input id="password" type="password" required minlength="6" placeholder="••••••••" autocomplete="current-password" />
      <button type="submit" class="btn" id="submitBtn">Sign In</button>
    </form>
    <div class="or">or</div>
    <a class="btn ghost" href="/auth/google?return_to=${encodeURIComponent(returnTo)}">
      <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
      Continue with Google
    </a>
  </div>
</div>
<script>
(function(){
  var mode = "in";
  var returnTo = ${JSON.stringify(returnTo)};
  var tabIn = document.getElementById("tabIn");
  var tabUp = document.getElementById("tabUp");
  var nameWrap = document.getElementById("nameWrap");
  var title = document.getElementById("pageTitle");
  var btn = document.getElementById("submitBtn");
  var err = document.getElementById("errBox");

  function setMode(m){
    mode = m;
    tabIn.classList.toggle("active", m === "in");
    tabUp.classList.toggle("active", m === "up");
    nameWrap.style.display = m === "up" ? "block" : "none";
    title.textContent = m === "up" ? "Create ZEAIPC Account" : "Sign in";
    btn.textContent = m === "up" ? "Create Account" : "Sign In";
    err.classList.remove("show");
  }
  tabIn.onclick = function(){ setMode("in"); };
  tabUp.onclick = function(){ setMode("up"); };

  document.getElementById("authForm").addEventListener("submit", async function(e){
    e.preventDefault();
    err.classList.remove("show");
    btn.disabled = true;
    try {
      var endpoint = mode === "up" ? "/api/auth/signup" : "/api/auth/login";
      var res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: document.getElementById("name").value.trim(),
          email: document.getElementById("email").value.trim(),
          password: document.getElementById("password").value
        })
      });
      var data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed");
      location.assign(returnTo || "/");
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.add("show");
    } finally {
      btn.disabled = false;
    }
  });
})();
</script>`
  );
}

export interface ConsoleAccountRow {
  console_id: string;
  label: string;
  status: string;
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  picture: string;
  email_verified: number;
}

export function renderAccountHub(
  user: UserRow,
  consoles: ConsoleAccountRow[],
  activeConsoleId: string | null
): string {
  const avatar = user.picture && /^https:\/\//.test(user.picture)
    ? `<img class="avatar" src="${esc(user.picture)}" alt="" referrerpolicy="no-referrer" />`
    : `<div class="avatar">${esc((user.name || user.email).charAt(0).toUpperCase())}</div>`;

  const consoleRows = consoles.length
    ? consoles
        .map((c) => {
          const isAct = c.console_id === activeConsoleId;
          return `<div class="acc-row ${isAct ? "active" : ""}">
            ${avatar}
            <div class="acc-info">
              <b>${esc(c.label)}</b>
              <span>${esc(user.email)}</span>
              <span class="cid">${esc(c.console_id)}</span>
            </div>
            ${
              isAct
                ? `<span style="font-size:12px;font-weight:700;color:#1d4fe8">Active</span>`
                : `<button class="btn ghost sm" onclick="switchConsole('${esc(c.console_id)}')">Switch</button>`
            }
          </div>`;
        })
        .join("")
    : `<p style="font-size:13px;color:var(--muted);margin:8px 0">No Console ID yet. Normal apps (Zikriyon AI, Zinkyte) work without a Console ID. Create one whenever you need Developer Console, ZikriyonDB or API keys.</p>`;

  return layout(
    "ZEAIPC Account Center",
    `<div class="shell wide">
  <div class="card">
    <div class="row-between">
      ${BRAND_HEADER}
      <a class="btn danger sm" href="/oauth/logout?post_logout_redirect_uri=https%3A%2F%2Fzeaipc.in%2F">Sign out everywhere</a>
    </div>

    <div class="acc-row active" style="margin-top:6px">
      ${avatar}
      <div class="acc-info">
        <b>${esc(user.name)}</b>
        <span>${esc(user.email)}</span>
        ${activeConsoleId ? `<span class="cid">Active Console ID: ${esc(activeConsoleId)}</span>` : `<span class="cid" style="background:#edf2f7;color:#4a5568">Standard Account</span>`}
      </div>
      <a class="btn ghost sm" href="/developers/oauth">OAuth Apps</a>
    </div>

    <div class="section">
      <div class="row-between" style="margin-bottom:10px">
        <b style="font-size:15px">Your Console Accounts (Multi-Account)</b>
        <button class="btn sm" onclick="createConsole()">+ New Console ID</button>
      </div>
      <div class="alert ok" id="okBox"></div>
      <div class="alert err" id="errBox"></div>
      ${consoleRows}
    </div>

    <div class="section">
      <b style="font-size:15px">ZEAIPC Ecosystem (Auto-Login Ready)</b>
      <div class="apps">
        <a class="app" href="https://zeaipc.in"><b>ZEAIPC Home</b><small>zeaipc.in</small></a>
        <a class="app" href="https://zikriyonai.zeaipc.in"><b>Zikriyon AI</b><small>zikriyonai.zeaipc.in</small></a>
        <a class="app" href="https://zinkyte.zeaipc.in"><b>Zinkyte Search</b><small>zinkyte.zeaipc.in</small></a>
        <a class="app" href="https://developers.zeaipc.info"><b>Developers &amp; Docs</b><small>developers.zeaipc.info</small></a>
      </div>
    </div>
  </div>
</div>
<script>
async function createConsole(){
  var label = prompt("Label for this Console Account (e.g. Personal, Client-1, Prod):", "Workspace " + (${consoles.length} + 1));
  if (!label) return;
  var res = await fetch("/api/console/create", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ label: label }) });
  var data = await res.json();
  if (!res.ok) { alert(data.error || "Failed"); return; }
  location.reload();
}
async function switchConsole(cid){
  var res = await fetch("/api/console/switch", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ console_id: cid }) });
  if (res.ok) location.reload();
  else alert("Could not switch account");
}
</script>`
  );
}

export function renderConsentPage(opts: {
  appName: string;
  clientId: string;
  redirectUri: string;
  scope: string;
  state: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  user: UserRow;
  consoles: ConsoleAccountRow[];
  requireConsoleId: boolean;
}): string {
  const avatar = opts.user.picture && /^https:\/\//.test(opts.user.picture)
    ? `<img class="avatar" src="${esc(opts.user.picture)}" alt="" referrerpolicy="no-referrer" />`
    : `<div class="avatar">${esc((opts.user.name || opts.user.email).charAt(0).toUpperCase())}</div>`;

  const choices = [
    ...(!opts.requireConsoleId
      ? `<label class="acc-row active" style="cursor:pointer;margin:0 0 10px">
          <input type="radio" name="console_id" value="" checked style="width:auto" />
          ${avatar}
          <div class="acc-info"><b>${esc(opts.user.name)}</b><span>${esc(opts.user.email)}</span><span class="cid" style="background:#edf2f7;color:#4a5568">Standard Account</span></div>
        </label>`
      : ""),
    ...opts.consoles.map(
      (c, i) => `<label class="acc-row" style="cursor:pointer;margin:0 0 10px">
        <input type="radio" name="console_id" value="${esc(c.console_id)}" ${opts.requireConsoleId && i === 0 ? "checked" : ""} style="width:auto" />
        ${avatar}
        <div class="acc-info"><b>${esc(c.label)}</b><span>${esc(opts.user.email)}</span><span class="cid">${esc(c.console_id)}</span></div>
      </label>`
    ),
  ].join("");

  return layout(
    `Continue to ${opts.appName} | ZEAIPC Accounts`,
    `<div class="shell">
  <div class="card">
    ${BRAND_HEADER}
    <h1>Continue to ${esc(opts.appName)}</h1>
    <p class="sub">Choose the ZEAIPC account you want to share with <strong>${esc(opts.appName)}</strong>.</p>
    <form method="POST" action="/oauth/consent">
      <input type="hidden" name="client_id" value="${esc(opts.clientId)}" />
      <input type="hidden" name="redirect_uri" value="${esc(opts.redirectUri)}" />
      <input type="hidden" name="scope" value="${esc(opts.scope)}" />
      <input type="hidden" name="state" value="${esc(opts.state)}" />
      <input type="hidden" name="code_challenge" value="${esc(opts.codeChallenge)}" />
      <input type="hidden" name="code_challenge_method" value="${esc(opts.codeChallengeMethod)}" />
      ${choices}
      <button type="submit" class="btn">Continue</button>
      <a class="btn ghost" href="${esc(opts.redirectUri)}?error=access_denied${opts.state ? "&state=" + encodeURIComponent(opts.state) : ""}">Cancel</a>
    </form>
  </div>
</div>`
  );
}

export function renderOAuthAppsPage(clients: Array<{ client_id: string; app_name: string; redirect_uris: string }>): string {
  const rows = clients
    .map(
      (c) => `<div class="acc-row" style="align-items:flex-start">
        <div class="acc-info">
          <b>${esc(c.app_name)}</b>
          <span class="cid">client_id: ${esc(c.client_id)}</span>
          <span style="margin-top:4px">${esc(c.redirect_uris)}</span>
        </div>
      </div>`
    )
    .join("");

  return layout(
    "OAuth Clients | ZEAIPC Accounts",
    `<div class="shell wide">
  <div class="card">
    <div class="row-between">
      ${BRAND_HEADER}
      <a class="btn ghost sm" href="/">← Back to Account</a>
    </div>
    <h1 style="text-align:left;font-size:20px;margin-top:6px">"Continue with ZEAIPC" OAuth Clients</h1>
    <p class="sub" style="text-align:left">Register an app to get a <code>client_id</code> and enable ZEAIPC Single Sign-On.</p>
    <form id="newApp">
      <label for="appName">App Name</label>
      <input id="appName" required placeholder="My Awesome App" />
      <label for="redirects">Allowed Redirect URIs (comma separated)</label>
      <input id="redirects" required placeholder="https://myapp.com/api/auth/zeaipc/callback" />
      <button type="submit" class="btn sm">Register OAuth Client</button>
    </form>
    <div class="alert ok" id="createdBox" style="margin-top:12px"></div>
    <div class="section">${rows || '<p style="color:var(--muted);font-size:13px">No custom OAuth apps registered yet.</p>'}</div>
  </div>
</div>
<script>
document.getElementById("newApp").addEventListener("submit", async function(e){
  e.preventDefault();
  var uris = document.getElementById("redirects").value.split(",").map(function(s){return s.trim();}).filter(Boolean);
  var res = await fetch("/api/oauth/clients", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ app_name: document.getElementById("appName").value.trim(), redirect_uris: uris }) });
  var data = await res.json();
  if (!res.ok) { alert(data.error || "Failed"); return; }
  var box = document.getElementById("createdBox");
  box.innerHTML = "Created! <b>client_id:</b> <code>" + data.client_id + "</code> · <b>client_secret:</b> <code>" + data.client_secret + "</code> (save it now!)";
  box.classList.add("show");
});
</script>`
  );
}
