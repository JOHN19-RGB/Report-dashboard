import { saveUser } from "../../../../db/app-users";
import { authSecret, crossOrigin, hashPassword, MIN_PASSWORD_LENGTH } from "../../../lib/auth";
import { failDelay, json, readBody, sessionHeaders, text, userForInvite } from "../../../lib/auth-server";

// Sets the password through a one-time invite link from Settings (new account or admin reset), then signs the user in.
export async function POST(request: Request) {
  if (crossOrigin(request)) return json({ error: "Forbidden" }, 403);
  if (!authSecret()) return json({ error: "AUTH_SECRET тохируулаагүй байна." }, 500);
  const body = await readBody(request);
  const user = await userForInvite(text(body.token, 200));
  if (!user) {
    await failDelay();
    return json({ error: "Урилгын линк хүчингүй эсвэл хугацаа нь дууссан байна. Админаас шинэ линк авна уу." }, 400);
  }
  const password = text(body.password, 200);
  if (password.length < MIN_PASSWORD_LENGTH) return json({ error: `Нууц үг дор хаяж ${MIN_PASSWORD_LENGTH} тэмдэгт байна.` }, 400);
  const updated = { ...user, passwordHash: await hashPassword(password), inviteHash: "", inviteExpiresAt: "", updatedAt: new Date().toISOString() };
  await saveUser(updated);
  return json({ ok: true }, 200, await sessionHeaders(request, updated));
}
