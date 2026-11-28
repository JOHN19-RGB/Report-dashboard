"use client";

import { Ban, CalendarDays, Check, CheckCircle2, ChevronRight, Copy, Download, ExternalLink, FileText, Hourglass, LoaderCircle, Pencil, Plus, Printer, Search, Trash2, Undo2, UserRound, Wallet, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  QUOTE_STATUSES,
  filterQuotes,
  formatMoney,
  groupQuotesByMonth,
  monthLabel,
  nextQuoteNumber,
  quoteMonth,
  quoteStats,
  quoteSheet,
  quoteTotals,
  quotesCsv,
  type LinkedQuote,
  type QuoteEditRecord,
  type QuoteFilters,
  type QuoteStatus,
} from "../../lib/customer-quotes";
import QuoteDownloads from "./quote-downloads";
import { CustomerFileShell, SelectFilter, StatusChip, formatDate, initials, percent, sitesHref, useCustomerData, useQueryState } from "./shared";
import { QUOTE_DATA, QuoteStatusChip, compactMoney, editQuoteHref, money, newQuoteHref, quoteBody, todayIso, useQuotes, viewQuoteHref } from "./quotes-shared";

const FILTER_LABELS: Record<"status" | "sentBy" | "month" | "paid", string> = { status: "Төлөв", sentBy: "Илгээсэн", month: "Сар", paid: "Төлбөр" };
const PAID_OPTIONS: Array<[string, string]> = [["paid", "Төлбөр орсон"], ["unpaid", "Батлагдсан, төлбөр ороогүй"]];

