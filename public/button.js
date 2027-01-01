/* =========================================================================
 * ZEAIPC Drop-In "Continue with ZEAIPC" Button Widget v1.0
 * URL: https://accounts.zeaipc.in/button.js
 *
 * Usage (like Google Sign-In):
 *   <script src="https://accounts.zeaipc.in/button.js" async></script>
 *   <div class="zeaipc-signin"
 *        data-client-id="YOUR_CLIENT_ID"
 *        data-redirect-uri="https://myapp.com/callback"
 *        data-scope="openid email profile console_id"
 *        data-theme="auto"
 *        data-text="continue_with"
 *        data-shape="rounded"></div>
 * ========================================================================= */
(function (global) {
  "use strict";

  var ISSUER = "https://accounts.zeaipc.in";
  var LOGO_URL = ISSUER + "/images/zeaipc.png";
  var SDK_URL = ISSUER + "/sso-client.js";

  var LABELS = {
    continue_with: "Continue with ZEAIPC",
    signin_with: "Sign in with ZEAIPC",
    signup_with: "Sign up with ZEAIPC"
  };

  function ensureCss() {
    if (document.getElementById("zeaipc-btn-css")) return;
    var st = document.createElement("style");
    st.id = "zeaipc-btn-css";
    st.textContent = [
      ".z-btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;padding:10px 18px;font:600 14px/1.2 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer;transition:transform .12s,box-shadow .15s,background .15s,border-color .15s;text-decoration:none;box-sizing:border-box;user-select:none}",
      ".z-btn:active{transform:scale(.98)}",
      ".z-btn img{width:20px;height:20px;border-radius:5px;object-fit:contain;background:#fff;flex-shrink:0}",
      ".z-btn.shape-rounded{border-radius:10px}",
      ".z-btn.shape-pill{border-radius:999px}",
      ".z-btn.shape-rect{border-radius:4px}",
      ".z-btn.theme-light{background:#ffffff;color:#0b1437;border:1px solid #cfd8ee;box-shadow:0 2px 8px rgba(11,47,209,.08)}",
      ".z-btn.theme-light:hover{background:#f5f8ff;border-color:#93a8df;box-shadow:0 4px 12px rgba(11,47,209,.12)}",
      ".z-btn.theme-dark{background:#0f1730;color:#f1f5ff;border:1px solid rgba(148,163,255,.28);box-shadow:0 4px 14px rgba(0,0,0,.35)}",
      ".z-btn.theme-dark:hover{background:#182447;border-color:rgba(148,163,255,.5)}",
      ".z-btn.theme-auto{background:#ffffff;color:#0b1437;border:1px solid #cfd8ee;box-shadow:0 2px 8px rgba(11,47,209,.08)}",
      ".z-btn.theme-auto:hover{background:#f5f8ff;border-color:#93a8df}",
      "@media (prefers-color-scheme:dark){.z-btn.theme-auto{background:#0f1730;color:#f1f5ff;border-color:rgba(148,163,255,.28);box-shadow:0 4px 14px rgba(0,0,0,.35)}.z-btn.theme-auto:hover{background:#182447;border-color:rgba(148,163,255,.5)}}",
      "html[data-theme='dark'] .z-btn.theme-auto{background:#0f1730;color:#f1f5ff;border-color:rgba(148,163,255,.28);box-shadow:0 4px 14px rgba(0,0,0,.35)}",
      "html[data-theme='dark'] .z-btn.theme-auto:hover{background:#182447;border-color:rgba(148,163,255,.5)}",
      "html[data-theme='light'] .z-btn.theme-auto{background:#ffffff;color:#0b1437;border-color:#cfd8ee;box-shadow:0 2px 8px rgba(11,47,209,.08)}",
      "html[data-theme='light'] .z-btn.theme-auto:hover{background:#f5f8ff;border-color:#93a8df}",
      ".z-btn.full{width:100%}"
    ].join("\n");
    document.head.appendChild(st);
  }

  function ensureSdk(cb) {
    if (global.ZEAIPC_SSO) { cb(); return; }
    var existing = document.querySelector('script[src="' + SDK_URL + '"]');
    if (existing) {
      existing.addEventListener("load", cb);
      return;
    }
    var s = document.createElement("script");
    s.src = SDK_URL;
    s.async = true;
    s.onload = cb;
    document.head.appendChild(s);
  }

  function renderOne(el) {
    if (!el || el.getAttribute("data-z-rendered") === "1") return;
    el.setAttribute("data-z-rendered", "1");

    var clientId = el.getAttribute("data-client-id") || "zeaipc-main";
    var redirectUri = el.getAttribute("data-redirect-uri") || (location.origin + "/callback");
    var scope = el.getAttribute("data-scope") || "openid email profile console_id";
    var theme = (el.getAttribute("data-theme") || "auto").toLowerCase();
    var shape = (el.getAttribute("data-shape") || "rounded").toLowerCase();
    var textKey = (el.getAttribute("data-text") || "continue_with").toLowerCase();
    var width = el.getAttribute("data-width") || "";
    var label = LABELS[textKey] || LABELS.continue_with;

    if (theme !== "light" && theme !== "dark" && theme !== "auto") theme = "auto";
    if (shape !== "rounded" && shape !== "pill" && shape !== "rect") shape = "rounded";

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "z-btn theme-" + theme + " shape-" + shape + (width === "full" ? " full" : "");
    btn.innerHTML = '<img src="' + LOGO_URL + '" alt="ZEAIPC" /><span>' + label + "</span>";
    if (width && width !== "full") btn.style.width = width;

    btn.addEventListener("click", function () {
      ensureSdk(function () {
        global.ZEAIPC_SSO.login({
          clientId: clientId,
          redirectUri: redirectUri,
          scope: scope
        });
      });
    });

    el.innerHTML = "";
    el.appendChild(btn);
  }

  function renderAll() {
    ensureCss();
    var nodes = document.querySelectorAll(".zeaipc-signin");
    for (var i = 0; i < nodes.length; i++) renderOne(nodes[i]);
  }

  global.ZEAIPC_BUTTON = { render: renderOne, renderAll: renderAll };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderAll);
  } else {
    renderAll();
  }
})(window);
