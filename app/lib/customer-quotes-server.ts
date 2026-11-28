import { listCustomerQuotes } from "../../db/customer-quotes";
import type { QuoteEditRecord } from "./customer-quotes";

export async function loadQuoteEdits(): Promise<QuoteEditRecord[]> {
  const rows = await listCustomerQuotes();
  return rows.flatMap(row => {
    try {
      return [{ id: row.id, payload: JSON.parse(row.payload), updatedAt: row.updatedAt, updatedBy: row.updatedBy }];
    } catch {
      console.error(`Customer quote ${row.id} has an unreadable payload`);
      return [];
    }
  });
}
