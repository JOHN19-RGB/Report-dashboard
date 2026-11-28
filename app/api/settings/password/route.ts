import { saveUser } from "../../../../db/app-users";
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from "../../../lib/auth";
import { failDelay, json, readBody, requireUser, text } from "../../../lib/auth-server";

export async function POST(request: Request) {
  const result = await requireUser(request);
  if ("response" in result) return result.response;
  const body = await readBody(request);
  const current = text(body.currentPassword, 200);
  const next = text(body.newPassword, 200);
  if (!(await verifyPassword(current, result.user.passwordHash))) {
    await failDelay();
    return json({ error: "Одоогийн нууц үг буруу байна." }, 400);
  }
  if (next.length < MIN_PASSWORD_LENGTH) return json({ error: `Шинэ нууц үг дор хаяж ${MIN_PASSWORD_LENGTH} тэмдэгт байна.` }, 400);
  await saveUser({ ...result.user, passwordHash: await hashPassword(next), updatedAt: new Date().toISOString() });
  return json({ ok: true });
}
