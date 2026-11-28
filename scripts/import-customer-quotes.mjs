// Converts the "2026 Үнийн санал of Cody (List of)" CSV export into app/data/customer-quotes.json.
// Usage: node scripts/import-customer-quotes.mjs "<path to csv>"
// Columns: number, date (M/D/YYYY), company, site (domain), work, amount, sent by, status (Approved/Waiting/decline),
// paid ("done"), note, (empty), extra amount. Placeholder rows that only carry a reserved number, and the "Нийт" total
// row, have no company and are skipped. Quotes created in the dashboard continue the numbering (see nextQuoteNumber).
import { readFile, writeFile } from "node:fs/promises";
import { parseCsv } from "./csv.mjs";

const STATUS = { approved: "approved", waiting: "waiting", decline: "declined", declined: "declined" };

const clean = value => (value ?? "").replace(/\s+/g, " ").trim();
const amount = value => {
  const text = clean(value);
  if (!text) return null;
  if (/^-+$/.test(text)) return 0;
  const number = Number(text.replace(/,/g, ""));
  return Number.isFinite(number) ? Math.round(number) : null;
};
const isoDate = value => {
  const match = clean(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return match ? `${match[3]}-${match[1].padStart(2, "0")}-${match[2].padStart(2, "0")}` : null;
};
// "aurug,mn" → "aurug.mn", "Itstore.mn" → "itstore.mn"
const domain = value => clean(value).toLowerCase().replace(/,/g, ".").replace(/\s+/g, "").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "") || null;
const money = value => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

const source = process.argv[2];
if (!source) throw new Error("CSV path is required");
const [, ...rows] = parseCsv((await readFile(source, "utf8")).replace(/^﻿/, ""));

const quotes = rows.flatMap((row, index) => {
  const company = clean(row[2]);
  if (!company) return [];
  const number = clean(row[0]) || null;
  const extra = amount(row[11]);
  const note = [clean(row[9]), extra ? `(${money(extra)}₮)` : ""].filter(Boolean).join(" ") || null;
  return [{
    id: number ?? `row-${String(index + 1).padStart(2, "0")}`,
    number,
    date: isoDate(row[1]),
    company,
    taxId: null,
    domain: domain(row[3]),
    subject: clean(row[4]) || null,
    amount: amount(row[5]),
    sentBy: clean(row[6]) || null,
    status: STATUS[clean(row[7]).toLowerCase()] ?? "waiting",
    paid: clean(row[8]).toLowerCase() === "done",
    note,
    document: null,
  }];
});

const output = new URL("../app/data/customer-quotes.json", import.meta.url);
await writeFile(output, `${JSON.stringify({ source: source.split("/").at(-1), importedAt: new Date().toISOString().slice(0, 10), quotes })}\n`);
const approved = quotes.filter(quote => quote.status === "approved").reduce((sum, quote) => sum + (quote.amount ?? 0), 0);
console.log(`Wrote ${quotes.length} quotes (approved total ${money(approved)}₮) to ${output.pathname}`);
