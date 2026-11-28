import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../app/lib/customer-quotes.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const {
  EMPTY_QUOTE_FILTERS, applyQuoteEdits, filterQuotes, formatMoney, groupQuotesByMonth, linkQuotes, nextQuoteNumber, parseQuoteInput,
  quoteStats, quoteTotals, quotesCsv, sortQuotes, withoutVat, formatQuoteDate, quoteFileName,
} = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
const { quotes } = JSON.parse(await readFile(new URL("../app/data/customer-quotes.json", import.meta.url), "utf8"));

const quote = overrides => ({ id: "q", number: null, date: "2026-01-01", company: "А ХХК", taxId: null, domain: null, subject: null, amount: null, sentBy: null, status: "waiting", paid: false, note: null, document: null, ...overrides });
const record = (id, fields, isNew = true) => ({ id, payload: { isNew, quote: quote({ number: id, ...fields }) }, updatedAt: "2026-11-03T00:00:00.000Z", updatedBy: null });

test("imported quote list keeps every real row and matches the sheet's approved total", () => {
  assert.equal(quotes.length, 33);
  assert.equal(new Set(quotes.map(item => item.id)).size, quotes.length);
  assert.ok(quotes.every(item => item.company && /^\d{4}-\d{2}-\d{2}$/.test(item.date)));
  // The sheet's "Нийт" row (23,707,360) is the sum of approved quotes.
  assert.equal(quoteStats(quotes).approved.amount, 23_707_360);
  assert.equal(quotes.find(item => item.domain === "haus.mn").id, "row-02");
  assert.ok(quotes.some(item => item.domain === "aurug.mn") && !quotes.some(item => item.domain?.includes(",")));
  assert.equal(quotes.find(item => item.number === "CC26-35").amount, 0);
  assert.equal(quotes.find(item => item.number === "CC26-01").note, "3 хувааж төлнө. (769,880₮)");
});

test("new quotes continue the sheet's numbering per year", () => {
  assert.equal(nextQuoteNumber(quotes, "2026-11-03"), "CC26-36");
  assert.equal(nextQuoteNumber([...quotes, { number: "CC26-36" }], "2026-11-04"), "CC26-37");
  assert.equal(nextQuoteNumber(quotes, "2027-01-05"), "CC27-01");
  assert.equal(nextQuoteNumber([{ number: "CC26-9" }, { number: null }, { number: "CC26-x" }], "2026-02-01"), "CC26-10");
});

test("saved records replace imported rows by id and append new quotes", () => {
  const merged = applyQuoteEdits([quote({ id: "CC26-01", number: "CC26-01", amount: 5 })], [record("CC26-01", { status: "approved", amount: 7 }, false), record("CC26-02", { company: "Б ХХК" })]);
  assert.deepEqual(merged.map(item => [item.id, item.status, item.amount, item.edit?.isNew]), [["CC26-01", "approved", 7, false], ["CC26-02", "waiting", null, true]]);
});

test("totals sum VAT-inclusive prices and apply the discount like the BTF quote", () => {
  assert.equal(withoutVat(880_000), 800_000);
  // CC26-34: 880,000 with 30% off → 616,000 (the amount in the list).
  const document = { generalInfo: null, discount: 30, preparer: {}, lines: [{ items: ["1 удаагийн хөгжүүлэлт"], condition: "Нэг удаа", price: 880_000 }, { items: ["QA"], condition: null, price: null }] };
  assert.deepEqual(quoteTotals(document), { hasPrice: true, subtotal: 880_000, discountAmount: 264_000, total: 616_000 });
  assert.equal(formatMoney(23707360), "23,707,360");
  assert.equal(formatQuoteDate("2026-09-18"), "9/18/2026");
  assert.equal(quoteFileName({ number: "CC26-34", company: "Би ти эф ХХК" }, "pdf"), "CC26-34 Үнийн санал Би ти эф ХХК.pdf");
  assert.equal(quoteFileName({ number: null, company: 'A/B "C"' }, "xlsx"), "Үнийн санал A B C.xlsx");
});

