import { getUser, listUsers, type AppUser } from "../../db/app-users";
import { authSecret, createSessionToken, crossOrigin, hashInviteToken, requestSession, sessionCookieHeader } from "./auth";

// Helpers shared by the sign-in and settings API routes.

export const json = (body: unknown, status = 200, headers?: HeadersInit) => Response.json(body, { status, headers });

export async function readBody(request: Request) {
  return (await request.json().catch(() => null) ?? {}) as Record<string, unknown>;
}

export const text = (value: unknown, max = 200) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** First-run setup (create the first admin) is allowed only while there are no accounts, and on Vercel only with AUTH_ALLOW_SETUP=1. */
export async function setupAllowed(env: Record<string, string | undefined> = process.env) {
  if (env.VERCEL && env.AUTH_ALLOW_SETUP !== "1") return false;
  return (await listUsers({ fresh: true })).length === 0;
}

/** Rejects cross-origin writes, then resolves the signed-in user from the store (so removed users lose access). */
export async function requireUser(request: Request): Promise<{ user: AppUser } | { response: Response }> {
  if (request.method !== "GET" && crossOrigin(request)) return { response: json({ error: "Forbidden" }, 403) };
  const session = await requestSession(request);
  const user = session ? await getUser(session.email, { fresh: true }) : null;
  return user ? { user } : { response: json({ error: "Нэвтрэх шаардлагатай." }, 401) };
}

export async function requireAdmin(request: Request) {
  const result = await requireUser(request);
  if ("user" in result && result.user.role !== "admin") return { response: json({ error: "Зөвхөн админ хийх боломжтой." }, 403) };
  return result;
}

export async function sessionHeaders(request: Request, user: AppUser) {
  const secret = authSecret();
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return { "Set-Cookie": sessionCookieHeader(request, await createSessionToken(user, secret)) };
}

/** Slows down password guessing; there is no shared store for proper rate limiting. */
export const failDelay = () => new Promise(resolve => setTimeout(resolve, 700));

/** The account an invite token belongs to, while the link is still valid (unused and not expired). */
export async function userForInvite(token: string): Promise<AppUser | null> {
  if (!token) return null;
  const hash = await hashInviteToken(token);
  const user = (await listUsers({ fresh: true })).find(candidate => candidate.inviteHash && candidate.inviteHash === hash);
  return user && !user.passwordHash && Date.parse(user.inviteExpiresAt) > Date.now() ? user : null;
}
