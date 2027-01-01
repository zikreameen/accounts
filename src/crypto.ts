const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function b64urlEncode(bytes: Uint8Array | ArrayBuffer): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlDecode(str: string): Uint8Array {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return b64urlEncode(arr);
}

export function generateConsoleId(): string {
  const arr = new Uint32Array(2);
  crypto.getRandomValues(arr);
  const a = String(1000 + (arr[0] % 9000));
  const b = String(1000 + (arr[1] % 9000));
  return `ZEA-${a}-${b}`;
}

export async function sha256b64url(input: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return b64urlEncode(hash);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMat = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    keyMat,
    256
  );
  return `pbkdf2$100000$${b64urlEncode(salt)}$${b64urlEncode(bits)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = parseInt(parts[1], 10);
  const salt = b64urlDecode(parts[2]);
  const expected = parts[3];
  const keyMat = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    keyMat,
    256
  );
  const actual = b64urlEncode(bits);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

export async function signJwt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const header = b64urlEncode(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT", kid: "zeaipc-hs256-1" })));
  const body = b64urlEncode(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(`${header}.${body}`));
  return `${header}.${body}.${b64urlEncode(sig)}`;
}

export async function verifyJwt(token: string, secret: string): Promise<Record<string, unknown> | null> {
  try {
    const parts = (token || "").split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const key = await importHmacKey(secret);
    const ok = await crypto.subtle.verify("HMAC", key, b64urlDecode(sig), encoder.encode(`${header}.${body}`));
    if (!ok) return null;
    const payload = JSON.parse(decoder.decode(b64urlDecode(body))) as Record<string, unknown>;
    if (typeof payload.exp === "number" && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function generateShieldAlias(domain: string): string {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  const arr = new Uint8Array(7);
  crypto.getRandomValues(arr);
  let slug = "";
  for (let i = 0; i < arr.length; i++) slug += chars[arr[i] % chars.length];
  return `s-${slug}@${domain}`;
}

function derToRawEcdsa(der: Uint8Array): Uint8Array | null {
  // WebAuthn returns ASN.1 DER signature for ES256; Web Crypto expects 64-byte raw (r || s)
  if (der.length === 64) return der;
  if (der[0] !== 0x30) return null;
  let pos = 2;
  if (der[1] & 0x80) pos = 2 + (der[1] & 0x7f);
  if (der[pos] !== 0x02) return null;
  const rLen = der[pos + 1];
  let r = der.slice(pos + 2, pos + 2 + rLen);
  pos = pos + 2 + rLen;
  if (der[pos] !== 0x02) return null;
  const sLen = der[pos + 1];
  let s = der.slice(pos + 2, pos + 2 + sLen);
  if (r.length > 32) r = r.slice(r.length - 32);
  if (s.length > 32) s = s.slice(s.length - 32);
  const raw = new Uint8Array(64);
  raw.set(r, 32 - r.length);
  raw.set(s, 64 - s.length);
  return raw;
}

export async function verifyWebAuthnES256(
  spkiB64url: string,
  authenticatorDataB64url: string,
  clientDataJsonB64url: string,
  signatureB64url: string
): Promise<boolean> {
  try {
    const spki = b64urlDecode(spkiB64url);
    const key = await crypto.subtle.importKey(
      "spki",
      spki,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    const authData = b64urlDecode(authenticatorDataB64url);
    const clientData = b64urlDecode(clientDataJsonB64url);
    const clientHash = new Uint8Array(await crypto.subtle.digest("SHA-256", clientData));
    const signedData = new Uint8Array(authData.length + clientHash.length);
    signedData.set(authData, 0);
    signedData.set(clientHash, authData.length);
    const sigRaw = derToRawEcdsa(b64urlDecode(signatureB64url));
    if (!sigRaw) return false;
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, sigRaw, signedData);
  } catch {
    return false;
  }
}
