// Үнийн санал records: Supabase table `customer_quotes` when configured, otherwise the local D1 binding (dev).
// The id is the quote number (CC26-36 …) for new quotes, or the imported row's id for edits of the sheet's quotes.
import { eq } from "drizzle-orm";
import { getDbOrNull } from ".";
import { customerQuotes } from "./schema";
import { SupabaseError, supabaseConfig, supabaseDelete, supabaseSelect, supabaseUpsert } from "./supabase";

export type StoredQuote = { id: string; payload: string; updatedAt: string; updatedBy: string | null };

/** Thrown by insertCustomerQuote when another quote already took this number. */
export class QuoteNumberTaken extends Error {}

const TABLE = "customer_quotes";
type Row = { id: string; payload: unknown; updated_at: string; updated_by: string | null };

// Local dev databases are not migrated automatically, so create the table on first use (no-op once it exists).
const CREATE_TABLE = "CREATE TABLE IF NOT EXISTS `customer_quotes` (`id` text PRIMARY KEY NOT NULL, `payload` text NOT NULL, `updated_at` text NOT NULL, `updated_by` text)";
let tableReady: Promise<unknown> | null = null;

function database() {
  const db = getDbOrNull();
  if (!db) return null;
  tableReady ??= db.run(CREATE_TABLE).catch(error => { tableReady = null; throw error; });
  return { db, ready: tableReady };
}

const toRow = (quote: StoredQuote) => ({ id: quote.id, payload: JSON.parse(quote.payload), updated_at: quote.updatedAt, updated_by: quote.updatedBy });

export async function listCustomerQuotes(): Promise<StoredQuote[]> {
  const supabase = supabaseConfig();
  try {
    if (supabase) {
      const rows = await supabaseSelect<Row>(supabase, `${TABLE}?select=id,payload,updated_at,updated_by&order=updated_at.asc`);
      return rows.map(row => ({ id: row.id, payload: typeof row.payload === "string" ? row.payload : JSON.stringify(row.payload), updatedAt: row.updated_at, updatedBy: row.updated_by }));
    }
    const connection = database();
    if (!connection) return [];
    await connection.ready;
    return await connection.db.select().from(customerQuotes);
  } catch (error) {
    console.error("Customer quotes read failed", error);
    return [];
  }
}

/** Creates a new quote; never overwrites, so two people saving at once can't end up sharing a number. */
export async function insertCustomerQuote(quote: StoredQuote) {
  const supabase = supabaseConfig();
  if (supabase) {
    try { await supabaseUpsert(supabase, TABLE, toRow(quote)); } catch (error) {
      if (error instanceof SupabaseError && error.status === 409) throw new QuoteNumberTaken(quote.id);
      throw error;
    }
    return;
  }
  const connection = database();
  if (!connection) throw new Error("No customer edit store is configured");
  await connection.ready;
  try { await connection.db.insert(customerQuotes).values(quote); } catch (error) {
    if (/UNIQUE|constraint/i.test(String((error as Error)?.message ?? error))) throw new QuoteNumberTaken(quote.id);
    throw error;
  }
}

export async function saveCustomerQuote(quote: StoredQuote) {
  const supabase = supabaseConfig();
  if (supabase) return supabaseUpsert(supabase, TABLE, toRow(quote), "id");
  const connection = database();
  if (!connection) throw new Error("No customer edit store is configured");
  await connection.ready;
  await connection.db.insert(customerQuotes).values(quote).onConflictDoUpdate({
    target: customerQuotes.id,
    set: { payload: quote.payload, updatedAt: quote.updatedAt, updatedBy: quote.updatedBy },
  });
}

export async function deleteCustomerQuote(id: string) {
  const supabase = supabaseConfig();
  if (supabase) return supabaseDelete(supabase, `${TABLE}?id=eq.${encodeURIComponent(id)}`);
  const connection = database();
  if (!connection) throw new Error("No customer edit store is configured");
  await connection.ready;
  await connection.db.delete(customerQuotes).where(eq(customerQuotes.id, id));
}
