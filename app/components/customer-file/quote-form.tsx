"use client";

import { ArrowLeft, Building2, LoaderCircle, Lock, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DEFAULT_LINES,
  DEFAULT_PREPARER,
  QUOTE_CONDITIONS,
  QUOTE_STATUSES,
  formatMoney,
  nextQuoteNumber,
  normalizeQuoteDomain,
  parseQuoteInput,
  quoteTotals,
  withoutVat,
  type LinkedQuote,
  type QuoteDocument,
  type QuoteEditRecord,
  type QuoteFormErrors,
  type QuotePreparer,
  type QuoteStatus,
} from "../../lib/customer-quotes";
import QuoteDocumentView from "./quote-document";
import { EditUnlock, lockEditing } from "./site-form";
import { CustomerFileShell, useCustomerData } from "./shared";
import { QuoteStatusChip, money, quotesHref, todayIso, useQuotes, viewQuoteHref } from "./quotes-shared";

type FormLine = { items: string; condition: string; price: string };
type FormState = {
  date: string; company: string; taxId: string; domain: string; subject: string; sentBy: string; status: QuoteStatus; paid: boolean; note: string;
  withDocument: boolean; generalInfo: string; lines: FormLine[]; discount: string; preparer: Record<keyof QuotePreparer, string>; amount: string;
};

// Remembered per browser so the next quote starts with the same sender and contact block.
const STORAGE_KEY = "customer-quotes:last-sender";

const toFormLines = (document: QuoteDocument | null) => (document?.lines.length ? document.lines : DEFAULT_LINES).map(line => ({ items: line.items.join("\n"), condition: line.condition ?? "", price: line.price === null ? "" : formatMoney(line.price) }));
const toFormPreparer = (preparer: QuotePreparer) => ({ name: preparer.name ?? "", title: preparer.title ?? "", phone: preparer.phone ?? "", email: preparer.email ?? "" });
const digits = (value: string) => value.replace(/[^\d]/g, "");
// Shows thousands separators while typing a price.
const groupDigits = (value: string) => { const plain = digits(value); return plain ? formatMoney(Number(plain)) : ""; };
const priceOf = (value: string) => digits(value) ? Number(digits(value)) : null;

function initialState(quote: LinkedQuote | null, source: LinkedQuote | null): FormState {
  const base = quote ?? source;
  return {
    date: quote?.date ?? todayIso(),
    company: base?.company ?? "", taxId: base?.taxId ?? "", domain: base?.domain ?? "", subject: base?.subject ?? "", sentBy: base?.sentBy ?? "",
    status: quote?.status ?? "waiting", paid: quote?.paid ?? false, note: quote?.note ?? "",
    // An imported quote has only a list amount; its printable document is optional and added on request.
    withDocument: quote ? Boolean(quote.document) : true,
    generalInfo: base?.document?.generalInfo ?? "", lines: toFormLines(base?.document ?? null), discount: base?.document?.discount ? String(base.document.discount) : "",
    preparer: toFormPreparer(base?.document?.preparer ?? DEFAULT_PREPARER),
    amount: quote?.amount !== null && quote?.amount !== undefined ? formatMoney(quote.amount) : "",
  };
}

function toBody(id: string | null, form: FormState) {
  return {
    id: id ?? undefined, date: form.date, company: form.company, taxId: form.taxId, domain: form.domain, subject: form.subject, sentBy: form.sentBy,
    status: form.status, paid: form.status === "approved" && form.paid, note: form.note,
    amount: form.withDocument ? null : priceOf(form.amount),
    document: form.withDocument ? {
      generalInfo: form.generalInfo, discount: form.discount, preparer: form.preparer,
      lines: form.lines.map(line => ({ items: line.items.split("\n"), condition: line.condition, price: priceOf(line.price) })),
    } : null,
  };
}

