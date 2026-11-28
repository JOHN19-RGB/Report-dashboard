// Үнийн санал (price quotes): the imported 2026 quote list plus quotes created or edited in the dashboard.
// Kept free of runtime imports so tests can load it on its own (see tests/customer-quotes.test.mjs).
import type { CustomerSite } from "./customer-file";

export type QuoteStatus = "waiting" | "approved" | "declined";

export const QUOTE_STATUSES: Array<{ key: QuoteStatus; label: string; color: string }> = [
  { key: "waiting", label: "Хүлээгдэж буй", color: "#f0a820" },
  { key: "approved", label: "Батлагдсан", color: "#1fa978" },
  { key: "declined", label: "Татгалзсан", color: "#ff6b4a" },
];

export const quoteStatus = (key: string) => QUOTE_STATUSES.find(status => status.key === key) ?? QUOTE_STATUSES[0];

export const VAT_RATE = 0.1;
export const QUOTE_CONDITIONS = ["Нэг удаа", "Сар бүр", "Улирал бүр", "Жил бүр"];

// One priced row of the quote document. Several products/services can share one condition and price, which the
// document shows as merged cells (the template prices Front-end, Back-end and QA together). `price` includes VAT, as
// the template's НӨАТ-ТАЙ ҮНЭ column does.
export type QuoteLine = { items: string[]; condition: string | null; price: number | null };
export type QuotePreparer = { name: string | null; title: string | null; phone: string | null; email: string | null };
export type QuoteDocument = { generalInfo: string | null; lines: QuoteLine[]; discount: number | null; preparer: QuotePreparer };

export type QuoteFields = {
  number: string | null;
  date: string | null;
  company: string;
  taxId: string | null;
  domain: string | null;
  subject: string | null;
  amount: number | null;
  sentBy: string | null;
  status: QuoteStatus;
  paid: boolean;
  note: string | null;
  document: QuoteDocument | null;
};
export type CustomerQuote = QuoteFields & { id: string };
/** Everything the printed/downloaded quote shows. */
export type QuoteSheet = { number: string | null; date: string | null; company: string; taxId: string | null; domain: string | null; document: QuoteDocument };
export type CustomerQuoteData = { source: string; importedAt: string; quotes: CustomerQuote[] };

export type QuoteEditPayload = { isNew: boolean; quote: QuoteFields };
export type QuoteEditRecord = { id: string; payload: QuoteEditPayload; updatedAt: string; updatedBy: string | null };
export type EditedQuote = CustomerQuote & { edit: { isNew: boolean; updatedAt: string; updatedBy: string | null } | null };
export type LinkedQuote = EditedQuote & { site: CustomerSite | null };

// Seller block printed at the top right of every quote.
export const CODY_COMPANY_LINES = ["КОДИ ХХК", "Ай Си Товер -10 давхар 1001 тоот", "Сүхбаатар дүүрэг, 1-р хороо", "Парисын гудамж 42", "Монгол Улс, Улаанбаатар, 14230", "Утас: +976 7777-8977"];

export const DEFAULT_PREPARER: QuotePreparer = { name: "Б. Болорцэцэг", title: "Борлуулалтын менежер", phone: "89778975", email: "Bolortsetseg.b@cody.mn" };
export const DEFAULT_LINES: QuoteLine[] = [{ items: ["Front-end development", "Back-end development", "QA тест"], condition: "Нэг удаа", price: null }];

// Saved records replace the imported row with the same id; records for new quotes are appended.
export function applyQuoteEdits(base: CustomerQuote[], edits: QuoteEditRecord[]): EditedQuote[] {
  const byId = new Map(edits.map(edit => [edit.id, edit]));
  const merged: EditedQuote[] = base.map(quote => {
    const edit = byId.get(quote.id);
    return edit ? { ...edit.payload.quote, id: quote.id, number: quote.number ?? edit.payload.quote.number, edit: { isNew: false, updatedAt: edit.updatedAt, updatedBy: edit.updatedBy } } : { ...quote, edit: null };
  });
  const known = new Set(base.map(quote => quote.id));
  for (const edit of edits) {
    if (!known.has(edit.id)) merged.push({ ...edit.payload.quote, id: edit.id, edit: { isNew: true, updatedAt: edit.updatedAt, updatedBy: edit.updatedBy } });
  }
  return merged;
}

