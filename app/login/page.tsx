import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authSecret, safeReturnPath, SESSION_COOKIE } from "../lib/auth";
import { setupAllowed } from "../lib/auth-server";
import { userStoreAvailable } from "../../db/app-users";
import { sessionAccount } from "../lib/session-user";
import LoginForm from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeReturnPath(typeof params.next === "string" ? params.next : null);
  // Only skip the form for a session whose account still exists (a removed user keeps a validly signed cookie).
  if (await sessionAccount((await cookies()).get(SESSION_COOKIE)?.value).catch(() => null)) redirect(next);

  const storeReady = userStoreAvailable();
  const setup = storeReady && await setupAllowed().catch(() => false);
  return <LoginForm next={next} mode={setup ? "setup" : "login"} unavailable={!storeReady || !authSecret()} />;
}
