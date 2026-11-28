"use client";

import { createContext, useContext, type ReactNode } from "react";

// The signed-in user's role and menu access, read once by the root layout so client components (the sidebar) can
// hide menus. proxy.ts enforces the same rules on the server; this only decides what is shown.
export type SessionUser = { email: string; name: string; role: "admin" | "member"; access: string[] };

const SessionContext = createContext<SessionUser | null>(null);

export function SessionProvider({ user, children }: { user: SessionUser | null; children: ReactNode }) {
  return <SessionContext.Provider value={user}>{children}</SessionContext.Provider>;
}

export const useSessionUser = () => useContext(SessionContext);