export const normalizeQuoteDomain = (value: string | null) => (value ?? "").trim().toLowerCase().replace(/,/g, ".").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
const companyKey = (value: string | null) => (value ?? "").trim().toLocaleLowerCase("mn-MN").replace(/\s+/g, " ");

// Linked by domain (also the *.cody.mn preview domain Site info sometimes keeps), then by a company name only one site has.
export function linkQuotes(sites: CustomerSite[], quotes: EditedQuote[]): LinkedQuote[] {
  const exact = new Map<string, CustomerSite>();
  const preview = new Map<string, CustomerSite>();
  const byCompany = new Map<string, CustomerSite | null>();
  for (const site of sites) {
    if (site.domain) {
      const key = normalizeQuoteDomain(site.domain);
      exact.set(key, site);
      preview.set(key.replace(/\.cody\.mn$/, ".mn"), site);
    }
    const name = companyKey(site.company);
    if (name) byCompany.set(name, byCompany.has(name) ? null : site);
  }
  return quotes.map(quote => {
    const key = normalizeQuoteDomain(quote.domain);
    return { ...quote, site: (key && (exact.get(key) ?? preview.get(key))) || byCompany.get(companyKey(quote.company)) || null };
  });
}

// CC26-01, CC26-02 … : "CC" + two-digit year of the quote date + running number. New quotes continue after the highest
// number used that year (gaps in the sheet are left alone), and a new year starts again at 01.
export const quotePrefix = (date: string) => `CC${date.slice(2, 4)}-`;
export function nextQuoteNumber(quotes: Array<{ number: string | null }>, date: string) {
  const prefix = quotePrefix(date);
  const highest = quotes.reduce((max, quote) => {
    if (!quote.number?.startsWith(prefix)) return max;
    const value = Number(quote.number.slice(prefix.length));
    return Number.isInteger(value) && value > max ? value : max;
  }, 0);
  return `${prefix}${String(highest + 1).padStart(2, "0")}`;
}

/** The VAT-free part of a VAT-inclusive price (shown as a hint in the form). */
export const withoutVat = (price: number | null) => price === null ? null : Math.round(price / (1 + VAT_RATE));

// НИЙТ is the sum of the VAT-inclusive prices; with a discount the document adds "Хөнгөлөлтийн хувь" and
// "Санал болгож буй дүн" (the amount after the discount), which is what the list records as the quote's amount.
export function quoteTotals(document: QuoteDocument) {
  const priced = document.lines.filter(line => line.price !== null);
  const subtotal = priced.reduce((sum, line) => sum + line.price!, 0);
  const discountAmount = document.discount ? Math.round(subtotal * document.discount / 100) : 0;
  return { hasPrice: priced.length > 0, subtotal, discountAmount, total: subtotal - discountAmount };
}

