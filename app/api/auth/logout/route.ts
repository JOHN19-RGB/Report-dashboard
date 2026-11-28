import { crossOrigin, sessionCookieHeader } from "../../../lib/auth";
import { json } from "../../../lib/auth-server";

export async function POST(request: Request) {
  if (crossOrigin(request)) return json({ error: "Forbidden" }, 403);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookieHeader(request, null) });
}
