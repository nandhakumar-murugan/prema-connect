import crypto from "node:crypto";

const SESSION_COOKIE = "prema_connect_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const DEFAULT_SECRET = crypto.randomBytes(32).toString("hex");
function getSessionSecret() {
  return process.env.PREMA_SESSION_SECRET || DEFAULT_SECRET;
}

export function normalizeUsername(raw) {
  const username = String(raw ?? "").trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,30}$/.test(username)) {
    throw new Error(
      "Username must be 3–30 characters using only lowercase letters, numbers, '-' or '_'."
    );
  }
  return username;
}

export function hashPassword(password) {
  const pw = String(password ?? "");
  if (pw.length < 6 || pw.length > 128) {
    throw new Error("Password must be between 6 and 128 characters.");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pw, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const pw = String(password ?? "");
  const [salt, expectedHex] = String(storedHash ?? "").split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(pw, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(memberId, nowMs = Date.now()) {
  const payload = Buffer.from(
    JSON.stringify({ sub: memberId, exp: nowMs + SESSION_TTL_MS })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token, nowMs = Date.now()) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed?.sub || typeof parsed.exp !== "number" || parsed.exp < nowMs) {
      return null;
    }
    return parsed.sub;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

export function getSessionMemberId(req) {
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE]);
}

export function setSessionCookie(res, memberId) {
  const token = signSessionToken(memberId);
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`
  );
}

export function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}
