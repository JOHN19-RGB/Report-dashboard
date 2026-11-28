import { CODY_COMPANY_LINES, formatMoney, formatQuoteDate, quoteTotals, type QuoteSheet } from "../../lib/customer-quotes";

export type QuoteDocumentData = QuoteSheet;

// Accounting-style cell like the sheet template: ₮ on the left, the figure (or "-" when empty) on the right.
function Money({ value }: { value: number | null }) {
  return <span className="quote-money"><i>₮</i><b>{value ? formatMoney(value) : "-"}</b></span>;
}

// The printable quote, laid out after the "2026 Үнийн санал of Cody (btf)" sheet template: Cody logo with the seller
// block beside it, quote and customer details, then the navy-headed table. The PDF and Excel downloads
// (app/lib/quote-export.ts) draw the same layout.
export default function QuoteDocumentView({ quote }: { quote: QuoteDocumentData }) {
  const { document } = quote;
  const totals = quoteTotals(document);
  const preparer = document.preparer;
  let row = 0;
  return <article className="quote-doc" aria-label={`Үнийн санал ${quote.number ?? ""}`}>
    <header className="quote-doc-top">
      {/* A plain <img> prints reliably; next/image adds lazy loading that can leave the logo out of the print. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/cody-quote-logo.png" alt="Cody" />
      <address>{CODY_COMPANY_LINES.map(line => <span key={line}>{line}</span>)}</address>
    </header>
    <div className="quote-doc-meta">
      <dl>
        <dt>Үнийн саналын дугаар:</dt><dd>{quote.number ?? ""}</dd>
        <dt>Огноо:</dt><dd>{formatQuoteDate(quote.date)}</dd>
        <dt>Үнийн санал гаргасан:</dt>
        <dd className="quote-doc-preparer">
          {preparer.name && <span>{preparer.name}</span>}
          {preparer.title && <span>{preparer.title}</span>}
          {preparer.phone && <span>{preparer.phone}</span>}
          {preparer.email && <a href={`mailto:${preparer.email}`}>{preparer.email}</a>}
        </dd>
      </dl>
      <dl>
        <dt>Байгууллагын нэр:</dt><dd>{quote.company}</dd>
        <dt>Регистр:</dt><dd>{quote.taxId ?? ""}</dd>
        <dt>Вэбсайт:</dt><dd>{quote.domain ?? ""}</dd>
      </dl>
    </div>
    <table className="quote-doc-table">
      <colgroup><col style={{ width: "6.2%" }} /><col style={{ width: "52.1%" }} /><col style={{ width: "21.5%" }} /><col style={{ width: "20.2%" }} /></colgroup>
      <tbody>
        <tr className="quote-doc-head"><th colSpan={4} className="left">ЕРӨНХИЙ МЭДЭЭЛЭЛ</th></tr>
        <tr><td colSpan={4} className="quote-doc-info">{document.generalInfo}</td></tr>
        <tr className="quote-doc-head"><th>№</th><th className="left">БҮТЭЭГДЭХҮҮН, ҮЙЛЧИЛГЭЭ</th><th>НӨХЦӨЛ</th><th>НӨАТ-ТАЙ ҮНЭ</th></tr>
        {document.lines.map((line, lineIndex) => line.items.map((item, index) => <tr key={`${lineIndex}-${index}`} className="quote-doc-row">
          <td className="center">{++row}</td>
          <td className="quote-doc-item">{item}</td>
          {index === 0 && <>
            <td rowSpan={line.items.length} className="center">{line.condition}</td>
            <td rowSpan={line.items.length}><Money value={line.price} /></td>
          </>}
        </tr>))}
        <tr className="quote-doc-total"><td colSpan={3}>НИЙТ</td><td><Money value={totals.subtotal} /></td></tr>
        {totals.discountAmount > 0 && <>
          <tr className="quote-doc-total"><td colSpan={3}>Хөнгөлөлтийн хувь:</td><td className="right">{document.discount!.toFixed(2)}%</td></tr>
          <tr className="quote-doc-total"><td colSpan={3}>Санал болгож буй дүн:</td><td><Money value={totals.total} /></td></tr>
        </>}
      </tbody>
    </table>
  </article>;
}
