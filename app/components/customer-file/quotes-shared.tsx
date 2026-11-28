"use client";

import { useMemo, type CSSProperties } from "react";
import customerQuotes from "../../data/customer-quotes.json";
import { applyQuoteEdits, formatMoney, linkQuotes, quoteStatus, sortQuotes, type CustomerQuoteData, type LinkedQuote, type QuoteEditRecord } from "../../lib/customer-quotes";
import { useCustomerData } from "./shared";

export const QUOTE_DATA = customerQuotes as CustomerQuoteData;

export const quotesHref = "/customer-file/quotes";
export const newQuoteHref = (from?: string) => from ? `${quotesHref}/new?from=${encodeURIComponent(from)}` : `${quotesHref}/new`;
export const editQuoteHref = (id: string) => `${quotesHref}/edit?id=${encodeURIComponent(id)}`;
export const viewQuoteHref = (id: string) => `${quotesHref}/view?id=${encodeURIComponent(id)}`;

// Imported sheet + saved records, linked to Customer file sites, newest first.
export function useQuotes(edits: QuoteEditRecord[]): LinkedQuote[] {
  const { sites } = useCustomerData();
  return useMemo(() => sortQuotes(linkQuotes(sites, applyQuoteEdits(QUOTE_DATA.quotes, edits))), [sites, edits]);
}

export function QuoteStatusChip({ status }: { status: string }) {
  const meta = quoteStatus(status);
  return <span className="customer-status-chip" style={{ "--status-color": meta.color } as CSSProperties}><i />{meta.label}</span>;
}

export const money = (value: number | null) => value === null ? "—" : `${formatMoney(value)}₮`;

// 23,707,360 → "23.7 сая₮" for KPI tiles; the exact figure goes in the tile's subtitle/tooltip.
export function compactMoney(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")} сая₮`;
  if (value >= 1_000) return `${Math.round(value / 1_000)} мянга₮`;
  return `${value}₮`;
}

// Today in the viewer's timezone as YYYY-MM-DD (toISOString would give yesterday's date before 8am in Ulaanbaatar).
export function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

// Fields the API accepts, picked from a saved quote (used for quick status/paid changes).
export function quoteBody(quote: LinkedQuote) {
  const { date, company, taxId, domain, subject, amount, sentBy, status, paid, note, document } = quote;
  return { id: quote.id, date, company, taxId, domain, subject, amount, sentBy, status, paid, note, document };
}
