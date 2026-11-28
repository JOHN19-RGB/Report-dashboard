import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUser, listUsers, publicUser } from "../../db/app-users";
import { authSecret, readSessionToken, SESSION_COOKIE } from "../lib/auth";
import SettingsView from "./settings-view";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await readSessionToken((await cookies()).get(SESSION_COOKIE)?.value, authSecret());
  const user = session ? await getUser(session.email) : null;
  if (!user) redirect("/login?next=/settings");
  const users = user.role === "admin" ? (await listUsers()).map(publicUser) : [];
  return <SettingsView me={publicUser(user)} initialUsers={users} />;
}