test("parseQuoteInput validates and takes the amount from the document", () => {
  assert.deepEqual(Object.keys(parseQuoteInput({}).errors).sort(), ["company", "date"]);
  assert.match(parseQuoteInput({ company: "А", date: "2026-11-03", domain: "not a site" }).errors.domain, /буруу/);
  assert.match(parseQuoteInput({ company: "А", date: "2026-11-03", document: { lines: [{ items: [], price: 5 }] } }).errors.lines, /нэр/);
  const parsed = parseQuoteInput({ company: " Коди ХХК ", date: "2026-11-03", domain: "https://www.Shop.mn/", amount: 1, status: "bogus", paid: true,
    document: { lines: [{ items: "Front-end\n\nQA", condition: "Нэг удаа", price: "1,000,000" }], discount: "", preparer: { name: "Б. Болорцэцэг", email: "a@cody.mn" } } });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.value.company, "Коди ХХК");
  assert.equal(parsed.value.domain, "shop.mn");
  assert.equal(parsed.value.status, "waiting");
  assert.equal(parsed.value.amount, 1_000_000);
  assert.deepEqual(parsed.value.document.lines, [{ items: ["Front-end", "QA"], condition: "Нэг удаа", price: 1_000_000 }]);
  // Without a document the list amount is kept as entered.
  assert.equal(parseQuoteInput({ company: "А", date: "2026-11-03", amount: "2,000,000" }).value.amount, 2_000_000);
});

test("filters, month groups, linking and CSV", () => {
  const site = { id: "s1", domain: "shop.cody.mn", company: "Шоп ХХК", status: "Active" };
  const list = sortQuotes(linkQuotes([site], applyQuoteEdits([
    quote({ id: "a", number: "CC26-01", date: "2026-01-02", domain: "shop.mn", status: "approved", paid: true, amount: 100, sentBy: "Aminaa" }),
    quote({ id: "b", number: "CC26-02", date: "2026-01-20", company: "Шоп ХХК", status: "approved", amount: 50 }),
    quote({ id: "c", number: "CC26-03", date: "2026-02-01", subject: "Toki холболт", status: "declined", amount: 10 }),
  ], [])));
  assert.deepEqual(list.map(item => item.id), ["c", "b", "a"]);
  assert.equal(list.find(item => item.id === "a").site.id, "s1", "preview domain match");
  assert.equal(list.find(item => item.id === "b").site.id, "s1", "unique company match");
  assert.deepEqual(filterQuotes(list, { ...EMPTY_QUOTE_FILTERS, paid: "unpaid" }).map(item => item.id), ["b"]);
  assert.deepEqual(filterQuotes(list, { ...EMPTY_QUOTE_FILTERS, search: "toki" }).map(item => item.id), ["c"]);
  assert.deepEqual(filterQuotes(list, { ...EMPTY_QUOTE_FILTERS, month: "2026-01", sentBy: "Aminaa" }).map(item => item.id), ["a"]);
  assert.deepEqual(groupQuotesByMonth(list).map(group => [group.month, group.quotes.length, group.amount]), [["2026-02", 1, 0], ["2026-01", 2, 150]]);
  assert.equal(quoteStats(list).approvalRate, 67);
  assert.match(quotesCsv(list).split("\n")[0], /^Number,Date,Company/);
});

test("imported quotes without a document still get a printable sheet from the list row", async () => {
  const { quoteSheet } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
  const sheet = quoteSheet(quotes.find(item => item.number === "CC26-31"));
  assert.deepEqual(sheet.document.lines, [{ items: ["Jackpot"], condition: "Нэг удаа", price: 2_742_000 }]);
  assert.equal(sheet.document.preparer.name, "Aminaa");
  assert.equal(quoteTotals(sheet.document).total, 2_742_000);
  const saved = quote({ document: { generalInfo: "x", discount: null, preparer: {}, lines: [] } });
  assert.equal(quoteSheet(saved).document, saved.document);
});
