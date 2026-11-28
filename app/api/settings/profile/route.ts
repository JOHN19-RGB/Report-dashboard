import { saveUser } from "../../../../db/app-users";
import { json, readBody, requireUser, sessionHeaders, text } from "../../../lib/auth-server";

export async function PATCH(request: Request) {
  const result = await requireUser(request);
  if ("response" in result) return result.response;
  const name = text((await readBody(request)).name, 80);
  if (!name) return json({ error: "Нэрээ оруулна уу." }, 400);
  const user = { ...result.user, name, updatedAt: new Date().toISOString() };
  await saveUser(user);
  return json({ ok: true, name }, 200, await sessionHeaders(request, user));
}
