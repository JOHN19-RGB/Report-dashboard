// Request guards shared by the Customer file write APIs (sites, quotes).
import { customerEditsAvailable } from "../../db/customer-sites";
import { EDIT_COOKIE, editAccess, requestCookie } from "./customer-edit-access";

export const json = (body: unknown, status = 200) => Response.json(body, { status });
export const STORE_FAILED = "Өгөгдлийн сантай холбогдож чадсангүй. Дахин оролдоно уу.";

// Storage must be configured and, when a passcode is set, this browser must have unlocked editing.
export async function denied(request: Request) {
  if (!customerEditsAvailable()) return json({ error: "Өгөгдлийн сан холбогдоогүй тул хадгалах боломжгүй." }, 503);
  const access = await editAccess(requestCookie(request, EDIT_COOKIE));
  if (access === "disabled") return json({ error: "Засварлах passcode тохируулаагүй байна." }, 503);
  if (access === "locked") return json({ error: "Засварлахын тулд passcode оруулна уу.", locked: true }, 401);
  return null;
}

// Reject cross-site form posts; the dashboard itself always sends same-origin requests.
export function crossOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return origin !== null && new URL(origin).host !== new URL(request.url).host;
}

export async function readJson(request: Request, maxBytes: number): Promise<{ body: unknown } | { error: Response }> {
  const raw = await request.text();
  if (raw.length > maxBytes) return { error: json({ error: "Хүсэлт хэт том байна." }, 413) };
  try { return { body: JSON.parse(raw) }; } catch { return { error: json({ error: "JSON буруу байна." }, 400) }; }
}
