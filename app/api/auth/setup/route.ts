import { saveUser } from "../../../../db/app-users";
import { crossOrigin, hashPassword, isValidEmail, MIN_PASSWORD_LENGTH, normalizeEmail } from "../../../lib/auth";
import { json, readBody, sessionHeaders, setupAllowed, text } from "../../../lib/auth-server";

// Creates the first admin account. Closed for good once any account exists.
export async function POST(request: Request) {
  if (crossOrigin(request)) return json({ error: "Forbidden" }, 403);
  if (!(await setupAllowed())) return json({ error: "Анхны тохиргоо аль хэдийн хийгдсэн байна." }, 409);
  const body = await readBody(request);
  const email = normalizeEmail(body.email);
  const name = text(body.name, 80) || email.split("@")[0];
  const password = text(body.password, 200);
  if (!isValidEmail(email)) return json({ error: "Имэйл хаяг буруу байна." }, 400);
  if (password.length < MIN_PASSWORD_LENGTH) return json({ error: `Нууц үг дор хаяж ${MIN_PASSWORD_LENGTH} тэмдэгт байна.` }, 400);

  const now = new Date().toISOString();
  const user = { email, name, role: "admin" as const, access: [], passwordHash: await hashPassword(password), inviteHash: "", inviteExpiresAt: "", createdAt: now, updatedAt: now };
  await saveUser(user);
  return json({ ok: true }, 201, await sessionHeaders(request, user));
}
