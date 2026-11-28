// Email + password sign-in for the whole dashboard.
// The session cookie is `<base64url payload>.<HMAC>` signed with AUTH_SECRET; it is checked in proxy.ts without a
// database read. Passwords are stored as PBKDF2-SHA256 hashes. WebCrypto only, so this runs in the proxy, the
// Cloudflare worker and Node alike.

export const SESSION_COOKIE = "wrd_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7;
export const MIN_PASSWORD_LENGTH = 8;

export type UserRole = "admin" | "member";
export type Session = { email: string; name: string; role: UserRole; exp: number };

const DEV_SECRET = "work-report-dashboard-local-dev-secret";
const PBKDF2_ITERATIONS = 100_000;
const encoder = new TextEncoder();

// Production must set AUTH_SECRET; local dev falls back to a fixed secret so sign-in works out of the box.
export function authSecret(env: Record<string, string | undefined> = process.env) {
  const secret = env.AUTH_SECRET?.trim();
  if (secret) return secret;
  return env.VERCEL || env.NODE_ENV === "production" ? null : DEV_SECRET;
}

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function fromBase64Url(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
}

// Compares equal-length strings without an early exit.
function sameString(left: string, right: string) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index++) diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return diff === 0;
}

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`session:v1:${data}`))));
}

export function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : "";
}

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export async function createSessionToken(user: { email: string; name: string; role: UserRole }, secret: string, now = Date.now()) {
  const session: Session = { email: user.email, name: user.name, role: user.role, exp: Math.floor(now / 1000) + SESSION_MAX_AGE };
  const payload = toBase64Url(encoder.encode(JSON.stringify(session)));
  return `${payload}.${await hmac(secret, payload)}`;
}

export async function readSessionToken(token: string | undefined | null, secret: string | null, now = Date.now()): Promise<Session | null> {
  if (!token || !secret) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature || !sameString(signature, await hmac(secret, payload))) return null;
  try {
    const session = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as Session;
    if (typeof session.email !== "string" || typeof session.exp !== "number" || session.exp * 1000 <= now) return null;
    return session;
  } catch {
    return null;
  }
}

export function sessionCookieHeader(request: Request, token: string | null) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return token
    ? `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}${secure}`
    : `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, iterations, salt, hash] = stored.split("$");
  if (scheme !== "pbkdf2" || !iterations || !salt || !hash) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromBase64Url(salt), iterations: Number(iterations) }, key, 256);
  return sameString(toBase64Url(new Uint8Array(bits)), hash);
}

/** Same-origin relative path to return to after sign-in; anything else goes to the home page. */
export function safeReturnPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (value.startsWith("/login")) return "/";
  return value;
}

export function crossOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return origin !== null && new URL(origin).host !== new URL(request.url).host;
}

export function requestSessionToken(request: Request) {
  for (const part of request.headers.get("cookie")?.split(";") ?? []) {
    const [key, ...value] = part.trim().split("=");
    if (key === SESSION_COOKIE) return decodeURIComponent(value.join("="));
  }
  return undefined;
}

export async function requestSession(request: Request) {
  return readSessionToken(requestSessionToken(request), authSecret());
}

export const INVITE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** sha256 of an invite token; only the hash is stored, so a database leak does not expose working links. */
export async function hashInviteToken(token: string) {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(`invite:v1:${token}`))));
}

export async function createInvite(now = Date.now()) {
  const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  return { token, hash: await hashInviteToken(token), expiresAt: new Date(now + INVITE_MAX_AGE_MS).toISOString() };
}

export function inviteUrl(request: Request, token: string) {
  const url = new URL("/invite", request.url);
  url.searchParams.set("token", token);
  return url.toString();
}
