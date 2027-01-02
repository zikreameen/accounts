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
  body{margin:0;min-height:100vh;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:radial-gradient(circle at 20% 0%,rgba(59,130,246,.16) 0%,var(--bg) 52%,var(--bg) 100%);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px}
  .shell{width:100%;max-width:460px}
  .shell.wide{max-width:740px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:30px;box-shadow:var(--shadow)}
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
  .btn{width:100%;margin-top:16px;padding:12px 16px;border-radius:12px;border:0;background:var(--pri);color:#fff;font:600 14px inherit;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:10px;text-decoration:none;transition:background .15s,transform .12s}
  .btn:hover{background:var(--pri2);transform:translateY(-1px)}
  .btn.ghost{background:var(--soft);color:var(--ink);border:1px solid var(--inp)}
  .btn.ghost:hover{background:var(--soft2)}
  .btn.danger{background:rgba(201,42,42,.1);color:var(--err);border:1px solid rgba(255,107,107,.35)}
  .btn.danger:hover{background:rgba(201,42,42,.2)}
  .btn.sm{width:auto;margin:0;padding:7px 12px;font-size:12px;border-radius:9px}
  .or{display:flex;align-items:center;gap:12px;margin:18px 0;color:var(--muted);font-size:12px}
  .or::before,.or::after{content:"";flex:1;height:1px;background:var(--line)}
  .alert{display:none;padding:10px 12px;border-radius:10px;font-size:13px;margin-bottom:14px}
  .alert.show{display:block}
  .alert.err{background:rgba(201,42,42,.12);color:var(--err);border:1px solid rgba(255,107,107,.35)}
  .alert.ok{background:rgba(15,159,110,.12);color:var(--ok);border:1px solid rgba(52,211,153,.35)}
  .acc-row{display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;margin-bottom:10px;background:var(--soft);flex-wrap:wrap}
  .acc-row.active{border-color:var(--pri);background:var(--soft2)}
  .avatar{width:42px;height:42px;border-radius:50%;object-fit:cover;background:var(--pri);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0}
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
  <a class="btn ghost" href="/auth/google?return_to=${encodeURIComponent(returnTo)}">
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
      var res=await fetch(mode==="up"?"/api/auth/signup":"/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:document.getElementById("name").value.trim(),email:document.getElementById("email").value.trim(),password:document.getElementById("password").value})});
      var data=await res.json(); if(!res.ok) throw new Error(data.error||"Authentication failed");
      location.assign(returnTo||"/");
    }catch(ex){err.textContent=ex.message;err.classList.add("show");}finally{btn.disabled=false;}
  });

  function b64uToBuf(s){s=s.split("-").join("+").split("_").join("/");while(s.length%4)s+="=";var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer;}
  function bufToB64u(buf){var a=new Uint8Array(buf),s="";for(var i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s).split("+").join("-").split("/").join("_").replace(/=+$/,"");}
  var pkBtn=document.getElementById("passkeyBtn");
  if(pkBtn){
    pkBtn.addEventListener("click", async function(){
      err.classList.remove("show");
      if(!window.PublicKeyCredential){err.textContent="Passkeys are not supported on this browser.";err.classList.add("show");return;}
      pkBtn.disabled=true;
      try{
        var oRes=await fetch("/api/passkey/auth/options",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
        var opts=await oRes.json(); if(!oRes.ok) throw new Error(opts.error||"Passkey init failed");
        var cred=await navigator.credentials.get({publicKey:{challenge:b64uToBuf(opts.challenge),rpId:opts.rpId,userVerification:"preferred",timeout:60000}});
        if(!cred) throw new Error("Passkey cancelled.");
        var vRes=await fetch("/api/passkey/auth/verify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:bufToB64u(cred.rawId),authenticatorData:bufToB64u(cred.response.authenticatorData),clientDataJSON:bufToB64u(cred.response.clientDataJSON),signature:bufToB64u(cred.response.signature)})});
        var vData=await vRes.json(); if(!vRes.ok) throw new Error(vData.error||"Passkey verification failed");
        location.assign(returnTo||"/");
      }catch(ex){err.textContent=ex.message||"Passkey login failed.";err.classList.add("show");}finally{pkBtn.disabled=false;}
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
  const renderAvatar = (src?: string, fallbackLabel?: string) => {
    const valid = src && (/^https:\/\//.test(src) || /^data:image\/(png|jpeg|jpg|webp);base64,/.test(src));
    if (valid) return `<img class="avatar" src="${esc(src)}" alt="" referrerpolicy="no-referrer" />`;
    return `<div class="avatar">${esc((fallbackLabel || user.name || user.email).charAt(0).toUpperCase())}</div>`;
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
            ${isAct ? `<span style="font-size:12px;font-weight:700;color:var(--pri)">Active</span>` : `<button class="btn ghost sm" onclick="switchConsole('${esc(c.console_id)}')">Switch</button>`}
            <button class="btn ghost sm" onclick="openPicPicker('${esc(c.console_id)}')">Photo</button>
            <button class="btn ghost sm" onclick="renameConsole('${esc(c.console_id)}','${esc(c.label)}')">Rename</button>
            <button class="btn danger sm" onclick="deleteConsole('${esc(c.console_id)}')">Delete</button>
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
      ${isCur ? "" : `<button class="btn danger sm" onclick="revokeSession('${esc(s.id)}')">Revoke</button>`}
    </div>`;
  }).join("");

  return layout(
    "ZEAIPC Account Center",
    `<div class="card" data-wide="1">
  <div class="row-between">
    ${BRAND_HEADER}
    <a class="btn danger sm" href="/oauth/logout?post_logout_redirect_uri=https%3A%2F%2Fzeaipc.in%2F">Sign out everywhere</a>
  </div>

  <div class="acc-row active" style="margin-top:14px">
    ${avatar}
    <div class="acc-info">
      <b>${esc(user.name)}</b>
      <span>${esc(user.email)}</span>
      ${activeConsoleId ? `<span class="cid">Active Console ID: ${esc(activeConsoleId)}</span>` : `<span class="cid">Standard Account</span>`}
    </div>
    <a class="btn ghost sm" href="/developers/oauth">OAuth Apps</a>
  </div>

  <div class="section">
    <div class="row-between" style="margin-bottom:10px">
      <b style="font-size:15px">Your Console Accounts (Multi-Account)</b>
      <button class="btn sm" onclick="createConsole()">+ New Console ID</button>
    </div>
    ${consoleRows}
  </div>


<input type="file" id="cidPicFile" accept="image/png,image/jpeg,image/webp" style="display:none" />
<script>
var _targetCid = "";
function openPicPicker(cid){
  _targetCid = cid;
  var mode = prompt("Profile picture for "+cid+"\\n1 = Upload photo from phone/PC\\n2 = Paste https:// image URL\\n3 = Reset to default", "1");
  if (!mode) return;
  mode = mode.trim();
  if (mode === "1") {
    var inp = document.getElementById("cidPicFile");
    inp.value = "";
    inp.click();
  } else if (mode === "2") {
    var url = prompt("Paste https:// image URL:");
    if (!url) return;
    post("/api/console/picture",{console_id:cid,picture:url.trim()}).then(function(){location.reload();}).catch(function(e){alert(e.message);});
  } else if (mode === "3") {
    post("/api/console/picture",{console_id:cid,picture:""}).then(function(){location.reload();}).catch(function(e){alert(e.message);});
  }
}
document.getElementById("cidPicFile").addEventListener("change", function(ev){
  var file = ev.target.files && ev.target.files[0];
  if (!file || !_targetCid) return;
  var reader = new FileReader();
  reader.onload = function(e){
    var img = new Image();
    img.onload = function(){
      var size = 192;
      var canvas = document.createElement("canvas");
      canvas.width = size; canvas.height = size;
      var ctx = canvas.getContext("2d");
      var s = Math.min(img.width, img.height);
      var sx = (img.width - s) / 2, sy = (img.height - s) / 2;
      ctx.drawImage(img, sx, sy, s, s, 0, 0, size, size);
      var dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      post("/api/console/picture",{console_id:_targetCid,picture:dataUrl}).then(function(){location.reload();}).catch(function(ex){alert(ex.message);});
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
});
</script>


  <div class="section">
    <div class="row-between" style="margin-bottom:10px">
      <div>
        <b style="font-size:15px">ZEAIPC Shield Mail (Hide My Email)</b>
        <div style="font-size:12px;color:var(--muted)">Give websites a private <code>@${esc(shieldDomain)}</code> alias instead of your real email.</div>
      </div>
      <button class="btn sm" onclick="createAlias()">+ New Shield Alias</button>
    </div>
    ${aliases.length ? aliases.map((a) => `<div class="acc-row ${a.status === "active" ? "" : ""}">
      <div class="acc-info">
        <b>${esc(a.label)}</b>
        <span class="cid">${esc(a.alias)}</span>
        <span style="font-size:11px;margin-top:2px">${a.status === "active" ? "Active" : "Paused (blocking spam)"} · Forwarded: ${a.forwarded_count}</span>
      </div>
      <div class="acts">
        <button class="btn ghost sm" onclick="navigator.clipboard.writeText('${esc(a.alias)}').then(function(){alert('Copied: ${esc(a.alias)}');})">Copy</button>
        <button class="btn ghost sm" onclick="toggleAlias('${esc(a.alias)}','${a.status === "active" ? "paused" : "active"}')">${a.status === "active" ? "Pause" : "Resume"}</button>
        <button class="btn danger sm" onclick="deleteAlias('${esc(a.alias)}')">Delete</button>
      </div>
    </div>`).join("") : `<p style="font-size:13px;color:var(--muted);margin:6px 0">No Shield aliases yet. Create one for safe OTP &amp; signup privacy!</p>`}
  </div>

  <div class="section">
    <div class="row-between" style="margin-bottom:10px">
      <div>
        <b style="font-size:15px">Passkeys &amp; Fingerprint Login</b>
        <div style="font-size:12px;color:var(--muted)">Sign in instantly with your phone fingerprint, Face ID, or laptop PIN.</div>
      </div>
      <button class="btn sm" onclick="addPasskey()">+ Add Passkey</button>
    </div>
    ${passkeys.length ? passkeys.map((p) => `<div class="acc-row">
      <div class="acc-info">
        <b>${esc(p.label)}</b>
        <span style="font-size:11px">Added: ${new Date(p.created_at * 1000).toLocaleDateString()}</span>
      </div>
      <button class="btn danger sm" onclick="deletePasskey('${esc(p.credential_id)}')">Remove</button>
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
    <div class="alert ok" id="pwOk" style="margin-top:10px"></div>
    <div class="alert err" id="pwErr" style="margin-top:10px"></div>
  </div>

  <div class="section">
    <div class="row-between" style="margin-bottom:10px">
      <b style="font-size:15px">Active Devices &amp; Sessions (${sessions.length})</b>
      ${sessions.length > 1 ? `<button class="btn danger sm" onclick="revokeOthers()">Log out other devices</button>` : ""}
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
<script>
async function post(url, body){
  var r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body||{})});
  var d=await r.json(); if(!r.ok) throw new Error(d.error||"Failed"); return d;
}
async function createConsole(){
  var label=prompt("Label for new Console Account:", "Workspace " + (${consoles.length}+1)); if(!label) return;
  try{await post("/api/console/create",{label:label});location.reload();}catch(e){alert(e.message);}
}
async function switchConsole(cid){
  try{await post("/api/console/switch",{console_id:cid});location.reload();}catch(e){alert(e.message);}
}
async function renameConsole(cid, cur){
  var label=prompt("New label for "+cid+":", cur); if(!label) return;
  try{await post("/api/console/rename",{console_id:cid,label:label});location.reload();}catch(e){alert(e.message);}
}
async function deleteConsole(cid){
  if(!confirm("Delete Console ID "+cid+"?")) return;
  try{await post("/api/console/delete",{console_id:cid});location.reload();}catch(e){alert(e.message);}
}
async function revokeSession(id){
  try{await post("/api/sessions/revoke",{session_id:id});location.reload();}catch(e){alert(e.message);}
}

async function createAlias(){
  var label = prompt("Label for this Shield email (e.g. Shopping, News, App):", "Private Signup");
  if (!label) return;
  try { await post("/api/shield/create", { label: label }); location.reload(); } catch(e){ alert(e.message); }
}
async function toggleAlias(alias, status){
  try { await post("/api/shield/toggle", { alias: alias, status: status }); location.reload(); } catch(e){ alert(e.message); }
}
async function deleteAlias(alias){
  if (!confirm("Delete alias " + alias + "? Future emails to it will bounce.")) return;
  try { await post("/api/shield/delete", { alias: alias }); location.reload(); } catch(e){ alert(e.message); }
}
function b64uToBuf(s){s=s.split("-").join("+").split("_").join("/");while(s.length%4)s+="=";var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer;}
function bufToB64u(buf){var a=new Uint8Array(buf),s="";for(var i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s).split("+").join("-").split("/").join("_").replace(/=+$/,"");}
async function addPasskey(){
  if (!window.PublicKeyCredential) { alert("Passkeys are not supported in this browser."); return; }
  var label = prompt("Name this device (e.g. My Android Phone, Laptop):", "My Device");
  if (!label) return;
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
    if (!cred) return;
    var spki = cred.response.getPublicKey ? cred.response.getPublicKey() : null;
    if (!spki) throw new Error("Browser did not return WebAuthn public key (use Chrome / Edge / Safari 16+).");
    await post("/api/passkey/register/verify", {
      credential_id: bufToB64u(cred.rawId),
      public_key_spki: bufToB64u(spki),
      label: label
    });
    alert("Passkey added! You can now sign in with fingerprint/Face ID.");
    location.reload();
  } catch(ex) { alert(ex.message || "Could not add passkey."); }
}
async function deletePasskey(id){
  if (!confirm("Remove this passkey?")) return;
  try { await post("/api/passkey/delete", { credential_id: id }); location.reload(); } catch(e){ alert(e.message); }
}

async function revokeOthers(){
  if(!confirm("Sign out all other devices?")) return;
  try{await post("/api/sessions/revoke",{all_others:true});location.reload();}catch(e){alert(e.message);}
}
document.getElementById("pwForm").addEventListener("submit", async function(e){
  e.preventDefault();
  var ok=document.getElementById("pwOk"), er=document.getElementById("pwErr");
  ok.classList.remove("show"); er.classList.remove("show");
  try{
    var curEl=document.getElementById("curPw");
    await post("/api/auth/password",{current_password:curEl?curEl.value:"",new_password:document.getElementById("newPw").value});
    ok.textContent="Password saved successfully!"; ok.classList.add("show"); e.target.reset();
  }catch(ex){er.textContent=ex.message; er.classList.add("show");}
});
</script>`
  );
}

export function renderConsentPage(opts: {
  appName: string; clientId: string; redirectUri: string; scope: string; state: string;
  codeChallenge: string; codeChallengeMethod: string; user: UserRow; consoles: ConsoleAccountRow[]; requireConsoleId: boolean;
}): string {
  const mkAv = (src?: string, lbl?: string) => {
    const ok = src && (/^https:\/\//.test(src) || /^data:image\/(png|jpeg|jpg|webp);base64,/.test(src));
    return ok ? `<img class="avatar" src="${esc(src)}" alt="" referrerpolicy="no-referrer" />` : `<div class="avatar">${esc((lbl || opts.user.name || opts.user.email).charAt(0).toUpperCase())}</div>`;
  };
  const avatar = mkAv(opts.user.picture, opts.user.name || opts.user.email);

  const choices = [
    ...(!opts.requireConsoleId
      ? `<label class="acc-row active" style="cursor:pointer;margin:0 0 10px">
          <input type="radio" name="console_id" value="" checked style="width:auto" />
          ${avatar}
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
  <div class="brand center">
    <img src="/images/zeaipc.png" alt="ZEAIPC" />
    <span><b>ZEAIPC Accounts</b><small>SINGLE SIGN-ON HUB</small></span>
  </div>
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
      <button class="btn danger sm" onclick="delApp('${esc(c.client_id)}')">Revoke</button>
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
<script>
document.getElementById("newApp").addEventListener("submit", async function(e){
  e.preventDefault();
  var uris=document.getElementById("redirects").value.split(",").map(function(s){return s.trim();}).filter(Boolean);
  var res=await fetch("/api/oauth/clients",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({app_name:document.getElementById("appName").value.trim(),redirect_uris:uris})});
  var data=await res.json(); if(!res.ok){alert(data.error||"Failed");return;}
  var box=document.getElementById("createdBox");
  box.innerHTML="Created! <b>client_id:</b> <code>"+data.client_id+"</code> · <b>client_secret:</b> <code>"+data.client_secret+"</code> (save it now!)";
  box.classList.add("show");
});
async function delApp(id){
  if(!confirm("Revoke OAuth client "+id+"?")) return;
  var r=await fetch("/api/oauth/clients/delete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({client_id:id})});
  if(r.ok) location.reload(); else alert("Could not revoke client");
}
</script>`
  );
}
