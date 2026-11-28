import { NextResponse, type NextRequest } from "next/server";
import { canAccessPath, homePath } from "./app/lib/access";
import { readSessionToken, authSecret, SESSION_COOKIE } from "./app/lib/auth";
import { sessionAccount } from "./app/lib/session-user";

// Every page and API route needs a signed-in user whose account still exists, and members only reach the menus
// ticked for them in Settings (see app/lib/access.ts). The sign-in and invite pages and their API stay open.
const PUBLIC_PATHS = ["/login", "/invite", "/api/auth/"];

function signIn(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Нэвтрэх шаардлагатай." }, { status: 401 });
  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.some(path => pathname === path || pathname.startsWith(path))) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!(await readSessionToken(token, authSecret()))) return signIn(request);

  let user;
  try {
    user = await sessionAccount(token);
  } catch (error) {
    console.error("User lookup failed", error);
    return new NextResponse("Хэрэглэгчийн мэдээлэл уншиж чадсангүй. Дахин оролдоно уу.", { status: 503 });
  }
  if (!user) {
    const response = signIn(request);
    response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  if (canAccessPath(user, pathname)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Танд энэ цэсэнд хандах эрх алга." }, { status: 403 });
  return NextResponse.redirect(new URL(homePath(user), request.url));
}

export const config = {
  // Skip framework assets and static files from public/.
  matcher: ["/((?!_next/|_vinext/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|woff2?|ttf|otf|css|js|map)$).*)"],
};
