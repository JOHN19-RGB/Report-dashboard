import { QuoteNumberTaken, deleteCustomerQuote, insertCustomerQuote, saveCustomerQuote } from "../../../db/customer-quotes";
import customerQuotes from "../../data/customer-quotes.json";
import { crossOrigin, denied, json, readJson, STORE_FAILED } from "../../lib/customer-api";
import { applyQuoteEdits, nextQuoteNumber, parseQuoteInput, type CustomerQuoteData } from "../../lib/customer-quotes";
import { loadQuoteEdits } from "../../lib/customer-quotes-server";

const BASE_QUOTES = (customerQuotes as CustomerQuoteData).quotes;
const MAX_BODY_BYTES = 40_000;
const NUMBER_ATTEMPTS = 5;

// Without an id: creates a quote with the next free number for its year. With an id: saves changes to that quote
// (new or imported); the number never changes once given.
export async function POST(request: Request) {
  if (crossOrigin(request)) return json({ error: "Forbidden" }, 403);
  const blocked = await denied(request);
  if (blocked) return blocked;
  const read = await readJson(request, MAX_BODY_BYTES);
  if ("error" in read) return read.error;

  const parsed = parseQuoteInput(read.body);
  if (!parsed.ok) return json({ errors: parsed.errors }, 422);
  const requestedId = typeof (read.body as { id?: unknown }).id === "string" ? (read.body as { id: string }).id : null;
  const updatedAt = new Date().toISOString();
  const updatedBy = request.headers.get("oai-authenticated-user-email");

  try {
    for (let attempt = 0; attempt < NUMBER_ATTEMPTS; attempt++) {
      const quotes = applyQuoteEdits(BASE_QUOTES, await loadQuoteEdits());
      if (requestedId) {
        const existing = quotes.find(quote => quote.id === requestedId);
        if (!existing) return json({ error: "Үнийн санал олдсонгүй." }, 404);
        const payload = { isNew: Boolean(existing.edit?.isNew), quote: { ...parsed.value, number: existing.number } };
        await saveCustomerQuote({ id: existing.id, payload: JSON.stringify(payload), updatedAt, updatedBy });
        return json({ id: existing.id, number: existing.number, updatedAt });
      }
      const number = nextQuoteNumber(quotes, parsed.value.date!);
      try {
        await insertCustomerQuote({ id: number, payload: JSON.stringify({ isNew: true, quote: { ...parsed.value, number } }), updatedAt, updatedBy });
        return json({ id: number, number, updatedAt });
      } catch (error) {
        if (!(error instanceof QuoteNumberTaken)) throw error;
      }
    }
  } catch (error) {
    console.error("Customer quote save failed", error);
    return json({ error: STORE_FAILED }, 502);
  }
  return json({ error: "Дугаар давхцлаа. Дахин хадгалж үзнэ үү." }, 409);
}

// Deletes a quote created in the dashboard, or reverts an imported quote to the sheet's values.
export async function DELETE(request: Request) {
  if (crossOrigin(request)) return json({ error: "Forbidden" }, 403);
  const blocked = await denied(request);
  if (blocked) return blocked;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return json({ error: "id шаардлагатай." }, 400);
  try {
    await deleteCustomerQuote(id);
  } catch (error) {
    console.error("Customer quote delete failed", error);
    return json({ error: STORE_FAILED }, 502);
  }
  return json({ id });
}