function Field({ label, required, error, hint, wide, children }: { label: string; required?: boolean; error?: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return <label className={`customer-field${wide ? " wide" : ""}${error ? " invalid" : ""}`}>
    <span className="customer-field-label">{label}{required && <b aria-hidden="true">*</b>}</span>
    {children}
    {error ? <small className="customer-field-error" role="alert">{error}</small> : hint ? <small>{hint}</small> : null}
  </label>;
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="customer-form-section customer-quote-section">
    <header><h2>{title}</h2><p>{description}</p></header>
    <div className="customer-form-grid">{children}</div>
  </section>;
}

export default function CustomerQuoteForm({ mode, edits }: { mode: "new" | "edit"; edits: QuoteEditRecord[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const quotes = useQuotes(edits);
  const { sites, editsAvailable, editLocked, passcodeLock, passcodeMissing } = useCustomerData();
  const id = mode === "edit" ? searchParams.get("id") : null;
  const original = id ? quotes.find(quote => quote.id === id) ?? null : null;
  const source = mode === "new" ? quotes.find(quote => quote.id === searchParams.get("from")) ?? null : null;

  const startState = useMemo(() => initialState(original, source), [original, source]);
  // `initial` is what "unchanged" means: the start state plus the remembered sender/today's date applied after mount.
  const [initial, setInitial] = useState<FormState>(startState);
  const [form, setForm] = useState<FormState>(startState);
  const [errors, setErrors] = useState<QuoteFormErrors>({});
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  // A new quote takes today's date in the viewer's timezone (the server may be in UTC) and, unless copied from another
  // quote, the sender used last time in this browser. Both are read after mount to keep hydration stable.
  useEffect(() => {
    if (mode !== "new") return;
    let last: { sentBy?: string; preparer?: FormState["preparer"] } | null = null;
    if (!source) {
      try { last = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null"); } catch { /* storage unavailable: keep the defaults */ }
    }
    const apply = (current: FormState): FormState => ({ ...current, date: todayIso(), sentBy: last?.sentBy ?? current.sentBy, preparer: last?.preparer ? { ...current.preparer, ...last.preparer } : current.preparer });
    // Syncing from browser-only state after hydration is what this effect is for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInitial(apply);
    setForm(apply);
  }, [mode, source]);

  useEffect(() => {
    if (!dirty || saving) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saving]);

  const suggestions = useMemo(() => {
    const companies = new Map<string, { taxId: string | null; domain: string | null }>();
    for (const quote of quotes) if (!companies.has(quote.company)) companies.set(quote.company, { taxId: quote.taxId, domain: quote.domain });
    for (const site of sites) if (site.company) companies.set(site.company, { taxId: site.taxId ?? companies.get(site.company)?.taxId ?? null, domain: site.domain ?? companies.get(site.company)?.domain ?? null });
    const domains = new Map<string, { company: string; taxId: string | null }>();
    for (const quote of quotes) if (quote.domain) domains.set(quote.domain, { company: quote.company, taxId: quote.taxId });
    for (const site of sites) if (site.domain) domains.set(normalizeQuoteDomain(site.domain), { company: site.company, taxId: site.taxId });
    return {
      companies, domains,
      senders: [...new Set(quotes.map(quote => quote.sentBy).filter((name): name is string => Boolean(name)))].sort(),
      subjects: [...new Set(quotes.map(quote => quote.subject).filter((subject): subject is string => Boolean(subject)))].sort(),
    };
  }, [quotes, sites]);

  const update = (patch: Partial<FormState>) => { setForm(current => ({ ...current, ...patch })); setErrors({}); };
  // Picking a known company or site fills the other organisation fields that are still empty.
  const pickCompany = (company: string) => {
    const known = suggestions.companies.get(company);
    update({ company, ...(known && !form.taxId && known.taxId ? { taxId: known.taxId } : {}), ...(known && !form.domain && known.domain ? { domain: normalizeQuoteDomain(known.domain) } : {}) });
  };
  const pickDomain = (domain: string) => {
    const known = suggestions.domains.get(normalizeQuoteDomain(domain));
    update({ domain, ...(known && !form.company ? { company: known.company } : {}), ...(known && !form.taxId && known.taxId ? { taxId: known.taxId } : {}) });
  };
  const updateLine = (index: number, patch: Partial<FormLine>) => update({ lines: form.lines.map((line, position) => position === index ? { ...line, ...patch } : line) });
  const updatePreparer = (patch: Partial<FormState["preparer"]>) => update({ preparer: { ...form.preparer, ...patch } });

  const number = original ? original.number : form.date ? nextQuoteNumber(quotes, form.date) : null;
  const body = toBody(original?.id ?? null, form);
  const previewDocument: QuoteDocument | null = body.document ? {
    generalInfo: form.generalInfo.trim() || null,
    discount: Number(digits(form.discount)) || null,
    preparer: { name: form.preparer.name || null, title: form.preparer.title || null, phone: form.preparer.phone || null, email: form.preparer.email || null },
    lines: body.document.lines.map(line => ({ items: line.items.map(item => item.trim()).filter(Boolean), condition: line.condition || null, price: line.price })).filter(line => line.items.length),
  } : null;
  const totals = previewDocument ? quoteTotals(previewDocument) : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const local = parseQuoteInput(body);
    if (!local.ok) { setErrors(local.errors); return; }
    setSaving(true);
    const response = await fetch("/api/customer-quotes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    if (!response?.ok) {
      setSaving(false);
      setErrors(result?.errors ?? { form: result?.error ?? "Хадгалж чадсангүй. Дахин оролдоно уу." });
      if (result?.locked) router.refresh();
      return;
    }
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ sentBy: form.sentBy, preparer: form.preparer })); } catch { /* not critical */ }
    // Navigating re-renders the server page, which reloads the saved quotes from the store.
    router.push(form.withDocument ? `${viewQuoteHref(result.id)}&saved=1` : `${quotesHref}?saved=${encodeURIComponent(result.id)}`);
  }

  if (mode === "edit" && !original) {
    return <CustomerFileShell page="quotes" variant="form" title="Үнийн санал олдсонгүй" description="Холбоос хуучирсан эсвэл санал устгагдсан байж магадгүй.">
      <Link className="customer-form-back" href={quotesHref}><ArrowLeft size={15} />Үнийн санал руу буцах</Link>
    </CustomerFileShell>;
  }

  const title = mode === "new" ? "Шинэ үнийн санал" : `${original!.number ?? original!.company} засах`;
  const description = mode === "new" ? source ? `${source.number} саналаас хуулж шинэ дугаартай санал үүсгэх` : "Дугаар автоматаар өгөгдөнө · хадгалсны дараа хэвлэх, PDF татах боломжтой" : "Өөрчлөлт хүснэгтийн импортыг дарж хадгалагдана";

  return <CustomerFileShell page="quotes" variant="form" title={title} description={description}>
    {editLocked ? <EditUnlock /> : <>
    {!editsAvailable && <p className="customer-form-banner" role="alert">{passcodeMissing ? "Засварлах passcode тохируулаагүй байна (Vercel-д CUSTOMER_FILE_EDIT_PASSCODE). Өөрчлөлтийг хадгалах боломжгүй." : "Өгөгдлийн сан холбогдоогүй байна. Өөрчлөлтийг хадгалах боломжгүй."}</p>}
    <form className="customer-form customer-quote-form" onSubmit={event => void submit(event)} noValidate>
      <div className="customer-form-main">
        <Section title="Үндсэн мэдээлэл" description="Дугаар өмнөх саналын дараагийн дугаараар автоматаар өгөгдөнө">
          <Field label="Үнийн саналын дугаар" hint={mode === "new" ? "Хадгалах үед баталгаажна" : undefined}>
            <output className="customer-quote-number-preview">{number ?? "Дугааргүй"}</output>
          </Field>
          <Field label="Огноо" required error={errors.date}>
            <input type="date" value={form.date} onChange={event => update({ date: event.target.value })} />
          </Field>
          <Field label="Илгээсэн" hint="Жагсаалтын «Sent by» багана">
            <input list="customer-quote-senders" value={form.sentBy} onChange={event => update({ sentBy: event.target.value })} placeholder="Boloroo" />
          </Field>
          <Field label="Төлөв">
            <div className="customer-status-picker" role="radiogroup" aria-label="Төлөв">{QUOTE_STATUSES.map(item => <button type="button" role="radio" key={item.key} aria-checked={form.status === item.key} style={{ "--status-color": item.color } as React.CSSProperties} onClick={() => update({ status: item.key })}><i />{item.label}</button>)}</div>
          </Field>
          {form.status === "approved" && <Field label="Төлбөр" wide>
            <button type="button" role="switch" aria-checked={form.paid} className="customer-switch" onClick={() => update({ paid: !form.paid })}><i />{form.paid ? "Төлбөр орсон" : "Төлбөр ороогүй"}</button>
          </Field>}
        </Section>

        <Section title="Байгууллага" description="Customer file-д бүртгэлтэй байгууллага, сайтыг сонгоход бусад талбар бөглөгдөнө">
          <Field label="Байгууллагын нэр" required error={errors.company} wide>
            <input list="customer-quote-companies" value={form.company} onChange={event => pickCompany(event.target.value)} placeholder="ЖИШЭЭ ХХК" autoFocus={mode === "new" && !source} />
          </Field>
          <Field label="Регистр" error={errors.taxId}>
            <input value={form.taxId} onChange={event => update({ taxId: event.target.value })} inputMode="numeric" placeholder="1234567" />
          </Field>
          <Field label="Вэбсайт" error={errors.domain}>
            <input list="customer-quote-domains" value={form.domain} onChange={event => pickDomain(event.target.value)} placeholder="shop.mn" spellCheck={false} autoComplete="off" />
          </Field>
        </Section>

        <Section title="Үнийн санал" description="Нэг үнэтэй хэд хэдэн үйлчилгээг нэг мөрөнд бичвэл баримт дээр нэгтгэж харуулна. Үнийг НӨАТ-тайгаар оруулна">
          <Field label="Ажлын товч нэр" hint="Жагсаалтад харагдана · жишээ: Toki холболт, Сургалт" wide>
            <input list="customer-quote-subjects" value={form.subject} onChange={event => update({ subject: event.target.value })} placeholder="Toki холболт" />
          </Field>
          {form.withDocument ? <>
            <Field label="Ерөнхий мэдээлэл" wide>
              <textarea rows={3} value={form.generalInfo} onChange={event => update({ generalInfo: event.target.value })} placeholder="Ажлын хамрах хүрээ, хугацаа, нөхцөл…" />
            </Field>
            <div className="customer-quote-lines-editor wide" role="group" aria-label="Бүтээгдэхүүн, үйлчилгээ">
              {form.lines.map((line, index) => <div className="customer-quote-line" key={index}>
                <span className="customer-quote-line-index">{index + 1}</span>
                <label className="customer-field customer-quote-line-items"><span className="customer-field-label">Бүтээгдэхүүн, үйлчилгээ <small>(мөр бүрт нэг)</small></span>
                  <textarea rows={Math.max(2, line.items.split("\n").length)} value={line.items} onChange={event => updateLine(index, { items: event.target.value })} placeholder="Front-end development" />
                </label>
                <label className="customer-field"><span className="customer-field-label">Нөхцөл</span>
                  <input list="customer-quote-conditions" value={line.condition} onChange={event => updateLine(index, { condition: event.target.value })} placeholder="Нэг удаа" />
                </label>
                <label className="customer-field"><span className="customer-field-label">НӨАТ-тай үнэ (₮)</span>
                  <input inputMode="numeric" value={line.price} onChange={event => updateLine(index, { price: groupDigits(event.target.value) })} placeholder="0" />
                  <small>НӨАТ-гүй: {priceOf(line.price) !== null ? money(withoutVat(priceOf(line.price))) : "—"}</small>
                </label>
                <button type="button" className="icon-button customer-quote-line-remove" disabled={form.lines.length === 1} onClick={() => update({ lines: form.lines.filter((_, position) => position !== index) })} aria-label={`${index + 1}-р мөрийг хасах`} title="Мөр хасах"><Trash2 size={15} /></button>
              </div>)}
              <button type="button" className="customer-button ghost customer-quote-add-line" disabled={form.lines.length >= 30} onClick={() => update({ lines: [...form.lines, { items: "", condition: "Нэг удаа", price: "" }] })}><Plus size={14} />Мөр нэмэх</button>
              {errors.lines && <small className="customer-field-error" role="alert">{errors.lines}</small>}
            </div>
            <Field label="Хөнгөлөлт (%)" error={errors.discount} hint="Хоосон бол хөнгөлөлтгүй">
              <input inputMode="numeric" value={form.discount} onChange={event => update({ discount: digits(event.target.value).slice(0, 3) })} placeholder="0" />
            </Field>
            <div className="customer-quote-totals" aria-live="polite">
              {totals && totals.discountAmount > 0 && <><span>Нийт</span><b>{money(totals.subtotal)}</b><span>Хөнгөлөлт {form.discount}%</span><b>−{formatMoney(totals.discountAmount)}₮</b></>}
              <span>{totals && totals.discountAmount > 0 ? "Санал болгож буй дүн" : "Нийт (НӨАТ-тай)"}</span><strong>{totals?.hasPrice ? money(totals.total) : "—"}</strong>
            </div>
          </> : <>
            <Field label="Дүн (₮)" error={errors.amount} hint="Хүснэгтэд бүртгэгдсэн дүн">
              <input inputMode="numeric" value={form.amount} onChange={event => update({ amount: groupDigits(event.target.value) })} placeholder="0" />
            </Field>
            <div className="customer-quote-add-document">
              <p>Энэ санал хүснэгтээс импортлогдсон тул хэвлэх баримтгүй.</p>
              <button type="button" className="customer-button ghost" onClick={() => update({ withDocument: true, lines: [{ items: form.subject || "", condition: "Нэг удаа", price: priceOf(form.amount) ? formatMoney(priceOf(form.amount)!) : "" }] })}><Plus size={14} />Баримт нэмэх</button>
            </div>
          </>}
        </Section>

        {form.withDocument && <Section title="Үнийн санал гаргасан" description="Баримтын толгойд харагдана · энэ хөтөч дараагийн санал дээр сануулна">
          <Field label="Нэр"><input value={form.preparer.name} onChange={event => updatePreparer({ name: event.target.value })} placeholder="Б. Болорцэцэг" /></Field>
          <Field label="Албан тушаал"><input value={form.preparer.title} onChange={event => updatePreparer({ title: event.target.value })} placeholder="Борлуулалтын менежер" /></Field>
          <Field label="Утас"><input value={form.preparer.phone} onChange={event => updatePreparer({ phone: event.target.value })} inputMode="tel" /></Field>
          <Field label="Имэйл" error={errors.email}><input type="email" value={form.preparer.email} onChange={event => updatePreparer({ email: event.target.value })} spellCheck={false} /></Field>
        </Section>}

        <Section title="Тэмдэглэл" description="Дотоод тэмдэглэл · баримт дээр гарахгүй">
          <Field label="Тэмдэглэл" wide><textarea rows={2} value={form.note} onChange={event => update({ note: event.target.value })} placeholder="50% off, 3 хувааж төлнө…" /></Field>
        </Section>
      </div>

      <aside className="customer-quote-preview" aria-label="Баримтыг урьдчилан харах">
        <small>Урьдчилан харах</small>
        {previewDocument ? <div className="customer-quote-preview-page"><QuoteDocumentView quote={{ number, date: form.date || null, company: form.company, taxId: form.taxId || null, domain: normalizeQuoteDomain(form.domain) || null, document: previewDocument }} /></div>
          : <div className="customer-quote-preview-empty"><Building2 size={20} /><b>{form.company || "Байгууллага"}</b><span>{number}</span><QuoteStatusChip status={form.status} /><strong>{money(priceOf(form.amount))}</strong></div>}
      </aside>

      <div className="customer-form-bar">
        {errors.form ? <span className="customer-field-error" role="alert">{errors.form}</span> : Object.keys(errors).length ? <span className="customer-field-error" role="alert">Улаанаар тэмдэглэсэн талбарыг засна уу</span> : <span>{dirty ? "Хадгалаагүй өөрчлөлт байна" : mode === "new" ? "Заавал бөглөх: огноо, байгууллага, үйлчилгээ" : "Өөрчлөлт алга"}</span>}
        <div>
          {passcodeLock && <button type="button" className="customer-button ghost customer-lock-button" onClick={() => void lockEditing(router)} title="Энэ хөтөч дээр засварлах эрхийг хаах"><Lock size={14} />Түгжих</button>}
          <Link href={quotesHref} className="customer-button ghost">Цуцлах</Link>
          <button type="submit" className="customer-button primary" disabled={saving || !editsAvailable || (mode === "edit" && !dirty)}>{saving ? <><LoaderCircle className="spin" size={15} />Хадгалж байна</> : mode === "new" ? "Хадгалах" : "Өөрчлөлт хадгалах"}</button>
        </div>
      </div>

      <datalist id="customer-quote-senders">{suggestions.senders.map(value => <option key={value} value={value} />)}</datalist>
      <datalist id="customer-quote-companies">{[...suggestions.companies.keys()].map(value => <option key={value} value={value} />)}</datalist>
      <datalist id="customer-quote-domains">{[...suggestions.domains.entries()].map(([domain, info]) => <option key={domain} value={domain}>{info.company}</option>)}</datalist>
      <datalist id="customer-quote-subjects">{suggestions.subjects.map(value => <option key={value} value={value} />)}</datalist>
      <datalist id="customer-quote-conditions">{QUOTE_CONDITIONS.map(value => <option key={value} value={value} />)}</datalist>
    </form>
    </>}
  </CustomerFileShell>;
}
