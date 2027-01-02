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
<meta name="theme-color" content="#e6eeff" id="themeMeta" />
<title>${esc(title)}</title>
<link rel="icon" type="image/png" href="/images/zeaipc.png" />
<script>
(function(){
  try {
    var pref = localStorage.getItem("zeaipc_theme") || "system";
    var dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme-pref", pref);
    var m = document.getElementById("themeMeta");
    if (m) m.content = dark ? "#070b18" : "#e6eeff";
  } catch (e) {}
})();
</script>
<style>
  :root{--bg:#f4f7ff;--card:#ffffff;--ink:#0b1437;--muted:#5a6789;--pri:#1d4fe8;--pri2:#0b2fd1;--line:rgba(11,47,209,.12);--soft:#fafcff;--soft2:#eef3ff;--inp:#cfd8ee;--ok:#0f9f6e;--err:#c92a2a;--shadow:0 22px 55px -20px rgba(11,47,209,.18)}
  html[data-theme="dark"]{color-scheme:dark;--bg:#070b18;--card:#0f1730;--ink:#e8eeff;--muted:#9aa9cf;--pri:#3b82f6;--pri2:#2563eb;--line:rgba(148,163,255,.16);--soft:#121c3a;--soft2:#162347;--inp:rgba(148,163,255,.26);--ok:#34d399;--err:#ff8787;--shadow:0 24px 60px -20px rgba(0,0,0,.75)}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:radial-gradient(circle at 20% 0%,rgba(59,130,246,.16) 0%,var(--bg) 52%,var(--bg) 100%);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px 16px}
  .shell{width:100%;max-width:460px}
  .shell.wide{max-width:760px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:28px;box-shadow:var(--shadow)}
  .brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:inherit}
  .brand.center{justify-content:center;margin-bottom:18px}
  .brand img{width:40px;height:40px;border-radius:12px;object-fit:contain;background:#fff;box-shadow:0 6px 18px rgba(11,47,209,.15)}
  .brand b{font-size:18px;letter-spacing:.3px}
  .brand small{display:block;font-size:10px;color:var(--muted);letter-spacing:1.2px}
  h1{margin:0 0 6px;font-size:24px;text-align:center}
  .sub{margin:0 0 20px;text-align:center;color:var(--muted);font-size:14px;line-height:1.5}
  .tabs{display:grid;grid-template-columns:1fr 1fr;background:var(--soft2);border-radius:12px;padding:4px;margin-bottom:18px}
  .tab{border:0;background:transparent;padding:9px;border-radius:9px;font:600 13px inherit;color:var(--muted);cursor:pointer}
  .tab.active{background:var(--card);color:var(--pri);box-shadow:0 2px 8px rgba(11,47,209,.12)}
  label{display:block;font-size:12px;font-weight:600;color:var(--ink);margin:12px 0 5px}
  input,textarea{width:100%;padding:11px 13px;border-radius:11px;border:1px solid var(--inp);background:var(--soft);color:var(--ink);font:14px inherit;outline:none;transition:border-color .15s,box-shadow .15s}
  input:focus,textarea:focus{border-color:var(--pri);box-shadow:0 0 0 3px rgba(59,130,246,.18)}
  .btn{width:100%;margin-top:14px;padding:11px 16px;border-radius:12px;border:0;background:var(--pri);color:#fff;font:600 14px inherit;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;transition:background .15s,transform .12s}
  .btn:hover{background:var(--pri2);transform:translateY(-1px)}
  .btn:disabled{opacity:.6;cursor:not-allowed;transform:none}
  .btn.ghost{background:var(--soft);color:var(--ink);border:1px solid var(--inp)}
  .btn.ghost:hover{background:var(--soft2)}
  .btn.danger{background:rgba(201,42,42,.1);color:var(--err);border:1px solid rgba(255,107,107,.35)}
  .btn.danger:hover{background:rgba(201,42,42,.2)}
  .btn.danger-solid{background:#c92a2a;color:#fff}
  .btn.danger-solid:hover{background:#a61e1e}
  .btn.sm{width:auto;margin:0;padding:7px 12px;font-size:12px;border-radius:9px}
  .or{display:flex;align-items:center;gap:12px;margin:18px 0;color:var(--muted);font-size:12px}
  .or::before,.or::after{content:"";flex:1;height:1px;background:var(--line)}
  .alert{display:none;padding:10px 12px;border-radius:10px;font-size:13px;margin-bottom:12px}
  .alert.show{display:block}
  .alert.err{background:rgba(201,42,42,.12);color:var(--err);border:1px solid rgba(255,107,107,.35)}
  .alert.ok{background:rgba(15,159,110,.12);color:var(--ok);border:1px solid rgba(52,211,153,.35)}
  .acc-row{display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;margin-bottom:10px;background:var(--soft);flex-wrap:wrap}
  .acc-row.active{border-color:var(--pri);background:var(--soft2)}
  .avatar{width:44px;height:44px;border-radius:50%;object-fit:cover;background:var(--pri);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0}
  .avatar.lg{width:76px;height:76px;font-size:28px;margin:0 auto 12px;border:3px solid var(--line)}
  .acc-info{flex:1;min-width:160px}
  .acc-info b{display:block;font-size:14px}
  .acc-info span{display:block;font-size:12px;color:var(--muted);word-break:break-all}
  .cid{display:inline-block;margin-top:4px;padding:2px 8px;border-radius:999px;background:rgba(59,130,246,.16);color:var(--pri);font:600 11px ui-monospace,Menlo,monospace}
  .acts{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  .apps{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin-top:12px}
  .app{padding:11px 13px;border:1px solid var(--line);border-radius:12px;text-decoration:none;color:inherit;background:var(--soft);font-size:13px}
  .app:hover{border-color:var(--pri)}
  .app b{display:block;color:var(--ink)}
  .app small{color:var(--muted);font-size:11px}
  .foot{margin-top:18px;text-align:center;font-size:12px;color:var(--muted)}
  .foot a{color:var(--pri);text-decoration:none}
  .row-between{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
  .section{margin-top:22px;padding-top:18px;border-top:1px solid var(--line)}
  code{background:var(--soft2);color:var(--pri);padding:2px 6px;border-radius:6px;font-size:12px}
  .theme-seg{display:inline-grid;grid-template-columns:repeat(3,1fr);gap:2px;padding:3px;border-radius:10px;background:var(--soft2);border:1px solid var(--line)}
  .theme-seg button{border:0;background:transparent;color:var(--muted);font:600 11px inherit;padding:5px 8px;border-radius:7px;cursor:pointer}
  .theme-seg button.active{background:var(--card);color:var(--pri);box-shadow:0 2px 6px rgba(0,0,0,.1)}
  .top-bar{display:flex;justify-content:flex-end;margin-bottom:12px;width:100%}

  /* === Branded In-Page Modals & Toast (Zero browser popups!) === */
  .modal-bg{position:fixed;inset:0;background:rgba(5,9,24,.62);backdrop-filter:blur(6px);z-index:500;display:none;align-items:center;justify-content:center;padding:16px}
  .modal-bg.open{display:flex}
  .modal-box{width:100%;max-width:420px;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:24px;box-shadow:0 28px 70px rgba(0,0,0,.45);animation:mpop .16s ease-out}
  @keyframes mpop{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}
  .modal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
  .modal-head h3{margin:0;font-size:17px}
  .modal-x{width:32px;height:32px;border-radius:999px;border:1px solid var(--line);background:var(--soft);color:var(--ink);font-size:18px;line-height:1;cursor:pointer;display:grid;place-items:center}
  .modal-desc{margin:0 0 12px;font-size:13px;color:var(--muted);line-height:1.45}
  .modal-acts{display:flex;justify-content:flex-end;gap:8px;margin-top:16px;flex-wrap:wrap}
  .upload-drop{border:1.5px dashed var(--inp);border-radius:14px;padding:16px;text-align:center;background:var(--soft);cursor:pointer;margin:10px 0;transition:border-color .15s}
  .upload-drop:hover{border-color:var(--pri)}
  .upload-drop b{display:block;font-size:13px;color:var(--pri)}
  .upload-drop span{font-size:11px;color:var(--muted)}
  .toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(20px);background:#0b1437;color:#fff;padding:10px 18px;border-radius:999px;font:600 13px inherit;box-shadow:0 12px 30px rgba(0,0,0,.35);opacity:0;pointer-events:none;transition:.2s;z-index:900;max-width:calc(100vw - 32px);text-align:center}
  .toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
  .toast.ok{background:#0f9f6e}
  .toast.err{background:#c92a2a}
  @media(max-width:520px){.card{padding:20px 16px;border-radius:20px}.modal-box{padding:20px 16px}}
</style>
</head>
<body>
<div class="shell ${body.includes('data-wide="1"') ? "wide" : ""}">
  <div class="top-bar">
    <div class="theme-seg" role="group" aria-label="Theme">
      <button type="button" data-theme-set="light">Light</button>
      <button type="button" data-theme-set="dark">Dark</button>
      <button type="button" data-theme-set="system">System</button>
    </div>
  </div>
  ${body}
  <div class="foot">ZEAIPC Account Center · <a href="https://zeaipc.in">zeaipc.in</a> · <a href="https://developers.zeaipc.info">Developers</a> · <a href="https://zeaipc.in/privacy">Privacy</a></div>
</div>
<div class="toast" id="zToast" role="status"></div>
<script>
(function(){
  function apply(pref){
    pref = (pref==="light"||pref==="dark"||pref==="system") ? pref : "system";
    try{localStorage.setItem("zeaipc_theme",pref);}catch(e){}
    var dark = pref==="dark" || (pref==="system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme-pref", pref);
    var m = document.getElementById("themeMeta"); if(m) m.content = dark ? "#070b18" : "#e6eeff";
    document.querySelectorAll("[data-theme-set]").forEach(function(b){ b.classList.toggle("active", b.getAttribute("data-theme-set")===pref); });
  }
  apply(localStorage.getItem("zeaipc_theme") || "system");
  document.querySelectorAll("[data-theme-set]").forEach(function(b){
    b.addEventListener("click", function(){ apply(b.getAttribute("data-theme-set")); });
  });
  var _tt = null;
  window.zToast = function(msg, type){
    var el = document.getElementById("zToast");
    if (!el) return;
    el.textContent = msg;
    el.className = "toast show" + (type ? " " + type : "");
    clearTimeout(_tt);
    _tt = setTimeout(function(){ el.classList.remove("show"); }, 3200);
  };
})();
</script>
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
    `<div class="card">
  <a class="brand center" href="https://zeaipc.in">
    <img src="/images/zeaipc.png" alt="ZEAIPC" />
    <span><b>ZEAIPC Accounts</b><small>SINGLE SIGN-ON HUB</small></span>
  </a>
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
  <a class="btn ghost" style="margin-top:0" href="/auth/google?return_to=${encodeURIComponent(returnTo)}">
    <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
    Continue with Google
  </a>
  <button type="button" class="btn ghost" id="passkeyBtn" style="margin-top:10px">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 11a4 4 0 0 1 4 4v2"/><path d="M8 15a4 4 0 0 1 8 0"/><path d="M12 3a9 9 0 0 0-9 9v3"/><path d="M21 12a9 9 0 0 0-9-9"/><path d="M12 7a5 5 0 0 1 5 5v4"/><path d="M7 12a5 5 0 0 1 5-5"/></svg>
    Sign in with Passkey / Fingerprint
  </button>
</div>
<script>
(function(){
  var mode="in", returnTo=${JSON.stringify(returnTo)};
  var tabIn=document.getElementById("tabIn"), tabUp=document.getElementById("tabUp");
  var nameWrap=document.getElementById("nameWrap"), title=document.getElementById("pageTitle"), btn=document.getElementById("submitBtn"), err=document.getElementById("errBox");
  function showErr(m){err.textContent=m;err.classList.add("show");}
  function setMode(m){
    mode=m; tabIn.classList.toggle("active",m==="in"); tabUp.classList.toggle("active",m==="up");
    nameWrap.style.display=m==="up"?"block":"none";
    title.textContent=m==="up"?"Create ZEAIPC Account":"Sign in";
    btn.textContent=m==="up"?"Create Account":"Sign In";
    err.classList.remove("show");
  }
  tabIn.onclick=function(){setMode("in");}; tabUp.onclick=function(){setMode("up");};
  document.getElementById("authForm").addEventListener("submit", async function(e){
    e.preventDefault(); err.classList.remove("show"); btn.disabled=true;
    try{
      var res=await fetch(mode==="up"?"/api/auth/signup":"/api/auth/login",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:document.getElementById("name").value.trim(),email:document.getElementById("email").value.trim(),password:document.getElementById("password").value})});
      var data=await res.json(); if(!res.ok) throw new Error(data.error||"Authentication failed");
      location.assign(returnTo||"/");
    }catch(ex){showErr(ex.message);}finally{btn.disabled=false;}
  });
  function b64uToBuf(s){s=s.split("-").join("+").split("_").join("/");while(s.length%4)s+="=";var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer;}
  function bufToB64u(buf){var a=new Uint8Array(buf),s="";for(var i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s).split("+").join("-").split("/").join("_").replace(/=+$/,"");}
  var pkBtn=document.getElementById("passkeyBtn");
  if(pkBtn){
    pkBtn.addEventListener("click", async function(){
      err.classList.remove("show");
      if(!window.PublicKeyCredential){showErr("Passkeys are not supported on this browser.");return;}
      pkBtn.disabled=true;
      try{
        var oRes=await fetch("/api/passkey/auth/options",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:"{}"});
        var opts=await oRes.json(); if(!oRes.ok) throw new Error(opts.error||"Passkey init failed");
        var cred=await navigator.credentials.get({publicKey:{challenge:b64uToBuf(opts.challenge),rpId:opts.rpId,userVerification:"preferred",timeout:60000}});
        if(!cred) throw new Error("Passkey cancelled.");
        var vRes=await fetch("/api/passkey/auth/verify",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:bufToB64u(cred.rawId),authenticatorData:bufToB64u(cred.response.authenticatorData),clientDataJSON:bufToB64u(cred.response.clientDataJSON),signature:bufToB64u(cred.response.signature)})});
        var vData=await vRes.json(); if(!vRes.ok) throw new Error(vData.error||"Passkey verification failed");
        location.assign(returnTo||"/");
      }catch(ex){showErr(ex.message||"Passkey login failed.");}finally{pkBtn.disabled=false;}
    });
  }
})();
</script>`
  );
}

export interface ConsoleAccountRow { console_id: string; label: string; status: string; picture?: string; }
export interface UserRow { id: string; email: string; name: string; picture: string; email_verified: number; has_password?: number; }
export interface SessionRow { id: string; user_agent: string; expires_at: number; created_at: number; active_console_id: string | null; }
export interface AliasRow { alias: string; label: string; status: string; forwarded_count: number; }
export interface PasskeyRow { credential_id: string; label: string; created_at: number; }

export function renderAccountHub(
  user: UserRow,
  consoles: ConsoleAccountRow[],
  activeConsoleId: string | null,
  sessions: SessionRow[],
  currentSessionId: string,
  aliases: AliasRow[] = [],
  passkeys: PasskeyRow[] = [],
  shieldDomain: string = "zeaipc.info"
): string {
  const renderAvatar = (src?: string, fallbackLabel?: string, extraClass = "") => {
    const valid = src && (/^https:\/\//.test(src) || /^data:image\/(png|jpeg|jpg|webp);base64,/.test(src));
    if (valid) return `<img class="avatar ${extraClass}" src="${esc(src)}" alt="" referrerpolicy="no-referrer" />`;
    return `<div class="avatar ${extraClass}">${esc((fallbackLabel || user.name || user.email).charAt(0).toUpperCase())}</div>`;
  };
  const activeConsole = consoles.find((c) => c.console_id === activeConsoleId);
  const avatar = renderAvatar(activeConsole?.picture || user.picture, user.name || user.email);

  const consoleRows = consoles.length
    ? consoles.map((c) => {
        const isAct = c.console_id === activeConsoleId;
        return `<div class="acc-row ${isAct ? "active" : ""}">
          ${renderAvatar(c.picture || user.picture, c.label)}
          <div class="acc-info">
            <b>${esc(c.label)}</b>
            <span>${esc(user.email)}</span>
            <span class="cid">${esc(c.console_id)}</span>
          </div>
          <div class="acts">
            ${isAct ? `<span style="font-size:12px;font-weight:700;color:var(--pri);padding:0 4px">Active</span>` : `<button type="button" class="btn ghost sm" data-switch="${esc(c.console_id)}">Switch</button>`}
            <button type="button" class="btn ghost sm" data-pic="${esc(c.console_id)}" data-pic-src="${esc(c.picture || "")}" data-pic-label="${esc(c.label)}">Photo</button>
            <button type="button" class="btn ghost sm" data-rename="${esc(c.console_id)}" data-rename-label="${esc(c.label)}">Rename</button>
            <button type="button" class="btn danger sm" data-del-console="${esc(c.console_id)}">Delete</button>
          </div>
        </div>`;
      }).join("")
    : `<p style="font-size:13px;color:var(--muted);margin:8px 0">No Console ID yet. Standard apps work without one — create a Console ID whenever you need Developer Console, ZikriyonDB or API keys.</p>`;

  const sessRows = sessions.map((s) => {
    const isCur = s.id === currentSessionId;
    const ua = (s.user_agent || "Browser").slice(0, 68);
    return `<div class="acc-row ${isCur ? "active" : ""}">
      <div class="acc-info">
        <b>${isCur ? "This Device (Current)" : "Signed-in Device"}</b>
        <span>${esc(ua)}</span>
        <span style="font-size:11px;margin-top:2px">Expires: ${new Date(s.expires_at * 1000).toLocaleDateString()}</span>
      </div>
      ${isCur ? "" : `<button type="button" class="btn danger sm" data-revoke-sess="${esc(s.id)}">Revoke</button>`}
    </div>`;
  }).join("");

  return layout(
    "ZEAIPC Account Center",
    `<div class="card" data-wide="1">
  <div class="row-between">
    ${BRAND_HEADER}
    <a class="btn danger sm" href="/oauth/logout?post_logout_redirect_uri=https%3A%2F%2Fzeaipc.in%2F">Sign out everywhere</a>
  </div>

  <div class="acc-row active" style="margin-top:16px">
    ${avatar}
    <div class="acc-info">
      <b>${esc(user.name)}</b>
      <span>${esc(user.email)}</span>
      ${activeConsoleId ? `<span class="cid">Active Console ID: ${esc(activeConsoleId)}</span>` : `<span class="cid">Standard Account</span>`}
    </div>
    <a class="btn ghost sm" href="/developers/oauth">OAuth Apps</a>
  </div>

  <div class="section">
    <div class="row-between" style="margin-bottom:12px">
      <div>
        <b style="font-size:15px">Console Accounts (Multi-Account)</b>
        <div style="font-size:12px;color:var(--muted)">Create multiple unique Console IDs under one email.</div>
      </div>
      <button type="button" class="btn sm" onclick="openModal('mNewConsole')">+ New Console ID</button>
    </div>
    ${consoleRows}
  </div>

  <div class="section">
    <div class="row-between" style="margin-bottom:12px">
      <div>
        <b style="font-size:15px">ZEAIPC Shield Mail (Hide My Email)</b>
        <div style="font-size:12px;color:var(--muted)">Private <code>@${esc(shieldDomain)}</code> aliases for OTPs &amp; signups.</div>
      </div>
      <button type="button" class="btn sm" onclick="openModal('mNewAlias')">+ New Shield Alias</button>
    </div>
    ${aliases.length ? aliases.map((a) => `<div class="acc-row">
      <div class="acc-info">
        <b>${esc(a.label)}</b>
        <span class="cid">${esc(a.alias)}</span>
        <span style="font-size:11px;margin-top:3px">${a.status === "active" ? "Active" : "Paused (blocking spam)"} · Forwarded: ${a.forwarded_count}</span>
      </div>
      <div class="acts">
        <button type="button" class="btn ghost sm" data-copy="${esc(a.alias)}">Copy</button>
        <button type="button" class="btn ghost sm" data-toggle-alias="${esc(a.alias)}" data-next-status="${a.status === "active" ? "paused" : "active"}">${a.status === "active" ? "Pause" : "Resume"}</button>
        <button type="button" class="btn danger sm" data-del-alias="${esc(a.alias)}">Delete</button>
      </div>
    </div>`).join("") : `<p style="font-size:13px;color:var(--muted);margin:6px 0">No Shield aliases yet. Create one for private OTP &amp; signup protection.</p>`}
  </div>

  <div class="section">
    <div class="row-between" style="margin-bottom:12px">
      <div>
        <b style="font-size:15px">Passkeys &amp; Fingerprint Login</b>
        <div style="font-size:12px;color:var(--muted)">Sign in with phone fingerprint, Face ID, or laptop PIN.</div>
      </div>
      <button type="button" class="btn sm" onclick="openModal('mNewPasskey')">+ Add Passkey</button>
    </div>
    ${passkeys.length ? passkeys.map((p) => `<div class="acc-row">
      <div class="acc-info">
        <b>${esc(p.label)}</b>
        <span style="font-size:11px">Added: ${new Date(p.created_at * 1000).toLocaleDateString()}</span>
      </div>
      <button type="button" class="btn danger sm" data-del-pk="${esc(p.credential_id)}">Remove</button>
    </div>`).join("") : `<p style="font-size:13px;color:var(--muted);margin:6px 0">No passkeys registered yet.</p>`}
  </div>

  <div class="section">
    <b style="font-size:15px">Security &amp; Password</b>
    <p style="font-size:12px;color:var(--muted);margin:4px 0 10px">${user.has_password ? "Update your password for email/password sign-in." : "You signed up with Google. Set a password if you also want email/password login."}</p>
    <form id="pwForm" style="display:flex;gap:8px;flex-wrap:wrap">
      ${user.has_password ? `<input id="curPw" type="password" placeholder="Current password" style="flex:1;min-width:150px" />` : ""}
      <input id="newPw" type="password" minlength="6" required placeholder="New password (min 6 chars)" style="flex:1;min-width:180px" />
      <button class="btn sm" type="submit">Save Password</button>
    </form>
  </div>

  <div class="section">
    <div class="row-between" style="margin-bottom:10px">
      <b style="font-size:15px">Active Devices &amp; Sessions (${sessions.length})</b>
      ${sessions.length > 1 ? `<button type="button" class="btn danger sm" id="revokeOthersBtn">Log out other devices</button>` : ""}
    </div>
    ${sessRows}
  </div>

  <div class="section">
    <b style="font-size:15px">ZEAIPC Ecosystem (Auto-Login Enabled)</b>
    <div class="apps">
      <a class="app" href="https://zeaipc.in"><b>ZEAIPC Home</b><small>zeaipc.in</small></a>
      <a class="app" href="https://zikriyonai.zeaipc.in"><b>Zikriyon AI</b><small>zikriyonai.zeaipc.in</small></a>
      <a class="app" href="https://zinkyte.zeaipc.in"><b>Zinkyte Search</b><small>zinkyte.zeaipc.in</small></a>
      <a class="app" href="https://developers.zeaipc.info"><b>Developers &amp; Docs</b><small>developers.zeaipc.info</small></a>
    </div>
  </div>
</div>

<!-- Real In-Page Modals (Zero browser popups!) -->
<div class="modal-bg" id="mNewConsole">
  <div class="modal-box">
    <div class="modal-head"><h3>Create Console Account</h3><button type="button" class="modal-x" data-close>×</button></div>
    <p class="modal-desc">A unique <code>ZEA-XXXX-XXXX</code> Console ID will be created under your email.</p>
    <form id="fNewConsole">
      <label for="newCidLabel">Account Label</label>
      <input id="newCidLabel" required maxlength="60" placeholder="e.g. Personal, Client-1, Production" value="Workspace ${consoles.length + 1}" />
      <div class="modal-acts">
        <button type="button" class="btn ghost sm" data-close>Cancel</button>
        <button type="submit" class="btn sm">Create Console ID</button>
      </div>
    </form>
  </div>
</div>

<div class="modal-bg" id="mRenameConsole">
  <div class="modal-box">
    <div class="modal-head"><h3>Rename Console ID</h3><button type="button" class="modal-x" data-close>×</button></div>
    <p class="modal-desc">Updating label for <code id="renCidCode"></code></p>
    <form id="fRenameConsole">
      <input type="hidden" id="renCidVal" />
      <label for="renCidLabel">New Label</label>
      <input id="renCidLabel" required maxlength="60" placeholder="Enter new name" />
      <div class="modal-acts">
        <button type="button" class="btn ghost sm" data-close>Cancel</button>
        <button type="submit" class="btn sm">Save Name</button>
      </div>
    </form>
  </div>
</div>

<div class="modal-bg" id="mPic">
  <div class="modal-box">
    <div class="modal-head"><h3>Profile Picture</h3><button type="button" class="modal-x" data-close>×</button></div>
    <p class="modal-desc">Custom avatar for <code id="picCidCode"></code></p>
    <div id="picPreviewWrap" style="text-align:center"></div>
    <form id="fPic">
      <input type="hidden" id="picCidVal" />
      <input type="file" id="picFileInput" accept="image/png,image/jpeg,image/webp" style="display:none" />
      <div class="upload-drop" id="picDropBtn">
        <b>Choose Photo from Phone / PC</b>
        <span>PNG, JPG or WebP · Auto-compressed to 192×192</span>
      </div>
      <div class="or" style="margin:12px 0">or paste URL</div>
      <label for="picUrlInput" style="margin-top:0">Image URL (https://)</label>
      <input id="picUrlInput" type="url" placeholder="https://example.com/photo.jpg" />
      <div class="modal-acts" style="justify-content:space-between">
        <button type="button" class="btn danger sm" id="picResetBtn">Reset Default</button>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn ghost sm" data-close>Cancel</button>
          <button type="submit" class="btn sm" id="picSaveBtn">Save Photo</button>
        </div>
      </div>
    </form>
  </div>
</div>

<div class="modal-bg" id="mNewAlias">
  <div class="modal-box">
    <div class="modal-head"><h3>New Shield Mail Alias</h3><button type="button" class="modal-x" data-close>×</button></div>
    <p class="modal-desc">Emails &amp; OTPs sent to this private <code>@${esc(shieldDomain)}</code> address forward to your inbox.</p>
    <form id="fNewAlias">
      <label for="aliasLabel">Where will you use it?</label>
      <input id="aliasLabel" required maxlength="60" placeholder="e.g. Shopping App, Newsletter, Test Signup" />
      <div class="modal-acts">
        <button type="button" class="btn ghost sm" data-close>Cancel</button>
        <button type="submit" class="btn sm">Create Shield Alias</button>
      </div>
    </form>
  </div>
</div>

<div class="modal-bg" id="mNewPasskey">
  <div class="modal-box">
    <div class="modal-head"><h3>Add Passkey / Fingerprint</h3><button type="button" class="modal-x" data-close>×</button></div>
    <p class="modal-desc">Name this device, then verify with your fingerprint, Face ID, or device PIN.</p>
    <form id="fNewPasskey">
      <label for="pkLabel">Device Name</label>
      <input id="pkLabel" required maxlength="60" placeholder="e.g. My Android Phone, Laptop" value="My Device" />
      <div class="modal-acts">
        <button type="button" class="btn ghost sm" data-close>Cancel</button>
        <button type="submit" class="btn sm" id="pkCreateBtn">Continue with Fingerprint</button>
      </div>
    </form>
  </div>
</div>


  <div class="sec" id="consoleRedirectCard">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
      <div>
        <h3 style="margin:0 0 4px">Looking for Console &amp; Developer Tools?</h3>
        <p class="small" style="margin:0">Shield Mail OTP Viewer, Safe Reply, API Keys, Webhooks, ZikriyonDB, QabiFly &amp; Billing now live in <strong>ZEAIPC Console</strong>.</p>
      </div>
      <a href="https://console.zeaipc.in" class="btn sm" style="text-decoration:none">Open console.zeaipc.in →</a>
    </div>
  </div>

  <div class="sec" id="totpSec">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      <h3 style="margin:0">Two-Factor Authentication (2FA)</h3>
      <span id="totpBadge" class="small">Checking...</span>
    </div>
    <p class="small" style="margin-bottom:10px">Protect your ZEAIPC account with Google Authenticator / Authy TOTP codes and 8 backup recovery codes.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="btn sm" id="btn2faSetup">Enable 2FA</button>
      <button type="button" class="btn danger sm" id="btn2faDisable" style="display:none">Disable 2FA</button>
    </div>
  </div>

<div class="modal-bg" id="mShieldReply">
  <div class="modal-box">
    <div class="modal-head"><h3>Safe Reply from Shield Alias</h3><button type="button" class="modal-x" data-close>×</button></div>
    <form id="fShieldReply">
      <input type="hidden" id="srAlias">
      <label class="small">From Alias</label>
      <input id="srAliasDisp" readonly style="margin-bottom:8px;opacity:.8">
      <label class="small">To</label>
      <input id="srTo" type="email" required style="margin-bottom:8px">
      <label class="small">Subject</label>
      <input id="srSubj" required style="margin-bottom:8px">
      <label class="small">Message</label>
      <textarea id="srText" rows="4" required style="width:100%;margin-bottom:10px;border-radius:10px;padding:10px;border:1px solid rgba(148,163,184,.35);background:transparent;color:inherit"></textarea>
      <div class="modal-acts">
        <button type="button" class="btn ghost sm" data-close>Cancel</button>
        <button type="submit" class="btn sm">Send Safely</button>
      </div>
    </form>
  </div>
</div>

<div class="modal-bg" id="m2faSetup">
  <div class="modal-box">
    <div class="modal-head"><h3>Set Up Authenticator (2FA)</h3><button type="button" class="modal-x" data-close>×</button></div>
    <div style="text-align:center;margin-bottom:10px">
      <img id="totpQrImg" alt="2FA QR Code" style="width:180px;height:180px;border-radius:12px;background:#fff;padding:6px">
    </div>
    <p class="small" style="margin-bottom:6px">Scan with Google Authenticator / Authy, or copy this secret key:</p>
    <div style="display:flex;gap:6px;margin-bottom:12px">
      <input id="totpSecretField" readonly style="font-family:monospace;font-size:12px">
      <button type="button" class="btn ghost sm" id="copyTotpSecretBtn">Copy</button>
    </div>
    <form id="f2faEnable">
      <label class="small">Enter 6-digit code from your app</label>
      <input id="totpVerifyCode" inputmode="numeric" maxlength="6" placeholder="123456" required style="margin-bottom:10px">
      <div class="modal-acts">
        <button type="button" class="btn ghost sm" data-close>Cancel</button>
        <button type="submit" class="btn sm">Verify &amp; Enable</button>
      </div>
    </form>
  </div>
</div>

<div class="modal-bg" id="m2faRec">
  <div class="modal-box">
    <div class="modal-head"><h3>Save Your Recovery Codes</h3><button type="button" class="modal-x" data-close>×</button></div>
    <p class="small" style="margin-bottom:8px">Save these 8 one-time codes safely. They won't be shown again.</p>
    <pre id="totpRecBox" style="background:rgba(15,23,42,.35);padding:12px;border-radius:10px;font-size:13px;line-height:1.7;overflow-x:auto;margin-bottom:10px"></pre>
    <div class="modal-acts">
      <button type="button" class="btn ghost sm" id="copyRecCodesBtn">Copy All</button>
      <button type="button" class="btn sm" data-close>Done</button>
    </div>
  </div>
</div>

<div class="modal-bg" id="m2faDis">
  <div class="modal-box">
    <div class="modal-head"><h3>Disable 2FA</h3><button type="button" class="modal-x" data-close>×</button></div>
    <form id="f2faDisable">
      <label class="small">Enter 6-digit TOTP code or recovery code</label>
      <input id="totpDisCode" required placeholder="123456 or XXXXX-XXXXX" style="margin-bottom:10px">
      <div class="modal-acts">
        <button type="button" class="btn ghost sm" data-close>Cancel</button>
        <button type="submit" class="btn danger-solid sm">Disable 2FA</button>
      </div>
    </form>
  </div>
</div>

<div class="modal-bg" id="mNewKey">
  <div class="modal-box">
    <div class="modal-head"><h3>Create API Key</h3><button type="button" class="modal-x" data-close>×</button></div>
    <form id="fNewKey">
      <label class="small">Key Name</label>
      <input id="nkName" required placeholder="ZikriyonDB Production" style="margin-bottom:8px">
      <label class="small">Scopes (comma separated)</label>
      <input id="nkScopes" value="profile:read,console:read" style="margin-bottom:10px">
      <div class="modal-acts">
        <button type="button" class="btn ghost sm" data-close>Cancel</button>
        <button type="submit" class="btn sm">Generate Key</button>
      </div>
    </form>
  </div>
</div>

<div class="modal-bg" id="mShowKey">
  <div class="modal-box">
    <div class="modal-head"><h3>Copy Your New API Key</h3><button type="button" class="modal-x" data-close>×</button></div>
    <p class="small" style="margin-bottom:8px">Store this securely — for security, the full key is shown only once.</p>
    <input id="skValue" readonly style="font-family:monospace;font-size:12px;margin-bottom:10px">
    <div class="modal-acts">
      <button type="button" class="btn ghost sm" id="copySkBtn">Copy Key</button>
      <button type="button" class="btn sm" data-close>Done</button>
    </div>
  </div>
</div>

<div class="modal-bg" id="mNewWh">
  <div class="modal-box">
    <div class="modal-head"><h3>Add Webhook</h3><button type="button" class="modal-x" data-close>×</button></div>
    <form id="fNewWh">
      <label class="small">HTTPS Endpoint URL</label>
      <input id="nwUrl" type="url" required placeholder="https://myapp.com/webhooks/zeaipc" style="margin-bottom:8px">
      <label class="small">Events (comma separated)</label>
      <input id="nwEvents" value="shield.email_received" style="margin-bottom:10px">
      <div class="modal-acts">
        <button type="button" class="btn ghost sm" data-close>Cancel</button>
        <button type="submit" class="btn sm">Save Webhook</button>
      </div>
    </form>
  </div>
</div>

<div class="modal-bg" id="mConfirm">
  <div class="modal-box">
    <div class="modal-head"><h3 id="confTitle">Confirm Action</h3><button type="button" class="modal-x" data-close>×</button></div>
    <p class="modal-desc" id="confDesc"></p>
    <div class="modal-acts">
      <button type="button" class="btn ghost sm" data-close>Cancel</button>
      <button type="button" class="btn danger-solid sm" id="confOkBtn">Confirm</button>
    </div>
  </div>
</div>

<script>
(function(){
  async function post(url, body){
    var r = await fetch(url, { method:"POST", credentials:"include", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body||{}) });
    var d = await r.json().catch(function(){ return {}; });
    if (!r.ok) throw new Error(d.error || "Request failed");
    return d;
  }

  window.openModal = function(id){
    var el = document.getElementById(id);
    if (el) el.classList.add("open");
  };
  function closeAllModals(){
    document.querySelectorAll(".modal-bg.open").forEach(function(m){ m.classList.remove("open"); });
  }
  document.querySelectorAll("[data-close]").forEach(function(b){ b.addEventListener("click", closeAllModals); });
  document.querySelectorAll(".modal-bg").forEach(function(bg){
    bg.addEventListener("click", function(e){ if (e.target === bg) closeAllModals(); });
  });

  var _confFn = null;
  function askConfirm(title, desc, btnLabel, fn){
    document.getElementById("confTitle").textContent = title;
    document.getElementById("confDesc").textContent = desc;
    document.getElementById("confOkBtn").textContent = btnLabel || "Confirm";
    _confFn = fn;
    openModal("mConfirm");
  }
  document.getElementById("confOkBtn").addEventListener("click", async function(){
    if (!_confFn) return;
    var fn = _confFn; _confFn = null;
    closeAllModals();
    try { await fn(); } catch(e){ zToast(e.message, "err"); }
  });

  // Switch Console ID
  document.querySelectorAll("[data-switch]").forEach(function(b){
    b.addEventListener("click", async function(){
      try { await post("/api/console/switch", { console_id: b.getAttribute("data-switch") }); location.reload(); }
      catch(e){ zToast(e.message, "err"); }
    });
  });

  // New Console ID form
  document.getElementById("fNewConsole").addEventListener("submit", async function(e){
    e.preventDefault();
    try {
      await post("/api/console/create", { label: document.getElementById("newCidLabel").value.trim() });
      zToast("Console ID created!", "ok");
      setTimeout(function(){ location.reload(); }, 450);
    } catch(ex){ zToast(ex.message, "err"); }
  });

  // Rename Console ID form
  document.querySelectorAll("[data-rename]").forEach(function(b){
    b.addEventListener("click", function(){
      var cid = b.getAttribute("data-rename");
      document.getElementById("renCidVal").value = cid;
      document.getElementById("renCidCode").textContent = cid;
      document.getElementById("renCidLabel").value = b.getAttribute("data-rename-label") || "";
      openModal("mRenameConsole");
    });
  });
  document.getElementById("fRenameConsole").addEventListener("submit", async function(e){
    e.preventDefault();
    try {
      await post("/api/console/rename", { console_id: document.getElementById("renCidVal").value, label: document.getElementById("renCidLabel").value.trim() });
      zToast("Console ID renamed!", "ok");
      setTimeout(function(){ location.reload(); }, 450);
    } catch(ex){ zToast(ex.message, "err"); }
  });

  // Delete Console ID
  document.querySelectorAll("[data-del-console]").forEach(function(b){
    b.addEventListener("click", function(){
      var cid = b.getAttribute("data-del-console");
      askConfirm("Delete Console ID?", "Remove " + cid + " from your account?", "Delete", async function(){
        await post("/api/console/delete", { console_id: cid });
        location.reload();
      });
    });
  });

  // Real Profile Picture Modal (Upload + Live Preview + URL + Reset)
  var _pendingPic = null;
  function setPicPreview(src, label){
    var wrap = document.getElementById("picPreviewWrap");
    if (src) wrap.innerHTML = '<img class="avatar lg" src="' + src.replace(/"/g, "") + '" alt="" referrerpolicy="no-referrer" />';
    else wrap.innerHTML = '<div class="avatar lg">' + (label || "Z").charAt(0).toUpperCase() + "</div>";
  }
  document.querySelectorAll("[data-pic]").forEach(function(b){
    b.addEventListener("click", function(){
      var cid = b.getAttribute("data-pic");
      var cur = b.getAttribute("data-pic-src") || "";
      var lbl = b.getAttribute("data-pic-label") || "Z";
      _pendingPic = cur;
      document.getElementById("picCidVal").value = cid;
      document.getElementById("picCidCode").textContent = cid;
      document.getElementById("picUrlInput").value = cur.indexOf("https://") === 0 ? cur : "";
      setPicPreview(cur, lbl);
      openModal("mPic");
    });
  });
  document.getElementById("picDropBtn").addEventListener("click", function(){
    var inp = document.getElementById("picFileInput");
    inp.value = "";
    inp.click();
  });
  document.getElementById("picFileInput").addEventListener("change", function(ev){
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(e){
      var img = new Image();
      img.onload = function(){
        var size = 192;
        var canvas = document.createElement("canvas");
        canvas.width = size; canvas.height = size;
        var ctx = canvas.getContext("2d");
        var s = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - s)/2, (img.height - s)/2, s, s, 0, 0, size, size);
        _pendingPic = canvas.toDataURL("image/jpeg", 0.82);
        document.getElementById("picUrlInput").value = "";
        setPicPreview(_pendingPic, "Z");
        zToast("Photo ready! Click Save Photo.", "ok");
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
  document.getElementById("picUrlInput").addEventListener("input", function(e){
    var u = e.target.value.trim();
    if (u.indexOf("https://") === 0) {
      _pendingPic = u;
      setPicPreview(u, "Z");
    }
  });
  document.getElementById("picResetBtn").addEventListener("click", async function(){
    try {
      await post("/api/console/picture", { console_id: document.getElementById("picCidVal").value, picture: "" });
      zToast("Profile picture reset!", "ok");
      setTimeout(function(){ location.reload(); }, 450);
    } catch(ex){ zToast(ex.message, "err"); }
  });
  document.getElementById("fPic").addEventListener("submit", async function(e){
    e.preventDefault();
    var urlVal = document.getElementById("picUrlInput").value.trim();
    var finalPic = urlVal || _pendingPic || "";
    var btn = document.getElementById("picSaveBtn");
    btn.disabled = true;
    try {
      await post("/api/console/picture", { console_id: document.getElementById("picCidVal").value, picture: finalPic });
      zToast("Profile picture saved!", "ok");
      setTimeout(function(){ location.reload(); }, 450);
    } catch(ex){ zToast(ex.message, "err"); } finally { btn.disabled = false; }
  });

  // Shield Mail forms
  document.getElementById("fNewAlias").addEventListener("submit", async function(e){
    e.preventDefault();
    try {
      var res = await post("/api/shield/create", { label: document.getElementById("aliasLabel").value.trim() });
      zToast("Created: " + res.alias, "ok");
      setTimeout(function(){ location.reload(); }, 500);
    } catch(ex){ zToast(ex.message, "err"); }
  });
  document.querySelectorAll("[data-copy]").forEach(function(b){
    b.addEventListener("click", function(){
      var txt = b.getAttribute("data-copy");
      navigator.clipboard.writeText(txt).then(function(){ zToast("Copied: " + txt, "ok"); }).catch(function(){ zToast("Copy failed", "err"); });
    });
  });
  document.querySelectorAll("[data-toggle-alias]").forEach(function(b){
    b.addEventListener("click", async function(){
      try { await post("/api/shield/toggle", { alias: b.getAttribute("data-toggle-alias"), status: b.getAttribute("data-next-status") }); location.reload(); }
      catch(e){ zToast(e.message, "err"); }
    });
  });
  document.querySelectorAll("[data-del-alias]").forEach(function(b){
    b.addEventListener("click", function(){
      var al = b.getAttribute("data-del-alias");
      askConfirm("Delete Shield Alias?", "Future emails to " + al + " will bounce.", "Delete", async function(){
        await post("/api/shield/delete", { alias: al });
        location.reload();
      });
    });
  });

  // Passkey / Fingerprint Modal
  function b64uToBuf(s){s=s.split("-").join("+").split("_").join("/");while(s.length%4)s+="=";var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer;}
  function bufToB64u(buf){var a=new Uint8Array(buf),s="";for(var i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s).split("+").join("-").split("/").join("_").replace(/=+$/,"");}
  document.getElementById("fNewPasskey").addEventListener("submit", async function(e){
    e.preventDefault();
    if (!window.PublicKeyCredential) { zToast("Passkeys not supported on this browser.", "err"); return; }
    var label = document.getElementById("pkLabel").value.trim() || "My Device";
    var btn = document.getElementById("pkCreateBtn");
    btn.disabled = true;
    try {
      var opts = await post("/api/passkey/register/options", {});
      var cred = await navigator.credentials.create({
        publicKey: {
          challenge: b64uToBuf(opts.challenge),
          rp: opts.rp,
          user: { id: b64uToBuf(opts.user.id), name: opts.user.name, displayName: opts.user.displayName },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
          timeout: 60000
        }
      });
      if (!cred) { zToast("Passkey cancelled.", "err"); return; }
      var spki = cred.response.getPublicKey ? cred.response.getPublicKey() : null;
      if (!spki) throw new Error("Browser did not return WebAuthn public key (use Chrome / Edge / Safari 16+).");
      await post("/api/passkey/register/verify", {
        credential_id: bufToB64u(cred.rawId),
        public_key_spki: bufToB64u(spki),
        label: label
      });
      zToast("Passkey added!", "ok");
      setTimeout(function(){ location.reload(); }, 500);
    } catch(ex){ zToast(ex.message || "Could not add passkey.", "err"); } finally { btn.disabled = false; }
  });
  document.querySelectorAll("[data-del-pk]").forEach(function(b){
    b.addEventListener("click", function(){
      var id = b.getAttribute("data-del-pk");
      askConfirm("Remove Passkey?", "You will no longer be able to sign in with this passkey.", "Remove", async function(){
        await post("/api/passkey/delete", { credential_id: id });
        location.reload();
      });
    });
  });

  // Password form
  document.getElementById("pwForm").addEventListener("submit", async function(e){
    e.preventDefault();
    try {
      var curEl = document.getElementById("curPw");
      await post("/api/auth/password", { current_password: curEl ? curEl.value : "", new_password: document.getElementById("newPw").value });
      zToast("Password saved!", "ok");
      e.target.reset();
      setTimeout(function(){ location.reload(); }, 500);
    } catch(ex){ zToast(ex.message, "err"); }
  });

  // Sessions
  document.querySelectorAll("[data-revoke-sess]").forEach(function(b){
    b.addEventListener("click", async function(){
      try { await post("/api/sessions/revoke", { session_id: b.getAttribute("data-revoke-sess") }); location.reload(); }
      catch(e){ zToast(e.message, "err"); }
    });
  });
  var rob = document.getElementById("revokeOthersBtn");
  if (rob) {
    rob.addEventListener("click", function(){
      askConfirm("Log out other devices?", "All sessions except this device will be signed out.", "Log out others", async function(){
        await post("/api/sessions/revoke", { all_others: true });
        location.reload();
      });
    });
  }

  // === v4 UI: Shield Mail OTP Viewer + Safe Reply ===
  function escHtml(s){
    return String(s||"").replace(/[&<>"']/g, function(c){
      return ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c];
    });
  }
  async function loadShieldInbox(){
    var box = document.getElementById("shieldInboxList");
    if (!box) return;
    try {
      var r = await fetch("/api/shield/messages", { credentials:"include" });
      if (!r.ok) { box.textContent = "Run D1 migration 0005 to enable OTP viewer."; return; }
      var d = await r.json();
      var list = d.messages || [];
      if (!list.length) { box.textContent = "No Shield Mail messages received yet."; return; }
      box.innerHTML = list.map(function(m){
        var otpBtn = m.otp_code
          ? '<button type="button" class="btn sm" data-copy-otp="' + escHtml(m.otp_code) + '">Copy OTP ' + escHtml(m.otp_code) + '</button>'
          : "";
        return '<div class="row" style="align-items:flex-start;flex-direction:column;gap:6px;padding:10px 0;border-bottom:1px solid rgba(148,163,184,.18)">' +
          '<div style="width:100%;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
            '<strong>' + escHtml(m.subject) + '</strong>' +
            '<span class="small">' + escHtml(m.alias) + '</span>' +
          '</div>' +
          '<div class="small">From: ' + escHtml(m.from_addr) + '</div>' +
          '<div class="small" style="opacity:.85">' + escHtml(m.snippet) + '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            otpBtn +
            '<button type="button" class="btn ghost sm" data-reply-alias="' + escHtml(m.alias) + '" data-reply-to="' + escHtml(m.from_addr) + '" data-reply-subj="Re: ' + escHtml(m.subject) + '">Safe Reply</button>' +
            '<button type="button" class="btn danger sm" data-del-smsg="' + escHtml(m.id) + '">Delete</button>' +
          '</div>' +
        '</div>';
      }).join("");

      box.querySelectorAll("[data-copy-otp]").forEach(function(b){
        b.addEventListener("click", function(){
          navigator.clipboard.writeText(b.getAttribute("data-copy-otp") || "");
          zToast("OTP copied!", "ok");
        });
      });
      box.querySelectorAll("[data-reply-alias]").forEach(function(b){
        b.addEventListener("click", function(){
          var a = b.getAttribute("data-reply-alias") || "";
          document.getElementById("srAlias").value = a;
          document.getElementById("srAliasDisp").value = a;
          document.getElementById("srTo").value = b.getAttribute("data-reply-to") || "";
          document.getElementById("srSubj").value = b.getAttribute("data-reply-subj") || "";
          document.getElementById("srText").value = "";
          openModal("mShieldReply");
        });
      });
      box.querySelectorAll("[data-del-smsg]").forEach(function(b){
        b.addEventListener("click", async function(){
          await fetch("/api/shield/messages/" + encodeURIComponent(b.getAttribute("data-del-smsg")), { method:"DELETE", credentials:"include" });
          loadShieldInbox();
        });
      });
    } catch(e){ box.textContent = "Could not load messages."; }
  }
  var rsiBtn = document.getElementById("refreshShieldInboxBtn");
  if (rsiBtn) rsiBtn.addEventListener("click", loadShieldInbox);
  var fSR = document.getElementById("fShieldReply");
  if (fSR) fSR.addEventListener("submit", async function(e){
    e.preventDefault();
    try {
      await post("/api/shield/reply", {
        alias: document.getElementById("srAlias").value,
        to: document.getElementById("srTo").value,
        subject: document.getElementById("srSubj").value,
        text: document.getElementById("srText").value
      });
      closeAllModals();
      zToast("Reply sent from Shield alias!", "ok");
    } catch(ex){ zToast(ex.message, "err"); }
  });

  // === v4 UI: 2FA TOTP ===
  async function load2faStatus(){
    var badge = document.getElementById("totpBadge");
    var enBtn = document.getElementById("btn2faSetup");
    var disBtn = document.getElementById("btn2faDisable");
    if (!badge) return;
    try {
      var r = await fetch("/api/2fa/status", { credentials:"include" });
      if (!r.ok) { var e2 = await r.json().catch(function(){ return {}; }); badge.textContent = e2.error || "2FA storage missing (migration 0004)"; return; }
      var d = await r.json();
      if (d.enabled) {
        badge.textContent = "Enabled (" + (d.remainingRecoveryCodes || 0) + " backup codes)";
        enBtn.style.display = "none";
        disBtn.style.display = "inline-flex";
      } else {
        badge.textContent = "Off";
        enBtn.style.display = "inline-flex";
        disBtn.style.display = "none";
      }
    } catch(e){ badge.textContent = "Unavailable"; }
  }
  var b2s = document.getElementById("btn2faSetup");
  if (b2s) b2s.addEventListener("click", async function(){
    try {
      var d = await post("/api/2fa/setup", {});
      document.getElementById("totpQrImg").src = d.qrUrl;
      document.getElementById("totpSecretField").value = d.secret;
      document.getElementById("totpVerifyCode").value = "";
      openModal("m2faSetup");
    } catch(ex){ zToast(ex.message, "err"); }
  });
  var cts = document.getElementById("copyTotpSecretBtn");
  if (cts) cts.addEventListener("click", function(){
    navigator.clipboard.writeText(document.getElementById("totpSecretField").value || "");
    zToast("Secret copied!", "ok");
  });
  var f2e = document.getElementById("f2faEnable");
  if (f2e) f2e.addEventListener("submit", async function(e){
    e.preventDefault();
    try {
      var d = await post("/api/2fa/enable", { code: document.getElementById("totpVerifyCode").value });
      closeAllModals();
      document.getElementById("totpRecBox").textContent = (d.recoveryCodes || []).join("\\n");
      openModal("m2faRec");
      load2faStatus();
      zToast("2FA enabled!", "ok");
    } catch(ex){ zToast(ex.message, "err"); }
  });
  var crc = document.getElementById("copyRecCodesBtn");
  if (crc) crc.addEventListener("click", function(){
    navigator.clipboard.writeText(document.getElementById("totpRecBox").textContent || "");
    zToast("Recovery codes copied!", "ok");
  });
  var b2d = document.getElementById("btn2faDisable");
  if (b2d) b2d.addEventListener("click", function(){
    document.getElementById("totpDisCode").value = "";
    openModal("m2faDis");
  });
  var f2d = document.getElementById("f2faDisable");
  if (f2d) f2d.addEventListener("submit", async function(e){
    e.preventDefault();
    try {
      await post("/api/2fa/disable", { code: document.getElementById("totpDisCode").value });
      closeAllModals();
      load2faStatus();
      zToast("2FA disabled.", "ok");
    } catch(ex){ zToast(ex.message, "err"); }
  });

  // === v4 UI: Developer API Keys & Webhooks ===
  async function loadDevKeys(){
    var box = document.getElementById("devKeysList");
    if (!box) return;
    try {
      var r = await fetch("/api/dev/keys", { credentials:"include" });
      if (!r.ok) { box.textContent = "Run D1 migration 0005 to enable API keys."; return; }
      var d = await r.json();
      var list = d.keys || [];
      if (!list.length) { box.textContent = "No API keys created yet."; return; }
      box.innerHTML = list.map(function(k){
        return '<div class="row" style="justify-content:space-between;gap:8px;padding:6px 0">' +
          '<div><strong>' + escHtml(k.name) + '</strong> <code style="font-size:11px">' + escHtml(k.key_prefix) + '</code><div class="small">' + escHtml(k.scopes) + ' · ' + (k.requests_count||0) + ' reqs</div></div>' +
          '<button type="button" class="btn danger sm" data-del-key="' + escHtml(k.id) + '">Revoke</button>' +
        '</div>';
      }).join("");
      box.querySelectorAll("[data-del-key]").forEach(function(b){
        b.addEventListener("click", function(){
          var id = b.getAttribute("data-del-key");
          askConfirm("Revoke API Key?", "Apps using this key will immediately stop working.", "Revoke", async function(){
            await fetch("/api/dev/keys/" + encodeURIComponent(id), { method:"DELETE", credentials:"include" });
            loadDevKeys();
            zToast("API key revoked.", "ok");
          });
        });
      });
    } catch(e){ box.textContent = "Could not load API keys."; }
  }
  async function loadWebhooks(){
    var box = document.getElementById("devWhList");
    if (!box) return;
    try {
      var r = await fetch("/api/dev/webhooks", { credentials:"include" });
      if (!r.ok) return;
      var d = await r.json();
      var list = d.webhooks || [];
      if (!list.length) { box.textContent = "No webhooks configured."; return; }
      box.innerHTML = list.map(function(w){
        return '<div class="row" style="justify-content:space-between;gap:8px;padding:6px 0">' +
          '<div><strong style="word-break:break-all">' + escHtml(w.url) + '</strong><div class="small">' + escHtml(w.events) + '</div></div>' +
          '<button type="button" class="btn danger sm" data-del-wh="' + escHtml(w.id) + '">Delete</button>' +
        '</div>';
      }).join("");
      box.querySelectorAll("[data-del-wh]").forEach(function(b){
        b.addEventListener("click", async function(){
          await fetch("/api/dev/webhooks/" + encodeURIComponent(b.getAttribute("data-del-wh")), { method:"DELETE", credentials:"include" });
          loadWebhooks();
        });
      });
    } catch(e){}
  }
  var bnk = document.getElementById("btnOpenNewKey");
  if (bnk) bnk.addEventListener("click", function(){ openModal("mNewKey"); });
  var fnk = document.getElementById("fNewKey");
  if (fnk) fnk.addEventListener("submit", async function(e){
    e.preventDefault();
    try {
      var d = await post("/api/dev/keys", {
        name: document.getElementById("nkName").value,
        scopes: document.getElementById("nkScopes").value
      });
      closeAllModals();
      document.getElementById("skValue").value = d.api_key || "";
      openModal("mShowKey");
      loadDevKeys();
      e.target.reset();
    } catch(ex){ zToast(ex.message, "err"); }
  });
  var csk = document.getElementById("copySkBtn");
  if (csk) csk.addEventListener("click", function(){
    navigator.clipboard.writeText(document.getElementById("skValue").value || "");
    zToast("API key copied!", "ok");
  });
  var bnw = document.getElementById("btnOpenNewWh");
  if (bnw) bnw.addEventListener("click", function(){ openModal("mNewWh"); });
  var fnw = document.getElementById("fNewWh");
  if (fnw) fnw.addEventListener("submit", async function(e){
    e.preventDefault();
    try {
      await post("/api/dev/webhooks", {
        url: document.getElementById("nwUrl").value,
        events: document.getElementById("nwEvents").value
      });
      closeAllModals();
      loadWebhooks();
      zToast("Webhook added!", "ok");
      e.target.reset();
    } catch(ex){ zToast(ex.message, "err"); }
  });

  loadShieldInbox();
  load2faStatus();
  loadDevKeys();
  loadWebhooks();
})();
</script>`
  );
}

export function renderConsentPage(opts: {
  appName: string; clientId: string; redirectUri: string; scope: string; state: string;
  codeChallenge: string; codeChallengeMethod: string; user: UserRow; consoles: ConsoleAccountRow[]; requireConsoleId: boolean;
  appLogo?: string; privacyUrl?: string; termsUrl?: string; supportEmail?: string; isFirstParty?: boolean;
}): string {
  const mkAv = (src?: string, lbl?: string) => {
    const ok = src && (/^https:\/\//.test(src) || /^data:image\/(png|jpeg|jpg|webp);base64,/.test(src));
    return ok ? `<img class="avatar" src="${esc(src)}" alt="" referrerpolicy="no-referrer" />` : `<div class="avatar">${esc((lbl || opts.user.name || opts.user.email).charAt(0).toUpperCase())}</div>`;
  };
  const choices = [
    ...(!opts.requireConsoleId
      ? `<label class="acc-row active" style="cursor:pointer;margin:0 0 10px">
          <input type="radio" name="console_id" value="" checked style="width:auto" />
          ${mkAv(opts.user.picture, opts.user.name || opts.user.email)}
          <div class="acc-info"><b>${esc(opts.user.name)}</b><span>${esc(opts.user.email)}</span><span class="cid">Standard Account</span></div>
        </label>`
      : ""),
    ...opts.consoles.map(
      (c, i) => `<label class="acc-row" style="cursor:pointer;margin:0 0 10px">
        <input type="radio" name="console_id" value="${esc(c.console_id)}" ${opts.requireConsoleId && i === 0 ? "checked" : ""} style="width:auto" />
        ${mkAv(c.picture || opts.user.picture, c.label)}
        <div class="acc-info"><b>${esc(c.label)}</b><span>${esc(opts.user.email)}</span><span class="cid">${esc(c.console_id)}</span></div>
      </label>`
    ),
  ].join("");

  return layout(
    `Continue to ${opts.appName} | ZEAIPC Accounts`,
    `<div class="card">
  ${!opts.isFirstParty && opts.appLogo
    ? `<div class="brand center" style="flex-direction:column;gap:8px;margin-bottom:6px">
        <img src="${esc(opts.appLogo)}" alt="${esc(opts.appName)}" style="width:52px;height:52px;border-radius:14px;object-fit:cover;border:1px solid rgba(148,163,184,.25)" referrerpolicy="no-referrer" />
      </div>`
    : `<div class="brand center">
        <img src="/images/zeaipc.png" alt="ZEAIPC" />
        <span><b>ZEAIPC Accounts</b><small>SINGLE SIGN-ON HUB</small></span>
      </div>`}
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
    <div style="margin:14px 0;padding:12px;border-radius:12px;background:var(--soft);border:1px solid var(--line);font-size:13px">
      <b style="display:block;margin-bottom:6px">Email Privacy</b>
      <label style="display:flex;align-items:center;gap:8px;margin:4px 0;font-weight:500;cursor:pointer">
        <input type="radio" name="hide_email" value="0" checked style="width:auto" /> Share my real email (${esc(opts.user.email)})
      </label>
      <label style="display:flex;align-items:center;gap:8px;margin:4px 0;font-weight:500;cursor:pointer">
        <input type="radio" name="hide_email" value="1" style="width:auto" /> Hide my email (use private ZEAIPC Shield alias)
      </label>
    </div>
    <button type="submit" class="btn">Continue</button>
    <a class="btn ghost" href="${esc(opts.redirectUri)}?error=access_denied${opts.state ? "&state=" + encodeURIComponent(opts.state) : ""}">Cancel</a>
  </form>
  ${(opts.privacyUrl || opts.termsUrl)
    ? `<div style="text-align:center;margin-top:12px;font-size:11.5px;opacity:.75">${opts.privacyUrl ? `<a href="${esc(opts.privacyUrl)}" target="_blank" rel="noopener" style="color:inherit;margin:0 6px">Privacy Policy</a>` : ""}${opts.termsUrl ? `<a href="${esc(opts.termsUrl)}" target="_blank" rel="noopener" style="color:inherit;margin:0 6px">Terms</a>` : ""}</div>`
    : ""}
  <div style="margin-top:16px;padding-top:14px;border-top:1px solid rgba(148,163,184,.2);display:flex;align-items:center;justify-content:center;gap:8px;font-size:11.5px;opacity:.85">
    <span>Powered by</span>
    <img src="/images/zeaipc-banner.png" alt="ZEAIPC" style="height:16px;width:auto;display:inline-block" />
  </div>
</div>`
  );
}

export function renderOAuthAppsPage(clients: Array<{ client_id: string; app_name: string; redirect_uris: string }>): string {
  const rows = clients.map((c) => `<div class="acc-row" style="align-items:flex-start">
      <div class="acc-info">
        <b>${esc(c.app_name)}</b>
        <span class="cid">client_id: ${esc(c.client_id)}</span>
        <span style="margin-top:4px">${esc(c.redirect_uris)}</span>
      </div>
      <button type="button" class="btn danger sm" data-revoke-app="${esc(c.client_id)}">Revoke</button>
    </div>`).join("");

  return layout(
    "OAuth Clients | ZEAIPC Accounts",
    `<div class="card" data-wide="1">
  <div class="row-between">
    ${BRAND_HEADER}
    <a class="btn ghost sm" href="/">← Back to Account</a>
  </div>
  <h1 style="text-align:left;font-size:20px;margin-top:14px">"Continue with ZEAIPC" OAuth Clients</h1>
  <p class="sub" style="text-align:left">Register an app to get a <code>client_id</code> and enable ZEAIPC Single Sign-On.</p>
  <form id="newApp">
    <label for="appName">App Name</label>
    <input id="appName" required placeholder="My Awesome App" />
    <label for="redirects">Allowed Redirect URIs (comma separated)</label>
    <input id="redirects" required placeholder="https://myapp.com/api/auth/zeaipc/callback" />
    <button type="submit" class="btn sm" style="margin-top:12px">Register OAuth Client</button>
  </form>
  <div class="alert ok" id="createdBox" style="margin-top:12px"></div>
  <div class="section">${rows || '<p style="color:var(--muted);font-size:13px">No custom OAuth apps registered yet.</p>'}</div>
</div>
<div class="modal-bg" id="mRevokeApp">
  <div class="modal-box">
    <div class="modal-head"><h3>Revoke OAuth Client</h3><button type="button" class="modal-x" id="revCancelX">×</button></div>
    <p class="modal-desc" id="revDesc"></p>
    <div class="modal-acts">
      <button type="button" class="btn ghost sm" id="revCancel">Cancel</button>
      <button type="button" class="btn danger-solid sm" id="revOk">Revoke</button>
    </div>
  </div>
</div>
<script>
(function(){
  document.getElementById("newApp").addEventListener("submit", async function(e){
    e.preventDefault();
    var uris=document.getElementById("redirects").value.split(",").map(function(s){return s.trim();}).filter(Boolean);
    var res=await fetch("/api/oauth/clients",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({app_name:document.getElementById("appName").value.trim(),redirect_uris:uris})});
    var data=await res.json();
    if(!res.ok){zToast(data.error||"Failed","err");return;}
    var box=document.getElementById("createdBox");
    box.innerHTML="Created! <b>client_id:</b> <code>"+data.client_id+"</code> · <b>client_secret:</b> <code>"+data.client_secret+"</code> (save it now!)";
    box.classList.add("show");
    zToast("OAuth client registered!","ok");
  });
  var targetId="";
  var m=document.getElementById("mRevokeApp");
  document.querySelectorAll("[data-revoke-app]").forEach(function(b){
    b.addEventListener("click",function(){
      targetId=b.getAttribute("data-revoke-app");
      document.getElementById("revDesc").textContent="Revoke OAuth client "+targetId+"? Apps using it will stop signing in.";
      m.classList.add("open");
    });
  });
  function closeM(){m.classList.remove("open");}
  document.getElementById("revCancel").onclick=closeM;
  document.getElementById("revCancelX").onclick=closeM;
  document.getElementById("revOk").addEventListener("click", async function(){
    var r=await fetch("/api/oauth/clients/delete",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({client_id:targetId})});
    if(r.ok) location.reload(); else zToast("Could not revoke client","err");
  });
})();
</script>`
  );
}
