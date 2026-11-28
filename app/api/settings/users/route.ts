import { deleteUser, getUser, listUsers, publicUser, saveUser } from "../../../../db/app-users";
import { normalizeAccess } from "../../../lib/access";
import { createInvite, inviteUrl, isValidEmail, normalizeEmail } from "../../../lib/auth";
import { json, readBody, requireAdmin, text } from "../../../lib/auth-server";

// Admin-only account management: add (with menu access), change role / access, send a new invite link, remove.
// New and reset accounts get a one-time invite link (valid 7 days); the user sets their own password through it.
// Only the link's hash is stored, so a link is shown once, in the response that created it.

const users = async () => (await listUsers({ fresh: true })).map(publicUser);

export async function GET(request: Request) {
  const result = await requireAdmin(request);
  if ("response" in result) return result.response;
  return json({ users: await users() });
}

export async function POST(request: Request) {
  const result = await requireAdmin(request);
  if ("response" in result) return result.response;
  const body = await readBody(request);
  const email = normalizeEmail(body.email);
  const name = text(body.name, 80) || email.split("@")[0];
  const role = body.role === "admin" ? "admin" : "member";
  if (!isValidEmail(email)) return json({ error: "Имэйл хаяг буруу байна." }, 400);
  if (await getUser(email, { fresh: true })) return json({ error: "Энэ имэйлтэй хэрэглэгч бүртгэлтэй байна." }, 409);
  const invite = await createInvite();
  const now = new Date().toISOString();
  await saveUser({
    email, name, role, access: normalizeAccess(body.access), passwordHash: "",
    inviteHash: invite.hash, inviteExpiresAt: invite.expiresAt, createdAt: now, updatedAt: now,
  });
  return json({ ok: true, users: await users(), invite: { email, url: inviteUrl(request, invite.token), expiresAt: invite.expiresAt } }, 201);
}

export async function PATCH(request: Request) {
  const result = await requireAdmin(request);
  if ("response" in result) return result.response;
  const body = await readBody(request);
  const target = await getUser(normalizeEmail(body.email), { fresh: true });
  if (!target) return json({ error: "Хэрэглэгч олдсонгүй." }, 404);
  const updated = { ...target, updatedAt: new Date().toISOString() };
  let invite: { email: string; url: string; expiresAt: string } | undefined;

  if (body.role === "admin" || body.role === "member") {
    const admins = (await listUsers({ fresh: true })).filter(user => user.role === "admin");
    if (body.role === "member" && target.role === "admin" && admins.length <= 1) return json({ error: "Дор хаяж нэг админ үлдэх ёстой." }, 400);
    updated.role = body.role;
  }
  if (body.access !== undefined) updated.access = normalizeAccess(body.access);
  // Reset: the current password stops working and a fresh link replaces any earlier one.
  if (body.resetPassword === true || body.newInvite === true) {
    if (target.email === result.user.email) return json({ error: "Өөрийн нууц үгийг Settings → Нууц үг солих хэсгээс солино уу." }, 400);
    const created = await createInvite();
    if (body.resetPassword === true) updated.passwordHash = "";
    if (updated.passwordHash) return json({ error: "Энэ хэрэглэгч нууц үгээ аль хэдийн үүсгэсэн байна." }, 400);
    updated.inviteHash = created.hash;
    updated.inviteExpiresAt = created.expiresAt;
    invite = { email: target.email, url: inviteUrl(request, created.token), expiresAt: created.expiresAt };
  }
  await saveUser(updated);
  return json({ ok: true, users: await users(), invite });
}

export async function DELETE(request: Request) {
  const result = await requireAdmin(request);
  if ("response" in result) return result.response;
  const email = normalizeEmail(new URL(request.url).searchParams.get("email"));
  if (email === result.user.email) return json({ error: "Өөрийгөө устгах боломжгүй." }, 400);
  if (!(await getUser(email, { fresh: true }))) return json({ error: "Хэрэглэгч олдсонгүй." }, 404);
  await deleteUser(email);
  return json({ ok: true, users: await users() });
}
