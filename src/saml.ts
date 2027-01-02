export interface SamlUserContext {
  userId: string;
  email: string;
  name: string;
  consoleId: string;
  isAdmin: boolean;
  role: string;
}

export interface SamlEnv {
  ISSUER: string;
  SAML_CERT_PEM?: string;
  SAML_PRIVATE_KEY_PEM?: string;
}

function xmlEscape(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function cleanPemBody(pem?: string): string {
  if (!pem) return "";
  return pem
    .replace(/-----BEGIN [A-Z0-9 ]+-----/g, "")
    .replace(/-----END [A-Z0-9 ]+-----/g, "")
    .replace(/\s+/g, "");
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const der = b64ToBytes(cleanPemBody(pem));
  return crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

async function sha256B64(str: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return bytesToB64(new Uint8Array(buf));
}

export function buildSamlMetadata(env: SamlEnv): string {
  const entityId = (env.ISSUER || "https://accounts.zeaipc.in").replace(/\/+$/, "");
  const certBody = cleanPemBody(env.SAML_CERT_PEM);
  const keyDescriptor = certBody
    ? `<md:KeyDescriptor use="signing"><ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#"><ds:X509Data><ds:X509Certificate>${certBody}</ds:X509Certificate></ds:X509Data></ds:KeyInfo></md:KeyDescriptor>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${xmlEscape(entityId)}">
  <md:IDPSSODescriptor WantAuthnRequestsSigned="false" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    ${keyDescriptor}
    <md:NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</md:NameIDFormat>
    <md:SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="${xmlEscape(entityId)}/saml/sso"/>
    <md:SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${xmlEscape(entityId)}/saml/sso"/>
    <md:SingleLogoutService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="${xmlEscape(entityId)}/saml/slo"/>
  </md:IDPSSODescriptor>
</md:EntityDescriptor>`;
}

export async function parseSamlRequest(rawB64: string): Promise<{ acsUrl: string; issuer: string; requestId: string }> {
  if (!rawB64) return { acsUrl: "", issuer: "", requestId: "" };
  try {
    const normalized = rawB64.replace(/ /g, "+");
    const compressed = b64ToBytes(normalized);
    let xml = "";
    try {
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      writer.write(compressed);
      writer.close();
      xml = await new Response(ds.readable).text();
    } catch {
      xml = new TextDecoder().decode(compressed);
    }
    const acs = (xml.match(/AssertionConsumerServiceURL="([^"]+)"/) || [])[1] || "";
    const id = (xml.match(/\bID="([^"]+)"/) || [])[1] || "";
    const issuer = (xml.match(/<[^>]*Issuer[^>]*>([^<]+)</) || [])[1] || "";
    return { acsUrl: acs, issuer: issuer.trim(), requestId: id };
  } catch {
    return { acsUrl: "", issuer: "", requestId: "" };
  }
}

export async function buildSignedSamlResponse(
  env: SamlEnv,
  user: SamlUserContext,
  opts: { acsUrl: string; spIssuer?: string; inResponseTo?: string }
): Promise<{ samlResponseB64: string; signed: boolean }> {
  const issuer = (env.ISSUER || "https://accounts.zeaipc.in").replace(/\/+$/, "");
  const now = new Date();
  const issueInstant = now.toISOString();
  const notBefore = new Date(now.getTime() - 60_000).toISOString();
  const notOnOrAfter = new Date(now.getTime() + 5 * 60_000).toISOString();
  const respId = "_zea_resp_" + crypto.randomUUID().replace(/-/g, "");
  const assertId = "_zea_assert_" + crypto.randomUUID().replace(/-/g, "");
  const audience = opts.spIssuer || opts.acsUrl;
  const inRespAttr = opts.inResponseTo ? ` InResponseTo="${xmlEscape(opts.inResponseTo)}"` : "";

  const attrXml = [
    ["email", user.email],
    ["name", user.name],
    ["console_id", user.consoleId],
    ["role", user.role],
    ["is_admin", String(user.isAdmin)],
  ]
    .map(
      ([k, v]) =>
        `<saml:Attribute Name="${xmlEscape(k)}" NameFormat="urn:oasis:names:tc:SAML:2.0:attrname-format:basic"><saml:AttributeValue>${xmlEscape(v)}</saml:AttributeValue></saml:Attribute>`
    )
    .join("");

  let assertionXml = `<saml:Assertion xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${assertId}" Version="2.0" IssueInstant="${issueInstant}">` +
    `<saml:Issuer>${xmlEscape(issuer)}</saml:Issuer>` +
    `<saml:Subject>` +
    `<saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${xmlEscape(user.email)}</saml:NameID>` +
    `<saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer"><saml:SubjectConfirmationData${inRespAttr} NotOnOrAfter="${notOnOrAfter}" Recipient="${xmlEscape(opts.acsUrl)}"/></saml:SubjectConfirmation>` +
    `</saml:Subject>` +
    `<saml:Conditions NotBefore="${notBefore}" NotOnOrAfter="${notOnOrAfter}"><saml:AudienceRestriction><saml:Audience>${xmlEscape(audience)}</saml:Audience></saml:AudienceRestriction></saml:Conditions>` +
    `<saml:AuthnStatement AuthnInstant="${issueInstant}" SessionIndex="${assertId}"><saml:AuthnContext><saml:AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:PasswordProtectedTransport</saml:AuthnContextClassRef></saml:AuthnContext></saml:AuthnStatement>` +
    `<saml:AttributeStatement>${attrXml}</saml:AttributeStatement>` +
    `</saml:Assertion>`;

  let signed = false;
  const certBody = cleanPemBody(env.SAML_CERT_PEM);
  if (env.SAML_PRIVATE_KEY_PEM && certBody) {
    try {
      const digestValue = await sha256B64(assertionXml);
      const signedInfoXml =
        `<ds:SignedInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">` +
        `<ds:CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/>` +
        `<ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/>` +
        `<ds:Reference URI="#${assertId}">` +
        `<ds:Transforms><ds:Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/><ds:Transform Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/></ds:Transforms>` +
        `<ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>` +
        `<ds:DigestValue>${digestValue}</ds:DigestValue>` +
        `</ds:Reference>` +
        `</ds:SignedInfo>`;
      const key = await importPrivateKey(env.SAML_PRIVATE_KEY_PEM);
      const sigBuf = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signedInfoXml));
      const sigB64 = bytesToB64(new Uint8Array(sigBuf));
      const sigXml =
        `<ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#">` +
        signedInfoXml +
        `<ds:SignatureValue>${sigB64}</ds:SignatureValue>` +
        `<ds:KeyInfo><ds:X509Data><ds:X509Certificate>${certBody}</ds:X509Certificate></ds:X509Data></ds:KeyInfo>` +
        `</ds:Signature>`;
      assertionXml = assertionXml.replace(
        `</saml:Issuer>`,
        `</saml:Issuer>${sigXml}`
      );
      signed = true;
    } catch {
      signed = false;
    }
  }

  const responseXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${respId}" Version="2.0" IssueInstant="${issueInstant}" Destination="${xmlEscape(opts.acsUrl)}"${inRespAttr}>` +
    `<saml:Issuer>${xmlEscape(issuer)}</saml:Issuer>` +
    `<samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status>` +
    assertionXml +
    `</samlp:Response>`;

  return { samlResponseB64: bytesToB64(new TextEncoder().encode(responseXml)), signed };
}

export function renderSamlPostForm(acsUrl: string, samlResponseB64: string, relayState: string): string {
  const rsInput = relayState
    ? `<input type="hidden" name="RelayState" value="${xmlEscape(relayState)}" />`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Signing in with ZEAIPC SAML 2.0...</title></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f4f7fc;color:#0f172a;margin:0">
  <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;text-align:center;max-width:420px">
    <h2 style="margin:0 0 8px">Signing you in with ZEAIPC...</h2>
    <p style="color:#64748b;font-size:13px;margin:0 0 16px">Redirecting securely via SAML 2.0 assertion.</p>
    <form id="samlForm" method="post" action="${xmlEscape(acsUrl)}">
      <input type="hidden" name="SAMLResponse" value="${xmlEscape(samlResponseB64)}" />
      ${rsInput}
      <button type="submit" style="background:#0052ff;color:#fff;border:none;border-radius:10px;padding:10px 18px;font-weight:600;cursor:pointer">Continue</button>
    </form>
  </div>
  <script>document.getElementById("samlForm").submit();</script>
</body>
</html>`;
}