// Formatted by hand: Node and browsers ship different locale data, and Intl output caused hydration mismatches.
export function formatMoney(value: number | null) {
  if (value === null) return "—";
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

// What the printed/downloaded quote shows. Quotes imported from the list have no saved document, so one is built from
// the list row: the work as the single service, the list amount as its price, the sender as the preparer.
export function quoteSheet(quote: CustomerQuote): QuoteSheet {
  const document: QuoteDocument = quote.document ?? {
    generalInfo: null,
    discount: null,
    preparer: { name: quote.sentBy, title: null, phone: null, email: null },
    lines: [{ items: [quote.subject ?? "Үйлчилгээ"], condition: "Нэг удаа", price: quote.amount }],
  };
  return { number: quote.number, date: quote.date, company: quote.company, taxId: quote.taxId, domain: quote.domain, document };
}

// The sheet template writes dates as M/D/YYYY (9/18/2026).
export function formatQuoteDate(value: string | null) {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${Number(match[2])}/${Number(match[3])}/${match[1]}` : "";
}

export const quoteFileName = (quote: { number: string | null; company: string }, extension: string) =>
  `${[quote.number, "Үнийн санал", quote.company].filter(Boolean).join(" ").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim()}.${extension}`;

export const quoteMonth = (quote: { date: string | null }) => quote.date?.slice(0, 7) ?? null;
export function monthLabel(month: string | null) {
  if (!month) return "Огноогүй";
  const [year, value] = month.split("-");
  return `${year} оны ${Number(value)}-р сар`;
}

export type QuoteFilters = { search: string; status: string; sentBy: string; month: string; paid: string };
export const EMPTY_QUOTE_FILTERS: QuoteFilters = { search: "", status: "all", sentBy: "all", month: "all", paid: "all" };

export function filterQuotes<T extends LinkedQuote>(quotes: T[], filters: QuoteFilters): T[] {
  const words = filters.search.toLocaleLowerCase("mn-MN").split(/\s+/).filter(Boolean);
  return quotes.filter(quote => {
    if (filters.status !== "all" && quote.status !== filters.status) return false;
    if (filters.sentBy !== "all" && quote.sentBy !== filters.sentBy) return false;
    if (filters.month !== "all" && quoteMonth(quote) !== filters.month) return false;
    if (filters.paid === "paid" && !quote.paid) return false;
    if (filters.paid === "unpaid" && (quote.paid || quote.status !== "approved")) return false;
    if (!words.length) return true;
    const haystack = [quote.number, quote.company, quote.domain, quote.subject, quote.note, quote.sentBy, quote.taxId, quote.site?.specialist, ...(quote.document?.lines.flatMap(line => line.items) ?? [])]
      .filter(Boolean).join(" ").toLocaleLowerCase("mn-MN");
    return words.every(word => haystack.includes(word));
  });
}

// Newest first: by date, then by number so same-day quotes keep their order.
export function sortQuotes<T extends CustomerQuote>(quotes: T[]): T[] {
  return [...quotes].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || (b.number ?? "").localeCompare(a.number ?? "", undefined, { numeric: true }));
}

export function groupQuotesByMonth<T extends CustomerQuote>(quotes: T[]) {
  const groups: Array<{ month: string | null; quotes: T[]; amount: number }> = [];
  for (const quote of quotes) {
    const month = quoteMonth(quote);
    let group = groups.at(-1);
    if (!group || group.month !== month) groups.push(group = { month, quotes: [], amount: 0 });
    group.quotes.push(quote);
    // Declined quotes stay listed but don't count toward the month's total.
    if (quote.status !== "declined") group.amount += quote.amount ?? 0;
  }
  return groups;
}

export function quoteStats(quotes: CustomerQuote[]) {
  const sum = (list: CustomerQuote[]) => list.reduce((total, quote) => total + (quote.amount ?? 0), 0);
  const by = (status: QuoteStatus) => quotes.filter(quote => quote.status === status);
  const approved = by("approved"), waiting = by("waiting"), declined = by("declined");
  const decided = approved.length + declined.length;
  return {
    count: quotes.length, amount: sum(quotes),
    approved: { count: approved.length, amount: sum(approved), paid: approved.filter(quote => quote.paid).length, paidAmount: sum(approved.filter(quote => quote.paid)) },
    waiting: { count: waiting.length, amount: sum(waiting) },
    declined: { count: declined.length, amount: sum(declined) },
    approvalRate: decided ? Math.round(approved.length / decided * 100) : 0,
  };
}

const CSV_COLUMNS: Array<[string, (quote: LinkedQuote) => string | number | boolean | null]> = [
  ["Number", quote => quote.number], ["Date", quote => quote.date], ["Company", quote => quote.company], ["Регистр", quote => quote.taxId],
  ["Site", quote => quote.domain], ["Ажил", quote => quote.subject], ["Amount", quote => quote.amount], ["Sent by", quote => quote.sentBy],
  ["Status", quote => quoteStatus(quote.status).label], ["Paid", quote => quote.paid ? "done" : ""], ["Note", quote => quote.note],
];

export function quotesCsv(quotes: LinkedQuote[]) {
  const escape = (value: string | number | boolean | null) => {
    const text = value === null ? "" : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [CSV_COLUMNS.map(([label]) => label), ...quotes.map(quote => CSV_COLUMNS.map(([, read]) => read(quote)))].map(row => row.map(escape).join(",")).join("\n");
}

export type QuoteFormErrors = Partial<Record<"company" | "date" | "domain" | "taxId" | "lines" | "discount" | "amount" | "email" | "form", string>>;
export type QuoteInput = Omit<QuoteFields, "number">;

const text = (value: unknown, max: number) => typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
const multiline = (value: unknown, max: number) => typeof value === "string" && value.trim() ? value.replace(/\r\n/g, "\n").trim().slice(0, max) : null;
const wholeNumber = (value: unknown) => {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(String(value).replace(/[\s,₮]/g, ""));
  return Number.isFinite(number) && number >= 0 && number <= 1e12 ? Math.round(number) : NaN;
};

// Shared by the form (instant feedback) and the API (the source of truth). The amount is always the document's total
// when the document has a price, so the list and the printed quote can't disagree.
export function parseQuoteInput(body: unknown): { ok: true; value: QuoteInput } | { ok: false; errors: QuoteFormErrors } {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const errors: QuoteFormErrors = {};

  const company = text(input.company, 200);
  if (!company) errors.company = "Байгууллагын нэр оруулна уу.";
  const date = typeof input.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.date) && !Number.isNaN(Date.parse(input.date)) ? input.date : null;
  if (!date) errors.date = "Огноо сонгоно уу.";
  const domain = normalizeQuoteDomain(text(input.domain, 120)) || null;
  if (domain && !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(domain)) errors.domain = "Вэбсайтын хаяг буруу байна (жишээ: shop.mn).";
  const taxId = text(input.taxId, 20);
  if (taxId && !/^[0-9A-Za-zА-Яа-яЁёӨөҮү]+$/.test(taxId)) errors.taxId = "Регистр зөвхөн үсэг, тооноос бүрдэнэ.";
  const status = QUOTE_STATUSES.some(item => item.key === input.status) ? input.status as QuoteStatus : "waiting";

  let document: QuoteDocument | null = null;
  if (input.document && typeof input.document === "object") {
    const raw = input.document as Record<string, unknown>;
    const lines = (Array.isArray(raw.lines) ? raw.lines : []).slice(0, 30).map(line => {
      const value = (line && typeof line === "object" ? line : {}) as Record<string, unknown>;
      const items = (Array.isArray(value.items) ? value.items : typeof value.items === "string" ? value.items.split("\n") : [])
        .map(item => text(item, 200)).filter((item): item is string => Boolean(item)).slice(0, 30);
      return { items, condition: text(value.condition, 60), price: wholeNumber(value.price) };
    }).filter(line => line.items.length || line.price !== null);
    if (!lines.length) errors.lines = "Дор хаяж нэг бүтээгдэхүүн, үйлчилгээ нэмнэ үү.";
    else if (lines.some(line => !line.items.length)) errors.lines = "Үнэтэй мөр бүрт бүтээгдэхүүн, үйлчилгээний нэр бичнэ үү.";
    else if (lines.some(line => Number.isNaN(line.price))) errors.lines = "Үнэ зөвхөн эерэг тоо байна.";
    const discount = wholeNumber(raw.discount);
    if (Number.isNaN(discount) || (discount !== null && discount > 100)) errors.discount = "Хөнгөлөлт 0–100% хооронд байна.";
    const preparer = (raw.preparer && typeof raw.preparer === "object" ? raw.preparer : {}) as Record<string, unknown>;
    const email = text(preparer.email, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Имэйл хаяг буруу байна.";
    document = {
      generalInfo: multiline(raw.generalInfo, 2000),
      lines: lines as QuoteLine[],
      discount: discount || null,
      preparer: { name: text(preparer.name, 120), title: text(preparer.title, 120), phone: text(preparer.phone, 60), email },
    };
  }

  let amount = wholeNumber(input.amount);
  if (document && quoteTotals(document).hasPrice) amount = quoteTotals(document).total;
  if (Number.isNaN(amount)) errors.amount = "Дүн зөвхөн эерэг тоо байна.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      date, company: company!, taxId, domain, subject: text(input.subject, 200), amount, sentBy: text(input.sentBy, 80),
      status, paid: input.paid === true, note: multiline(input.note, 1000), document,
    },
  };
}
