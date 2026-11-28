"use client";

import { ArrowLeft, Check, Copy, Pencil, Printer, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { quoteSheet, type QuoteEditRecord } from "../../lib/customer-quotes";
import QuoteDocumentView from "./quote-document";
import QuoteDownloads from "./quote-downloads";
import { CustomerFileShell, useCustomerData, useQueryState } from "./shared";
import { QuoteStatusChip, editQuoteHref, money, newQuoteHref, quotesHref, useQuotes } from "./quotes-shared";

// One quote as it will print. "Хэвлэх / PDF" uses the browser's print dialog ("Save as PDF"); the print stylesheet
// shows only the copy portaled to <body>, so the dashboard chrome never reaches the paper.
const subscribeNothing = () => () => {};

export default function CustomerQuoteView({ edits }: { edits: QuoteEditRecord[] }) {
  const searchParams = useSearchParams();
  const [params, updateQuery] = useQueryState();
  const quotes = useQuotes(edits);
  const { editsAvailable } = useCustomerData();
  const quote = quotes.find(item => item.id === searchParams.get("id")) ?? null;
  // The print copy is portaled to <body>, which only exists in the browser.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);

  if (!quote) {
    return <CustomerFileShell page="quotes" variant="form" title="Үнийн санал олдсонгүй" description="Холбоос хуучирсан эсвэл санал устгагдсан байж магадгүй.">
      <Link className="customer-form-back" href={quotesHref}><ArrowLeft size={15} />Үнийн санал руу буцах</Link>
    </CustomerFileShell>;
  }

  const data = quoteSheet(quote);
  function print() {
    // The suggested PDF file name comes from the page title.
    const title = document.title;
    document.title = `${quote!.number ?? "Үнийн санал"} ${quote!.company}`;
    window.print();
    document.title = title;
  }

  return <CustomerFileShell page="quotes" variant="form" title={quote.number ?? "Үнийн санал"} description={<>{quote.company}{quote.subject ? ` · ${quote.subject}` : ""}</>}>
    {params.saved && <div className="customer-saved-banner" role="status"><span><Check size={15} /></span><p><b>{quote.number}</b> хадгалагдлаа · одоо PDF, Excel-ээр татах эсвэл хэвлэх боломжтой</p><button type="button" onClick={() => updateQuery({ saved: null })} aria-label="Хаах"><X size={14} /></button></div>}
    <div className="customer-quote-toolbar">
      <div className="customer-quote-toolbar-info"><QuoteStatusChip status={quote.status} />{quote.paid && <span className="customer-tag good"><Check size={11} />Төлбөр орсон</span>}<b>{money(quote.amount)}</b>{quote.sentBy && <span>Илгээсэн: {quote.sentBy}</span>}</div>
      <div className="customer-quote-toolbar-actions">
        {editsAvailable && <Link className="customer-button ghost" href={newQuoteHref(quote.id)}><Copy size={14} />Хуулж шинэ санал</Link>}
        {editsAvailable && <Link className="customer-button ghost" href={editQuoteHref(quote.id)}><Pencil size={14} />Засах</Link>}
        <QuoteDownloads sheet={data} />
        <button type="button" className="customer-button primary" onClick={print}><Printer size={15} />Хэвлэх</button>
      </div>
    </div>
    {!quote.document && <p className="customer-form-banner">Хүснэгтээс импортолсон санал тул баримтыг ажил, дүнгээр нь үүсгэв.{editsAvailable && <> Ерөнхий мэдээлэл, үйлчилгээ, хөнгөлөлт нэмэх бол <Link href={editQuoteHref(quote.id)}>засаад «Баримт нэмэх»</Link>.</>}</p>}
    <div className="customer-quote-sheet"><QuoteDocumentView quote={data} /></div>
    {mounted && createPortal(<div className="quote-print-root"><QuoteDocumentView quote={data} /></div>, document.body)}
  </CustomerFileShell>;
}
