// PDF and Excel downloads of one quote, drawn after the "2026 Үнийн санал of Cody (btf)" sheet template (same layout
// as the on-screen QuoteDocumentView). Browser-only: jsPDF and exceljs are loaded on demand when someone downloads.
import { CODY_COMPANY_LINES, formatMoney, formatQuoteDate, quoteTotals, type QuoteSheet } from "./customer-quotes";

const LOGO_URL = "/cody-quote-logo.png";
const LOGO_RATIO = 125 / 316; // height / width of the logo image
const NAVY = "#04215f";
const LINK = "#2b6f8a";

async function fetchBuffer(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} татаж чадсангүй`);
  return response.arrayBuffer();
}

function base64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let text = "";
  for (let offset = 0; offset < bytes.length; offset += 32_768) text += String.fromCharCode(...bytes.subarray(offset, offset + 32_768));
  return btoa(text);
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: fileName }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Every product/service as its own row, with the line it belongs to (condition and price span the line's rows).
function itemRows(sheet: QuoteSheet) {
  return sheet.document.lines.flatMap((line, lineIndex) => line.items.map((item, index) => ({ item, line, lineIndex, first: index === 0, span: line.items.length })));
}

/* ------------------------------------------------------------------ PDF */

// Positions in millimetres, measured from the template PDF (A4).
const PAGE = { left: 18.3, right: 192.9, bottom: 282 };
const COLUMNS = [18.3, 29.1, 120.1, 157.7, 192.9]; // №, product, condition, price, right edge
const BODY = 10.5;
const META = 10.5;

export async function quotePdf(sheet: QuoteSheet): Promise<Blob> {
  const [{ jsPDF }, serif, serifBold, symbol, logo] = await Promise.all([
    import("jspdf"), fetchBuffer("/fonts/DejaVuSerif.ttf"), fetchBuffer("/fonts/DejaVuSerif-Bold.ttf"), fetchBuffer("/fonts/NotoSans-Bold.ttf"), fetchBuffer(LOGO_URL),
  ]);
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true, putOnlyUsedFonts: true });
  doc.addFileToVFS("DejaVuSerif.ttf", base64(serif));
  doc.addFileToVFS("DejaVuSerif-Bold.ttf", base64(serifBold));
  // DejaVu Serif has no ₮ glyph, so the tugrik sign is drawn with Noto Sans.
  doc.addFileToVFS("NotoSans-Bold.ttf", base64(symbol));
  doc.addFont("DejaVuSerif.ttf", "Serif", "normal");
  doc.addFont("DejaVuSerif-Bold.ttf", "Serif", "bold");
  doc.addFont("NotoSans-Bold.ttf", "Symbol", "bold");
  doc.setProperties({ title: `${sheet.number ?? ""} Үнийн санал ${sheet.company}`.trim(), author: "КОДИ ХХК", subject: "Үнийн санал" });
  doc.setTextColor("#000000");
  doc.setDrawColor("#000000");

  const font = (weight: "normal" | "bold" = "normal", size = BODY, color = "#000000") => { doc.setFont("Serif", weight); doc.setFontSize(size); doc.setTextColor(color); };
  const lineHeight = (size = BODY) => size * 0.3528 * 1.25;

  // Header: logo, seller block, rule.
  doc.addImage(new Uint8Array(logo), "PNG", 19.5, 18.2, 82, 82 * LOGO_RATIO);
  font("normal", META);
  CODY_COMPANY_LINES.forEach((line, index) => doc.text(line, 120.8, 23.6 + index * 5.31));
  doc.setLineWidth(0.4);
  doc.line(PAGE.left, 51.7, PAGE.right, 51.7);

  // Quote and customer details.
  const { preparer } = sheet.document;
  // DejaVu Serif runs wider than the template's Times New Roman, so values start after the widest label.
  font("normal", META);
  const LEFT = 29.7, RIGHT = 116;
  const leftValue = Math.max(75.3, LEFT + Math.max(...["Үнийн саналын дугаар:", "Үнийн санал гаргасан:"].map(label => doc.getTextWidth(label))) + 3);
  const rightValue = RIGHT + Math.max(...["Байгууллагын нэр:", "Регистр:", "Вэбсайт:"].map(label => doc.getTextWidth(label))) + 3;
  const meta = (label: string, value: string, x: number, valueX: number, row: number) => {
    font("normal", META);
    doc.text(label, x, 60.6 + row * 5.33);
    if (value) doc.text(doc.splitTextToSize(value, (x === LEFT ? RIGHT - 2 : PAGE.right) - valueX)[0], valueX, 60.6 + row * 5.33);
  };
  meta("Үнийн саналын дугаар:", sheet.number ?? "", LEFT, leftValue, 0);
  meta("Огноо:", formatQuoteDate(sheet.date), LEFT, leftValue, 1);
  meta("Үнийн санал гаргасан:", "", LEFT, leftValue, 2);
  const preparerLines = [preparer.name, preparer.title, preparer.phone].filter((value): value is string => Boolean(value));
  preparerLines.forEach((value, index) => { font("normal", META); doc.text(value, leftValue, 60.6 + (2 + index) * 5.33); });
  let metaEnd = 60.6 + (2 + Math.max(0, preparerLines.length - 1)) * 5.33;
  if (preparer.email) {
    metaEnd += 5.33;
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(LINK);
    doc.textWithLink(preparer.email, leftValue, metaEnd, { url: `mailto:${preparer.email}` });
    doc.setDrawColor(LINK); doc.setLineWidth(0.15);
    doc.line(leftValue, metaEnd + 0.7, leftValue + doc.getTextWidth(preparer.email), metaEnd + 0.7);
    doc.setDrawColor("#000000");
  }
  meta("Байгууллагын нэр:", sheet.company, RIGHT, rightValue, 0);
  meta("Регистр:", sheet.taxId ?? "", RIGHT, rightValue, 1);
  meta("Вэбсайт:", sheet.domain ?? "", RIGHT, rightValue, 2);

  // Table.
  let y = Math.max(94.5, metaEnd + 7.2);
  const width = PAGE.right - PAGE.left;
  const thin = () => doc.setLineWidth(0.2);
  const ensureRoom = (height: number) => { if (y + height > PAGE.bottom) { doc.addPage(); y = 20; } };
  const navyRow = (height: number, cells: Array<{ text: string; x: number; align?: "left" | "center"; width?: number }>) => {
    ensureRoom(height);
    doc.setFillColor(NAVY); doc.rect(PAGE.left, y, width, height, "F");
    font("bold", BODY, "#ffffff");
    for (const cell of cells) doc.text(cell.text, cell.align === "center" ? cell.x + cell.width! / 2 : cell.x, y + height / 2 + 1.3, { align: cell.align ?? "left" });
    thin(); doc.rect(PAGE.left, y, width, height);
    y += height;
  };
  const money = (value: number | null, left: number, right: number, baseline: number, bold = false) => {
    doc.setFont("Symbol", "bold"); doc.setFontSize(BODY); doc.setTextColor("#000000");
    doc.text("₮", left + 1.8, baseline);
    font(bold ? "bold" : "normal");
    doc.text(value ? formatMoney(value) : "-", right - 1.8, baseline, { align: "right" });
  };

  const tableTop = y;
  navyRow(5.5, [{ text: "ЕРӨНХИЙ МЭДЭЭЛЭЛ", x: PAGE.left + 1 }]);
  font();
  const info = sheet.document.generalInfo ? doc.splitTextToSize(sheet.document.generalInfo, width - 3) as string[] : [];
  const infoHeight = Math.max(15.8, info.length * lineHeight() + 6);
  ensureRoom(infoHeight);
  info.forEach((line, index) => doc.text(line, PAGE.left + 1, y + (infoHeight - info.length * lineHeight()) / 2 + lineHeight() * (index + 0.75)));
  thin(); doc.rect(PAGE.left, y, width, infoHeight);
  y += infoHeight;

  navyRow(5.5, [
    { text: "№", x: COLUMNS[0] + 1 },
    { text: "БҮТЭЭГДЭХҮҮН, ҮЙЛЧИЛГЭЭ", x: COLUMNS[1] + 1 },
    { text: "НӨХЦӨЛ", x: COLUMNS[2], width: COLUMNS[3] - COLUMNS[2], align: "center" },
    { text: "НӨАТ-ТАЙ ҮНЭ", x: COLUMNS[3], width: COLUMNS[4] - COLUMNS[3], align: "center" },
  ]);

  // Rows of one line are measured first so the condition and price can be centred across them.
  const rows = itemRows(sheet);
  let number = 0;
  for (let index = 0; index < rows.length;) {
    const group = rows.slice(index, index + rows[index].span);
    font();
    const heights = group.map(row => Math.max(8.2, (doc.splitTextToSize(row.item, COLUMNS[2] - COLUMNS[1] - 4) as string[]).length * lineHeight() + 3.6));
    const groupHeight = heights.reduce((sum, height) => sum + height, 0);
    ensureRoom(groupHeight);
    const top = y;
    group.forEach((row, position) => {
      const height = heights[position];
      const text = doc.splitTextToSize(row.item, COLUMNS[2] - COLUMNS[1] - 4) as string[];
      font();
      doc.text(String(++number), (COLUMNS[0] + COLUMNS[1]) / 2, y + height / 2 + 1.3, { align: "center" });
      text.forEach((line, lineIndex) => doc.text(line, COLUMNS[1] + 2.5, y + (height - text.length * lineHeight()) / 2 + lineHeight() * (lineIndex + 0.75)));
      thin(); doc.rect(COLUMNS[0], y, COLUMNS[1] - COLUMNS[0], height); doc.rect(COLUMNS[1], y, COLUMNS[2] - COLUMNS[1], height);
      y += height;
    });
    const { line } = group[0];
    const middle = top + groupHeight / 2 + 1.3;
    font();
    if (line.condition) doc.text(doc.splitTextToSize(line.condition, COLUMNS[3] - COLUMNS[2] - 3)[0], (COLUMNS[2] + COLUMNS[3]) / 2, middle, { align: "center" });
    money(line.price, COLUMNS[3], COLUMNS[4], middle);
    thin(); doc.rect(COLUMNS[2], top, COLUMNS[3] - COLUMNS[2], groupHeight); doc.rect(COLUMNS[3], top, COLUMNS[4] - COLUMNS[3], groupHeight);
    index += group.length;
  }

  const totals = quoteTotals(sheet.document);
  const totalRow = (label: string, draw: (baseline: number) => void) => {
    ensureRoom(5.4);
    const baseline = y + 4;
    font("bold"); doc.text(label, COLUMNS[3] - 1.2, baseline, { align: "right" });
    draw(baseline);
    doc.setLineWidth(0.3); doc.rect(PAGE.left, y, width, 5.4); doc.line(COLUMNS[3], y, COLUMNS[3], y + 5.4);
    y += 5.4;
  };
  totalRow("НИЙТ", baseline => money(totals.subtotal, COLUMNS[3], COLUMNS[4], baseline, true));
  if (totals.discountAmount > 0) {
    totalRow("Хөнгөлөлтийн хувь:", baseline => { font("bold"); doc.text(`${sheet.document.discount!.toFixed(2)}%`, COLUMNS[4] - 1.8, baseline, { align: "right" }); });
    totalRow("Санал болгож буй дүн:", baseline => money(totals.total, COLUMNS[3], COLUMNS[4], baseline, true));
  }
  // Heavier outline around the table (on the page where it started).
  if (doc.getNumberOfPages() === 1) { doc.setLineWidth(0.45); doc.rect(PAGE.left, tableTop, width, y - tableTop); }

  return doc.output("blob");
}

/* ---------------------------------------------------------------- Excel */

const ACCOUNTING = '_("₮"* #,##0_);_("₮"* (#,##0);_("₮"* "-"_);_(@_)';

export async function quoteXlsx(sheet: QuoteSheet): Promise<Blob> {
  const [ExcelJS, logo] = await Promise.all([import("exceljs").then(module => module.default ?? module), fetchBuffer(LOGO_URL)]);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "КОДИ ХХК";
  workbook.created = new Date();
  const ws = workbook.addWorksheet("Үнийн санал", {
    views: [{ showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.4, right: 0.4, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 } },
  });
  // Same columns as the sheet template: A №, B–C product (labels/values above), D condition (labels), E price (values).
  ws.columns = [{ width: 6 }, { width: 24 }, { width: 26 }, { width: 21 }, { width: 21 }];
  const base = { name: "Times New Roman", size: 11 };
  const white = { ...base, bold: true, color: { argb: "FFFFFFFF" } };
  const navyFill = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FF04215F" } };
  const thin = { style: "thin" as const, color: { argb: "FF000000" } };
  const box = { top: thin, left: thin, bottom: thin, right: thin };
  const set = (address: string, value: unknown, style: Record<string, unknown> = {}) => {
    const cell = ws.getCell(address);
    cell.value = value as never;
    cell.font = { ...base, ...(style.font as object ?? {}) };
    if (style.alignment) cell.alignment = style.alignment as never;
    if (style.numFmt) cell.numFmt = style.numFmt as string;
    if (style.fill) cell.fill = style.fill as never;
    return cell;
  };
  for (let row = 1; row <= 60; row++) ws.getRow(row).font = base;

  // Header: logo over A1:C6, seller block in D1:D6, rule under row 6.
  const image = workbook.addImage({ buffer: logo, extension: "png" });
  ws.addImage(image, { tl: { col: 0.35, row: 0.4 }, ext: { width: 250, height: Math.round(250 * LOGO_RATIO) } });
  CODY_COMPANY_LINES.forEach((line, index) => set(`D${index + 1}`, line));
  for (const column of "ABCDE") ws.getCell(`${column}6`).border = { bottom: { style: "medium", color: { argb: "FF000000" } } };

  // Details.
  const { preparer } = sheet.document;
  const dateMatch = sheet.date?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  set("B8", "Үнийн саналын дугаар:"); set("C8", sheet.number ?? "");
  set("B9", "Огноо:"); set("C9", dateMatch ? new Date(Date.UTC(+dateMatch[1], +dateMatch[2] - 1, +dateMatch[3])) : "", { numFmt: "m/d/yyyy", alignment: { horizontal: "left" } });
  set("B10", "Үнийн санал гаргасан:");
  [preparer.name, preparer.title, preparer.phone].filter(Boolean).forEach((value, index) => set(`C${10 + index}`, value));
  const preparerRows = [preparer.name, preparer.title, preparer.phone].filter(Boolean).length;
  if (preparer.email) set(`C${10 + preparerRows}`, { text: preparer.email, hyperlink: `mailto:${preparer.email}` }, { font: { name: "Arial", size: 9, underline: true, color: { argb: "FF2B6F8A" } } });
  set("D8", "Байгууллагын нэр:"); set("E8", sheet.company);
  set("D9", "Регистр:"); set("E9", sheet.taxId ?? "", { alignment: { horizontal: "left" } });
  set("D10", "Вэбсайт:"); set("E10", sheet.domain ?? "");

  // Table.
  let row = Math.max(15, 10 + preparerRows + (preparer.email ? 1 : 0) + 1);
  const tableTop = row;
  ws.mergeCells(`A${row}:E${row}`);
  set(`A${row}`, "ЕРӨНХИЙ МЭДЭЭЛЭЛ", { font: white, fill: navyFill });
  row++;
  ws.mergeCells(`A${row}:E${row}`);
  set(`A${row}`, sheet.document.generalInfo ?? "", { alignment: { vertical: "middle", wrapText: true } });
  ws.getRow(row).height = Math.max(46, (sheet.document.generalInfo ?? "").split("\n").reduce((lines, part) => lines + Math.max(1, Math.ceil(part.length / 95)), 0) * 15 + 12);
  row++;
  ws.mergeCells(`B${row}:C${row}`);
  set(`A${row}`, "№", { font: white, fill: navyFill });
  set(`B${row}`, "БҮТЭЭГДЭХҮҮН, ҮЙЛЧИЛГЭЭ", { font: white, fill: navyFill });
  set(`D${row}`, "НӨХЦӨЛ", { font: white, fill: navyFill, alignment: { horizontal: "center" } });
  set(`E${row}`, "НӨАТ-ТАЙ ҮНЭ", { font: white, fill: navyFill, alignment: { horizontal: "center" } });
  row++;

  const firstItem = row;
  const rows = itemRows(sheet);
  rows.forEach((item, index) => {
    ws.mergeCells(`B${row}:C${row}`);
    set(`A${row}`, index + 1, { alignment: { horizontal: "center", vertical: "middle" } });
    set(`B${row}`, item.item, { alignment: { vertical: "middle", wrapText: true, indent: 1 } });
    ws.getRow(row).height = Math.max(24, Math.ceil(item.item.length / 48) * 15 + 8);
    if (item.first) {
      if (item.span > 1) { ws.mergeCells(`D${row}:D${row + item.span - 1}`); ws.mergeCells(`E${row}:E${row + item.span - 1}`); }
      set(`D${row}`, item.line.condition ?? "", { alignment: { horizontal: "center", vertical: "middle", wrapText: true } });
      set(`E${row}`, item.line.price, { numFmt: ACCOUNTING, alignment: { vertical: "middle" } });
    }
    row++;
  });
  const lastItem = row - 1;

  const totals = quoteTotals(sheet.document);
  const totalRow = (label: string, value: unknown, numFmt: string) => {
    ws.mergeCells(`A${row}:D${row}`);
    set(`A${row}`, label, { font: { bold: true }, alignment: { horizontal: "right" } });
    set(`E${row}`, value, { font: { bold: true }, numFmt, alignment: { horizontal: "right" } });
    return row++;
  };
  // Formulas keep the sheet editable: changing a price or the discount recalculates the totals in Excel.
  const totalAt = totalRow("НИЙТ", { formula: `SUM(E${firstItem}:E${Math.max(firstItem, lastItem)})`, result: totals.subtotal }, ACCOUNTING);
  if (totals.discountAmount > 0) {
    const discountAt = totalRow("Хөнгөлөлтийн хувь:", sheet.document.discount! / 100, "0.00%");
    totalRow("Санал болгож буй дүн:", { formula: `E${totalAt}-ROUND(E${totalAt}*E${discountAt},0)`, result: totals.total }, ACCOUNTING);
  }

  for (let current = tableTop; current < row; current++) for (const column of "ABCDE") ws.getCell(`${column}${current}`).border = box;
  ws.pageSetup.printArea = `A1:E${row - 1}`;

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
