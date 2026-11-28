// Which menus each account may open. Admins always see everything; members only the menus ticked for them in Settings.
// Used by proxy.ts (pages + API routes), the sidebar and Settings. No server-only imports, so it is safe in the browser.

export const MENUS = [
  { key: "cx", label: "CX", href: "/" },
  { key: "dev-master", label: "Dev.Master", href: "/dev/master" },
  { key: "dev-all-project", label: "Dev.All project", href: "/dev/all-project" },
  { key: "customer-file", label: "Customer file", href: "/customer-file" },
] as const;

export type MenuKey = (typeof MENUS)[number]["key"];
export const MENU_KEYS: MenuKey[] = MENUS.map(menu => menu.key);

type AccessUser = { role: string; access: readonly string[] };
type Rule = { path: string; exact?: boolean; menus: MenuKey[] | "anyone" };

// Most specific first. A path matches `path` itself or anything below it (unless `exact`).
const RULES: Rule[] = [
  { path: "/login", menus: "anyone" },
  { path: "/invite", menus: "anyone" },
  { path: "/settings", menus: "anyone" },
  { path: "/api/auth", menus: "anyone" },
  { path: "/api/settings", menus: "anyone" }, // the routes check admin themselves
  { path: "/api/clickup/dev", menus: ["dev-master", "dev-all-project"] },
  { path: "/api/clickup", exact: true, menus: ["cx", "dev-master"] }, // Dev.Master compares against CX
  { path: "/api/summarize/dev/all-project", menus: ["dev-all-project"] },
  { path: "/api/summarize/dev", exact: true, menus: ["dev-master"] },
  { path: "/api/summarize/comparison", menus: ["dev-master"] },
  { path: "/api/summarize", exact: true, menus: ["cx"] },
  { path: "/api/customer-sites", menus: ["customer-file"] },
  { path: "/api/customer-quotes", menus: ["customer-file"] },
  { path: "/customer-file", menus: ["customer-file"] },
  { path: "/dev/master", menus: ["dev-master"] },
  { path: "/dev/all-project", menus: ["dev-all-project"] },
  { path: "/clickup", menus: ["cx"] },
  { path: "/", exact: true, menus: ["cx"] },
];

export function normalizeAccess(value: unknown): MenuKey[] {
  const list = Array.isArray(value) ? value : [];
  return MENU_KEYS.filter(key => list.includes(key));
}

export function hasMenu(user: AccessUser, menu: MenuKey) {
  return user.role === "admin" || user.access.includes(menu);
}

export function canAccessPath(user: AccessUser, pathname: string) {
  if (user.role === "admin") return true;
  const rule = RULES.find(({ path, exact }) => pathname === path || (!exact && pathname.startsWith(`${path}/`)));
  if (!rule) return pathname.startsWith("/api/") ? false : true; // unknown pages just 404; unknown APIs stay closed
  return rule.menus === "anyone" || rule.menus.some(menu => user.access.includes(menu));
}

/** Where to send a user who opened a menu they cannot see. */
export function homePath(user: AccessUser) {
  return MENUS.find(menu => hasMenu(user, menu.key))?.href ?? "/settings";
}