export default function CustomerFileQuotes({ edits }: { edits: QuoteEditRecord[] }) {
  const quotes = useQuotes(edits);
  const { editsAvailable } = useCustomerData();
  const [params, updateQuery] = useQueryState();
  const [openId, setOpenId] = useState<string | null>(null);

  const filters = useMemo<QuoteFilters>(() => ({
    search: params.q ?? "",
    status: QUOTE_STATUSES.some(status => status.key === params.status) ? params.status : "all",
    sentBy: params.by ?? "all",
    month: params.month ?? "all",
    paid: params.paid === "paid" || params.paid === "unpaid" ? params.paid : "all",
  }), [params.q, params.status, params.by, params.month, params.paid]);

  const visible = useMemo(() => filterQuotes(quotes, filters), [quotes, filters]);
  const groups = useMemo(() => groupQuotesByMonth(visible), [visible]);
  const stats = useMemo(() => quoteStats(quotes), [quotes]);
  const visibleAmount = visible.reduce((sum, quote) => sum + (quote.amount ?? 0), 0);
  const nextNumber = nextQuoteNumber(quotes, todayIso());
  const options = useMemo(() => ({
    sentBy: [...new Set(quotes.map(quote => quote.sentBy).filter((name): name is string => Boolean(name)))].sort().map(name => [name, name] as [string, string]),
    months: [...new Set(quotes.map(quoteMonth).filter((month): month is string => Boolean(month)))].sort().reverse().map(month => [month, monthLabel(month)] as [string, string]),
  }), [quotes]);

  const activeChips = (Object.keys(FILTER_LABELS) as Array<keyof typeof FILTER_LABELS>).filter(key => filters[key] !== "all");
  const chipValue = (key: keyof typeof FILTER_LABELS, value: string) =>
    key === "status" ? QUOTE_STATUSES.find(status => status.key === value)?.label ?? value
      : key === "month" ? monthLabel(value)
        : key === "paid" ? PAID_OPTIONS.find(([option]) => option === value)?.[1] ?? value : value;
  const queryKey: Record<keyof typeof FILTER_LABELS, string> = { status: "status", sentBy: "by", month: "month", paid: "paid" };
  const filtered = Boolean(filters.search.trim()) || activeChips.length > 0;
  const resetFilters = () => updateQuery({ q: null, status: null, by: null, month: null, paid: null });
  const toggleStatus = (status: QuoteStatus | null) => updateQuery({ status: status && filters.status !== status ? status : null, paid: null });
  const saved = params.saved ? quotes.find(quote => quote.id === params.saved) : null;

  function download() {
    const blob = new Blob([`﻿${quotesCsv(visible)}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: `une-sanal-${todayIso()}.csv` }).click();
    URL.revokeObjectURL(url);
  }

  const open = openId ? quotes.find(quote => quote.id === openId) ?? null : null;

  return <CustomerFileShell page="quotes" title="Үнийн санал" description={<>Харилцагчид илгээсэн үнийн санал, төлөв, төлбөр · {QUOTE_DATA.source.replace(/\.csv$/, "")}</>}
    actions={editsAvailable && <Link className="customer-button primary" href={newQuoteHref()} title={`Дараагийн дугаар ${nextNumber}`}><Plus size={15} />Шинэ үнийн санал</Link>}>

    {saved && <div className="customer-saved-banner" role="status"><span><Check size={15} /></span><p><b>{saved.number}</b> үнийн санал хадгалагдлаа</p><button type="button" onClick={() => updateQuery({ saved: null })} aria-label="Хаах"><X size={14} /></button></div>}

    <section className="dev-kpi-grid" aria-label="Үнийн саналын гол үзүүлэлтүүд">
      <button type="button" className="dev-kpi-card customer-kpi-button" onClick={() => toggleStatus(null)}><div><strong>{stats.count}</strong><span>Нийт үнийн санал</span><small title={money(stats.amount)}>{money(stats.amount)} · {stats.approvalRate}% батлагдсан</small></div><span className="dev-kpi-art violet"><FileText size={28} /></span></button>
      <button type="button" className={`dev-kpi-card customer-kpi-button${filters.status === "approved" ? " selected" : ""}`} aria-pressed={filters.status === "approved"} onClick={() => toggleStatus("approved")}><div><strong title={money(stats.approved.amount)}>{compactMoney(stats.approved.amount)}</strong><span>Батлагдсан · {stats.approved.count} санал</span><small>{stats.approved.paid} / {stats.approved.count} төлбөр орсон</small><span className="dev-kpi-progress"><i style={{ width: `${percent(stats.approved.paid, stats.approved.count)}%` }} /></span></div><span className="dev-kpi-art green"><CheckCircle2 size={28} /></span></button>
      <button type="button" className={`dev-kpi-card customer-kpi-button${filters.status === "waiting" ? " selected" : ""}`} aria-pressed={filters.status === "waiting"} onClick={() => toggleStatus("waiting")}><div><strong title={money(stats.waiting.amount)}>{compactMoney(stats.waiting.amount)}</strong><span>Хүлээгдэж буй · {stats.waiting.count} санал</span><small>Хариу ирээгүй санал · {filters.status === "waiting" ? "бүгдийг харах" : "шүүх"}</small></div><span className="dev-kpi-art amber"><Hourglass size={28} /></span></button>
      <button type="button" className={`dev-kpi-card customer-kpi-button${filters.status === "declined" ? " selected" : ""}`} aria-pressed={filters.status === "declined"} onClick={() => toggleStatus("declined")}><div><strong>{stats.declined.count}</strong><span>Татгалзсан санал</span><small title={money(stats.declined.amount)}>{money(stats.declined.amount)}</small></div><span className="dev-kpi-art coral"><Ban size={28} /></span></button>
    </section>

    <div className="dev-dashboard-filters customer-filters" aria-label="Үнийн саналын шүүлтүүр">
      <label className="dev-filter-search customer-search"><Search size={16} /><input value={filters.search} onChange={event => updateQuery({ q: event.target.value })} placeholder="Дугаар, байгууллага, сайт, ажил хайх" aria-label="Үнийн санал хайх" />{filters.search && <button type="button" className="customer-search-clear" onClick={() => updateQuery({ q: null })} aria-label="Хайлт арилгах"><X size={13} /></button>}</label>
      <SelectFilter label="Төлөв" value={filters.status} onChange={status => updateQuery({ status })} icon={<FileText size={16} />} options={QUOTE_STATUSES.map(status => [status.key, status.label])} />
      <SelectFilter label="Илгээсэн" value={filters.sentBy} onChange={by => updateQuery({ by })} icon={<UserRound size={16} />} options={options.sentBy} />
      <SelectFilter label="Сар" value={filters.month} onChange={month => updateQuery({ month })} icon={<CalendarDays size={16} />} options={options.months} />
      <SelectFilter label="Төлбөр" value={filters.paid} onChange={paid => updateQuery({ paid })} icon={<Wallet size={16} />} options={PAID_OPTIONS} />
    </div>

    {activeChips.length > 0 && <div className="customer-active-filters" aria-label="Идэвхтэй шүүлтүүр">
      {activeChips.map(key => <button type="button" key={key} onClick={() => updateQuery({ [queryKey[key]]: null })} aria-label={`${FILTER_LABELS[key]} шүүлтүүр арилгах`}><span>{FILTER_LABELS[key]}:</span><b>{chipValue(key, filters[key])}</b><X size={12} /></button>)}
      <button type="button" className="customer-clear-all" onClick={resetFilters}>Бүгдийг цэвэрлэх</button>
    </div>}

    <section className="dev-panel customer-directory-panel customer-quotes-panel" aria-labelledby="customer-quotes-title">
      <header><div><h2 id="customer-quotes-title">{visible.length} үнийн санал · {money(visibleAmount)}</h2>{filtered ? <p>Нийт {quotes.length} саналаас шүүсэн</p> : <p>Мөр дээр дарж дэлгэрэнгүй харах, төлөв солих, хэвлэх</p>}</div>
        <button className="icon-button dev-download-filter" type="button" onClick={download} disabled={!visible.length} aria-label="Шүүсэн жагсаалтыг CSV-ээр татах" title="Шүүсэн жагсаалтыг CSV-ээр татах"><Download size={18} /></button>
      </header>
      {visible.length > 0 && <div className="customer-quote-table" role="table" aria-label="Үнийн саналын жагсаалт">
        <div className="customer-quote-head" role="row"><span role="columnheader">Дугаар</span><span role="columnheader">Байгууллага</span><span role="columnheader">Ажил</span><span role="columnheader">Илгээсэн</span><span role="columnheader">Төлөв</span><span role="columnheader" className="right">Дүн</span><span role="columnheader" aria-label="Төлбөр" /></div>
        {groups.map(group => <div role="rowgroup" key={group.month ?? "none"} className="customer-quote-group">
          <div className="customer-quote-month" role="row"><span role="cell"><b>{monthLabel(group.month)}</b><small>{group.quotes.length} санал</small></span><span role="cell">{money(group.amount)}</span></div>
          {group.quotes.map(quote => <button type="button" role="row" key={quote.id} className={`customer-quote-row ${quote.status}`} onClick={() => setOpenId(quote.id)}>
            <span role="cell" className="customer-quote-number"><b>{quote.number ?? "—"}</b><small>{formatDate(quote.date)}</small></span>
            <span role="cell" className="customer-quote-company"><strong>{quote.company}</strong><small>{quote.domain ?? "Сайтгүй"}{quote.document && <em title="Хэвлэх баримттай"><FileText size={11} /></em>}</small></span>
            <span role="cell" className="customer-quote-subject">{quote.subject ?? <em>—</em>}{quote.note && <small>{quote.note}</small>}</span>
            <span role="cell" className="customer-cell-owner">{quote.sentBy ? <><i>{initials(quote.sentBy)}</i>{quote.sentBy}</> : <em>—</em>}</span>
            <span role="cell"><QuoteStatusChip status={quote.status} /></span>
            <span role="cell" className="customer-quote-amount">{money(quote.amount)}</span>
            <span role="cell" className={`customer-quote-paid${quote.paid ? " yes" : ""}`} title={quote.paid ? "Төлбөр орсон" : quote.status === "approved" ? "Төлбөр ороогүй" : undefined}>{quote.paid ? <Check size={13} /> : quote.status === "approved" ? <Wallet size={13} /> : null}</span>
          </button>)}
        </div>)}
      </div>}
      {!visible.length && <div className="customer-empty"><p>{filters.search.trim() ? `"${filters.search.trim()}" хайлтад тохирох үнийн санал олдсонгүй.` : "Сонгосон шүүлтүүрт тохирох үнийн санал алга."}</p><button type="button" onClick={resetFilters}>Шүүлтүүр цэвэрлэх</button></div>}
    </section>
    {open && <QuoteDrawer quote={open} onClose={() => setOpenId(null)} />}
  </CustomerFileShell>;
}

function QuoteDrawer({ quote, onClose }: { quote: LinkedQuote; onClose: () => void }) {
  const router = useRouter();
  const { editsAvailable, editLocked } = useCustomerData();
  // Shown right away while the saved value travels to the store and back; dropped once the saved quote changes.
  const savedKey = `${quote.status}|${quote.paid}|${quote.edit?.updatedAt ?? ""}`;
  const [optimistic, setOptimistic] = useState<{ from: string; status: QuoteStatus; paid: boolean } | null>(null);
  const pending = optimistic?.from === savedKey ? optimistic : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const status = pending?.status ?? quote.status;
  const paid = pending?.paid ?? quote.paid;
  const canSave = editsAvailable && !editLocked;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const save = useCallback(async (patch: { status: QuoteStatus; paid: boolean }) => {
    setOptimistic({ from: savedKey, ...patch }); setBusy(true); setError(null);
    const response = await fetch("/api/customer-quotes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...quoteBody(quote), ...patch }) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok) { setOptimistic(null); setError(result?.error ?? (result?.errors ? Object.values(result.errors)[0] as string : "Хадгалж чадсангүй. Дахин оролдоно уу.")); return; }
    router.refresh();
  }, [quote, router, savedKey]);

  async function remove() {
    setBusy(true); setError(null);
    const response = await fetch(`/api/customer-quotes?id=${encodeURIComponent(quote.id)}`, { method: "DELETE" }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok) { setError(result?.error ?? "Устгаж чадсангүй. Дахин оролдоно уу."); return; }
    if (quote.edit?.isNew) onClose();
    setConfirmDelete(false);
    router.refresh();
  }

  const sheet = quoteSheet(quote);
  const totals = quoteTotals(sheet.document);
  let row = 0;

  return createPortal(<div className="dev-dashboard customer-file-dashboard customer-drawer-layer">
    <button className="customer-drawer-backdrop" onClick={onClose} aria-label="Дэлгэрэнгүйг хаах" />
    <aside className="customer-drawer" role="dialog" aria-modal="true" aria-labelledby="customer-quote-drawer-title">
      <header className="customer-drawer-head">
        <div className="customer-drawer-title">
          <span className="customer-site-icon large customer-quote-icon"><FileText size={20} /></span>
          <div>
            <small>{quote.company}</small>
            <h2 id="customer-quote-drawer-title">{quote.number ?? "Дугааргүй санал"}</h2>
            <div className="customer-drawer-tags"><QuoteStatusChip status={status} />{paid && <span className="customer-tag good"><Check size={11} />Төлбөр орсон</span>}{quote.domain && <a className="customer-tag link" href={`https://${quote.domain}`} target="_blank" rel="noreferrer">{quote.domain}<ExternalLink size={11} /></a>}</div>
          </div>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Хаах"><X size={18} /></button>
      </header>

      <div className="customer-drawer-body">
        <section className="customer-drawer-section">
          <h3>Төлөв</h3>
          <div className="customer-status-picker customer-quote-status-picker" role="radiogroup" aria-label="Төлөв">{QUOTE_STATUSES.map(item => <button type="button" role="radio" key={item.key} aria-checked={status === item.key} disabled={!canSave || busy} style={{ "--status-color": item.color } as React.CSSProperties} onClick={() => status !== item.key && void save({ status: item.key, paid: item.key === "approved" ? paid : false })}><i />{item.label}</button>)}</div>
          {status === "approved" && <button type="button" role="switch" aria-checked={paid} className="customer-switch customer-quote-paid-switch" disabled={!canSave || busy} onClick={() => void save({ status, paid: !paid })}><i />{paid ? "Төлбөр орсон" : "Төлбөр ороогүй"}</button>}
          {busy && <p className="customer-muted"><LoaderCircle className="spin" size={13} /> Хадгалж байна…</p>}
          {error && <p className="customer-field-error" role="alert">{error}</p>}
          {!editsAvailable && <p className="customer-muted">Өгөгдлийн сан холбогдоогүй тул төлөв солих боломжгүй.</p>}
          {editsAvailable && editLocked && <p className="customer-muted">Төлөв солихын тулд <Link href={editQuoteHref(quote.id)}>засварлах эрхээ нээнэ үү</Link>.</p>}
        </section>

        <section className="customer-drawer-section">
          <h3>Мэдээлэл</h3>
          <dl className="customer-quote-facts">
            <div><dt>Огноо</dt><dd>{formatDate(quote.date)}</dd></div>
            <div><dt>Дүн</dt><dd><b>{money(quote.amount)}</b></dd></div>
            <div><dt>Ажил</dt><dd>{quote.subject ?? "—"}</dd></div>
            <div><dt>Илгээсэн</dt><dd>{quote.sentBy ?? "—"}</dd></div>
            <div><dt>Регистр</dt><dd>{quote.taxId ?? "—"}</dd></div>
            {quote.note && <div><dt>Тэмдэглэл</dt><dd>{quote.note}</dd></div>}
            <div><dt>Customer file</dt><dd>{quote.site ? <Link href={sitesHref({ search: quote.site.domain ?? quote.site.company })} className="customer-quote-site">{quote.site.domain ?? quote.site.company}<StatusChip status={quote.site.status} /><ChevronRight size={13} /></Link> : <span className="customer-muted">Сайттай холбогдоогүй</span>}</dd></div>
          </dl>
        </section>

        <section className="customer-drawer-section">
          <h3>Бүтээгдэхүүн, үйлчилгээ</h3>
          <>
            <ol className="customer-quote-lines">{sheet.document.lines.map((line, index) => <li key={index}>
              <span>{line.items.map(item => <span key={item}><i>{++row}</i>{item}</span>)}</span>
              <small>{line.condition}</small>
              <b>{line.price !== null ? money(line.price) : "—"}</b>
            </li>)}</ol>
            <p className="customer-quote-lines-total">{totals.discountAmount > 0 && <span>Нийт {money(totals.subtotal)} · хөнгөлөлт {sheet.document.discount}% (−{formatMoney(totals.discountAmount)}₮)</span>}<b>{totals.discountAmount > 0 ? "Санал болгож буй дүн" : "Нийт (НӨАТ-тай)"} {money(totals.total)}</b></p>
            {!quote.document && <p className="customer-muted">Хүснэгтээс импортолсон санал · баримтыг ажил, дүнгээр нь үүсгэнэ. Дэлгэрэнгүй бөглөх бол «Засах» → «Баримт нэмэх».</p>}
          </>
        </section>

        <div className="customer-quote-actions">
          <Link className="customer-button primary" href={viewQuoteHref(quote.id)}><Printer size={15} />Харах, хэвлэх</Link>
          <QuoteDownloads compact sheet={sheet} />
          {editsAvailable && <Link className="customer-button ghost" href={editQuoteHref(quote.id)}><Pencil size={14} />Засах</Link>}
          {editsAvailable && <Link className="customer-button ghost" href={newQuoteHref(quote.id)} title="Энэ саналаас хуулж шинэ дугаартай санал үүсгэх"><Copy size={14} />Хуулж шинэ санал</Link>}
          {canSave && quote.edit && (confirmDelete
            ? <span className="customer-quote-confirm"><span>{quote.edit.isNew ? `${quote.number}-г устгах уу?` : "Хүснэгтийн анхны утга руу буцаах уу?"}</span><button type="button" className="customer-button danger" disabled={busy} onClick={() => void remove()}>Тийм</button><button type="button" className="customer-button ghost" onClick={() => setConfirmDelete(false)}>Үгүй</button></span>
            : <button type="button" className="customer-button ghost customer-quote-remove" onClick={() => setConfirmDelete(true)}>{quote.edit.isNew ? <><Trash2 size={14} />Устгах</> : <><Undo2 size={14} />Анхны утга</>}</button>)}
        </div>
        {quote.edit && <p className="customer-drawer-foot">Сүүлд {formatDate(quote.edit.updatedAt)}{quote.edit.updatedBy ? ` · ${quote.edit.updatedBy}` : ""} {quote.edit.isNew ? "үүсгэсэн/зассан" : "зассан (хүснэгтийн утгыг дарсан)"}</p>}
      </div>
    </aside>
  </div>, document.body);
}
