import { getDbOrNull } from ".";
import { supabaseConfig, supabaseDelete, supabaseSelect, supabaseUpsert } from "./supabase";
import type { UserRole } from "../app/lib/auth";
import { normalizeAccess, type MenuKey } from "../app/lib/access";

// Dashboard accounts. Supabase `app_users` when configured (see supabase/migrations), otherwise the local D1 binding.

export type AppUser = {
  email: string;
  name: string;
  role: UserRole;
  /** Menus a member may open; admins see every menu regardless. */
  access: MenuKey[];
  /** Empty until the user sets a password through their invite link (or after an admin reset). */
  passwordHash: string;
  /** sha256 of the one-time invite token, and when it stops working. Empty when there is no open invite. */
  inviteHash: string;
  inviteExpiresAt: string;
  createdAt: string;
  updatedAt: string;
};

type Row = {
  email: string; name: string; role: string; access: string | string[] | null; password_hash: string;
  invite_hash: string | null; invite_expires_at: string | null; created_at: string; updated_at: string;
};

const CREATE_TABLE = "CREATE TABLE IF NOT EXISTS `app_users` (`email` text PRIMARY KEY NOT NULL, `name` text NOT NULL, `role` text NOT NULL, `password_hash` text NOT NULL, `created_at` text NOT NULL, `updated_at` text NOT NULL, `access` text NOT NULL DEFAULT '[]', `invite_hash` text, `invite_expires_at` text)";
// Local databases created before these columns existed.
const ADD_COLUMNS = [
  "ALTER TABLE `app_users` ADD COLUMN `access` text NOT NULL DEFAULT '[]'",
  "ALTER TABLE `app_users` ADD COLUMN `invite_hash` text",
  "ALTER TABLE `app_users` ADD COLUMN `invite_expires_at` text",
];
let tableReady: Promise<unknown> | null = null;

function d1() {
  const db = getDbOrNull();
  if (!db) return null;
  tableReady ??= (async () => {
    await db.$client.prepare(CREATE_TABLE).run();
    for (const statement of ADD_COLUMNS) await db.$client.prepare(statement).run().catch(() => undefined); // already there
  })().catch(error => { tableReady = null; throw error; });
  return { db, ready: tableReady };
}

function parseAccess(value: Row["access"]) {
  if (Array.isArray(value)) return normalizeAccess(value);
  try { return normalizeAccess(JSON.parse(value || "[]")); } catch { return []; }
}

const fromRow = (row: Row): AppUser => ({
  email: row.email,
  name: row.name,
  role: row.role === "admin" ? "admin" : "member",
  access: parseAccess(row.access),
  passwordHash: row.password_hash ?? "",
  inviteHash: row.invite_hash ?? "",
  inviteExpiresAt: row.invite_expires_at ?? "",
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toRow = (user: AppUser) => ({
  email: user.email,
  name: user.name,
  role: user.role,
  access: normalizeAccess(user.access), // jsonb in Supabase, JSON text in D1
  password_hash: user.passwordHash,
  invite_hash: user.inviteHash || null,
  invite_expires_at: user.inviteExpiresAt || null,
  created_at: user.createdAt,
  updated_at: user.updatedAt,
});

// proxy.ts looks the user up on every request; keep answers briefly so a page load does not hit the store many times.
// Writes on this instance clear it at once; other server instances catch up within CACHE_MS.
const CACHE_MS = 10_000;
let cache: { users: AppUser[]; at: number } | null = null;

export const userStoreAvailable = () => Boolean(supabaseConfig() || getDbOrNull());

async function readUsers(): Promise<AppUser[]> {
  const supabase = supabaseConfig();
  if (supabase) return (await supabaseSelect<Row>(supabase, "app_users?select=*&order=created_at.asc")).map(fromRow);
  const connection = d1();
  if (!connection) return [];
  await connection.ready;
  const { results } = await connection.db.$client.prepare("SELECT * FROM `app_users` ORDER BY `created_at` ASC").all<Row>();
  return results.map(fromRow);
}

export async function listUsers({ fresh = false } = {}): Promise<AppUser[]> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.users;
  const users = await readUsers();
  cache = { users, at: Date.now() };
  return users;
}

export async function getUser(email: string, options?: { fresh?: boolean }): Promise<AppUser | null> {
  return (await listUsers(options)).find(user => user.email === email) ?? null;
}

export async function saveUser(user: AppUser) {
  cache = null;
  const supabase = supabaseConfig();
  if (supabase) return supabaseUpsert(supabase, "app_users", toRow(user), "email");
  const connection = d1();
  if (!connection) throw new Error("No user store is configured");
  await connection.ready;
  const row = toRow(user);
  await connection.db.$client
    .prepare("INSERT INTO `app_users` (`email`, `name`, `role`, `access`, `password_hash`, `invite_hash`, `invite_expires_at`, `created_at`, `updated_at`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(`email`) DO UPDATE SET `name` = excluded.`name`, `role` = excluded.`role`, `access` = excluded.`access`, `password_hash` = excluded.`password_hash`, `invite_hash` = excluded.`invite_hash`, `invite_expires_at` = excluded.`invite_expires_at`, `updated_at` = excluded.`updated_at`")
    .bind(row.email, row.name, row.role, JSON.stringify(row.access), row.password_hash, row.invite_hash, row.invite_expires_at, row.created_at, row.updated_at)
    .run();
  cache = null;
}

export async function deleteUser(email: string) {
  cache = null;
  const supabase = supabaseConfig();
  if (supabase) return supabaseDelete(supabase, `app_users?email=eq.${encodeURIComponent(email)}`);
  const connection = d1();
  if (!connection) throw new Error("No user store is configured");
  await connection.ready;
  await connection.db.$client.prepare("DELETE FROM `app_users` WHERE `email` = ?").bind(email).run();
  cache = null;
}

/** Users without secrets, safe to send to the browser. */
export const publicUser = ({ email, name, role, access, createdAt, passwordHash, inviteExpiresAt }: AppUser) => ({
  email, name, role, access, createdAt, pending: !passwordHash, inviteExpiresAt: passwordHash ? "" : inviteExpiresAt,
});
export type PublicUser = ReturnType<typeof publicUser>;
