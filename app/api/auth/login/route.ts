import { getUser } from "../../../../db/app-users";
import { authSecret, crossOrigin, normalizeEmail, verifyPassword } from "../../../lib/auth";
import { failDelay, json, readBody, sessionHeaders, text } from "../../../lib/auth-server";

export async function POST(request: Request) {
  if (crossOrigin(request)) return json({ error: "Forbidden" }, 403);
  if (!authSecret()) return json({ error: "AUTH_SECRET тохируулаагүй байна." }, 500);
  const body = await readBody(request);
  const email = normalizeEmail(body.email);
  const password = text(body.password, 200);
  if (!email) return json({ error: "Имэйлээ оруулна уу." }, 400);

  if (!password) return json({ error: "Нууц үгээ оруулна уу." }, 400);

  const user = await getUser(email, { fresh: true });
  // Added in Settings but no password yet: it is set only through the invite link the admin sends.
  if (user && !user.passwordHash) {
    await failDelay();
    return json({ error: "Таны бүртгэл идэвхжээгүй байна. Админаас авсан урилгын линкээр нууц үгээ үүсгэнэ үү." }, 401);
  }
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    await failDelay();
    return json({ error: "Имэйл эсвэл нууц үг буруу байна." }, 401);
  }
  return json({ ok: true }, 200, await sessionHeaders(request, user));
}
