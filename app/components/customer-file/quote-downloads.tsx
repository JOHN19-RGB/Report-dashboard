"use client";

import { FileSpreadsheet, FileText, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { quoteFileName, type QuoteSheet } from "../../lib/customer-quotes";

// "PDF татах" / "Excel татах" for one quote. The export code (jsPDF, exceljs, fonts) only loads on the first click.
export default function QuoteDownloads({ sheet, compact = false }: { sheet: QuoteSheet; compact?: boolean }) {
  const [busy, setBusy] = useState<"pdf" | "xlsx" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download(kind: "pdf" | "xlsx") {
    setBusy(kind); setError(null);
    try {
      const { downloadBlob, quotePdf, quoteXlsx } = await import("../../lib/quote-export");
      downloadBlob(await (kind === "pdf" ? quotePdf(sheet) : quoteXlsx(sheet)), quoteFileName(sheet, kind));
    } catch (problem) {
      console.error("Quote download failed", problem);
      setError("Файл үүсгэж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setBusy(null);
    }
  }

  return <>
    <button type="button" className="customer-button ghost" disabled={busy !== null} onClick={() => void download("pdf")} title="PDF файлаар татах">{busy === "pdf" ? <LoaderCircle className="spin" size={14} /> : <FileText size={14} />}{compact ? "PDF" : "PDF татах"}</button>
    <button type="button" className="customer-button ghost" disabled={busy !== null} onClick={() => void download("xlsx")} title="Excel (.xlsx) файлаар татах">{busy === "xlsx" ? <LoaderCircle className="spin" size={14} /> : <FileSpreadsheet size={14} />}{compact ? "Excel" : "Excel татах"}</button>
    {error && <span className="customer-field-error" role="alert">{error}</span>}
  </>;
}
