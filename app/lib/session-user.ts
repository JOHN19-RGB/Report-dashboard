import { getUser, userStoreAvailable, type AppUser } from "../../db/app-users";
import { authSecret, readSessionToken } from "./auth";

/**
 * The account behind a session cookie, or null. Read from the user store so removed users and access changes apply at
 * once. With no store configured at all (e.g. the rendered-HTML tests) the signed session is trusted as-is.
 */
export async function sessionAccount(token: string | undefined): Promise<Pick<AppUser, "email" | "name" | "role" | "access"> | null> {
  const session = await readSessionToken(token, authSecret());
  if (!session) return null;
  if (!userStoreAvailable()) return { email: session.email, name: session.name, role: session.role, access: [] };
  return getUser(session.email);
}
