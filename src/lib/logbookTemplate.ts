// Subject Logbook print sheet (A4 landscape, English).
// The SAME html + css string is used for the on-screen preview and for the print window,
// so what you see is exactly what prints. School, subject, class and names come from the system.

import { formatDMY, LOGBOOK_ROWS_PER_PAGE, signatureFromName, type LogbookEntry } from "@/lib/logbook";
import { escapeHtml } from "@/lib/reportCardTemplate";

export type LogbookPrintData = {
  schoolName: string;
  academicYear: string;
  subject: string;
  className: string;
  /** Subject Teacher (the logged-in teacher). */
  teacherName: string;
  /** Head of Department chosen by the teacher ("" = not chosen yet, cells stay empty). */
  hodName: string;
  headOfSchoolName: string;
  /** Head of School signature picture from Admin Settings ("" = none). */
  headSignatureImage: string;
  entries: LogbookEntry[];
};

const ROW_MM = 10.5; // row height of the paper format
// Characters that fit on one line (kept on the safe side) for the three text columns.
const CAP_TOPIC = 25;
const CAP_SUBTOPIC = 27;
const CAP_CONCEPT = 34;

export const LOGBOOK_CSS =
  ".lb-page{width:279mm;max-width:100%;height:190mm;background:#fff;color:#000;font-family:'Times New Roman',Times,serif;position:relative;box-sizing:border-box;page-break-after:always;break-after:page;overflow:hidden;}" +
  ".lb-page *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;}" +
  ".lb-page:last-child{page-break-after:auto;break-after:auto;}" +
  ".lb-title{text-align:center;font-size:16pt;font-weight:700;letter-spacing:.5px;margin:0;}" +
  ".lb-subtitle{text-align:center;font-size:9pt;font-weight:700;margin:1mm 0 3mm;}" +
  ".lb-info{width:277mm;border-collapse:collapse;margin-bottom:3mm;font-size:9pt;}" +
  ".lb-info td{border:1px solid #000;padding:1.2mm 2mm;height:6.5mm;vertical-align:middle;}" +
  ".lb-info .lb-k{font-weight:700;white-space:nowrap;width:30mm;}" +
  ".lb-main{width:277mm;border-collapse:collapse;table-layout:fixed;}" +
  ".lb-main th{border:1px solid #000;font-size:7.5pt;font-weight:700;text-align:center;padding:1mm;background:#f1f1f1;}" +
  ".lb-main td{border:1px solid #000;font-size:8pt;line-height:1.2;padding:1mm 1.5mm;vertical-align:middle;overflow:hidden;word-wrap:break-word;overflow-wrap:anywhere;}" +
  ".lb-main td.lb-c{text-align:center;}" +
  ".lb-main .lb-sig{font-family:'Segoe Script','Bradley Hand','Lucida Handwriting','Snell Roundhand','Noteworthy','Comic Sans MS',cursive;font-style:italic;font-size:11pt;line-height:1.1;color:#1d3a8a;display:inline-block;transform:rotate(-3deg) skewX(-8deg);letter-spacing:-.2px;}" +
  ".lb-main .lb-img{max-height:6mm;max-width:28mm;object-fit:contain;display:block;margin:0 auto;}" +
  ".lb-main .lb-nm{font-size:6.5pt;line-height:1.1;margin-top:.4mm;}" +
  ".lb-sg{text-align:center;}" +
  ".lb-foot{position:absolute;left:0;right:0;bottom:0;text-align:center;font-size:8pt;}";

/** Extra css only for the on-screen preview (page look + horizontal scroll on small screens). */
export const LOGBOOK_PREVIEW_CSS =
  ".lb-preview .lb-page{margin:0 auto 20px;box-shadow:0 4px 18px rgba(13,27,54,.12);border:1px solid #cbd5e1;padding:6mm 8mm;height:auto;min-height:190mm;}";

function linesFor(text: string, cap: number): number {
  return Math.max(1, Math.ceil(text.length / cap));
}

/** How many 10.5 mm slots a row needs (long text makes a taller row). */
function slotsFor(e: LogbookEntry): number {
  const lines = Math.max(
    linesFor(e.topic, CAP_TOPIC),
    linesFor(e.subTopic, CAP_SUBTOPIC),
    linesFor(e.concept, CAP_CONCEPT),
  );
  const heightMm = lines * 3.6 + 2;
  return Math.min(LOGBOOK_ROWS_PER_PAGE, Math.max(1, Math.ceil(heightMm / ROW_MM)));
}

function signCell(name: string, signatureText: string, image = ""): string {
  if (!name) return `<td class="lb-sg">&nbsp;</td>`;
  const sig = image.startsWith("data:image/")
    ? `<img class="lb-img" src="${escapeHtml(image)}" alt="">`
    : signatureText
      ? `<span class="lb-sig">${escapeHtml(signatureText)}</span>`
      : "";
  return `<td class="lb-sg">${sig}<div class="lb-nm">${escapeHtml(name)}</div></td>`;
}

function entryRow(e: LogbookEntry, d: LogbookPrintData): string {
  const slots = slotsFor(e);
  return (
    `<tr style="height:${(slots * ROW_MM).toFixed(1)}mm">` +
    `<td>${escapeHtml(e.topic)}</td>` +
    `<td>${escapeHtml(e.subTopic)}</td>` +
    `<td class="lb-c">${escapeHtml(formatDMY(e.dateFrom))}</td>` +
    `<td class="lb-c">${escapeHtml(formatDMY(e.dateTo))}</td>` +
    `<td>${escapeHtml(e.concept)}</td>` +
    signCell(d.teacherName, signatureFromName(d.teacherName)) +
    signCell(d.hodName, signatureFromName(d.hodName)) +
    signCell(d.headOfSchoolName, signatureFromName(d.headOfSchoolName), d.headSignatureImage) +
    `</tr>`
  );
}

function blankRow(): string {
  return `<tr style="height:${ROW_MM}mm">${"<td>&nbsp;</td>".repeat(8)}</tr>`;
}

function pageHtml(d: LogbookPrintData, rows: string, pageNo: number, pageCount: number): string {
  return (
    `<div class="lb-page">` +
    `<div class="lb-title">SUBJECT LOGBOOK</div>` +
    `<div class="lb-subtitle">TEACHING PROGRAMME / SCHEME OF WORK IMPLEMENTATION RECORD</div>` +
    `<table class="lb-info"><tr>` +
    `<td class="lb-k">SCHOOL:</td><td>${escapeHtml(d.schoolName)}</td>` +
    `<td class="lb-k">ACADEMIC YEAR:</td><td style="width:45mm">${escapeHtml(d.academicYear)}</td>` +
    `</tr><tr>` +
    `<td class="lb-k">SUBJECT:</td><td>${escapeHtml(d.subject)}</td>` +
    `<td class="lb-k">CLASS / FORM:</td><td>${escapeHtml(d.className)}</td>` +
    `</tr></table>` +
    `<table class="lb-main">` +
    `<colgroup><col style="width:38mm"><col style="width:40mm"><col style="width:19mm"><col style="width:19mm"><col style="width:50mm"><col style="width:37mm"><col style="width:37mm"><col style="width:37mm"></colgroup>` +
    `<thead><tr style="height:9mm">` +
    `<th rowspan="2">TOPIC</th><th rowspan="2">SUB-TOPIC</th><th colspan="2">DATE</th>` +
    `<th rowspan="2">CONCEPT COVERED</th>` +
    `<th rowspan="2">SUBJECT TEACHER&#39;S REMARKS AND SIGNATURE</th>` +
    `<th rowspan="2">HEAD OF DEPARTMENT&#39;S REMARKS AND SIGNATURE</th>` +
    `<th rowspan="2">HEAD OF SCHOOL&#39;S REMARKS AND SIGNATURE</th>` +
    `</tr><tr style="height:5mm"><th>FROM</th><th>TO</th></tr></thead>` +
    `<tbody>${rows}</tbody></table>` +
    `<div class="lb-foot">SUBJECT LOGBOOK &nbsp;|&nbsp; Page ${pageNo} of ${pageCount}</div>` +
    `</div>`
  );
}

/** All pages of the logbook (filled rows first, then blank rows to the end of the last page). */
export function buildLogbookHtml(d: LogbookPrintData): string {
  const pages: string[][] = [[]];
  let used = 0;
  for (const e of d.entries) {
    const slots = slotsFor(e);
    if (used + slots > LOGBOOK_ROWS_PER_PAGE && pages[pages.length - 1].length > 0) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1].push(entryRow(e, d));
    used += slots;
  }
  for (; used < LOGBOOK_ROWS_PER_PAGE; used++) pages[pages.length - 1].push(blankRow());

  return pages.map((rows, i) => pageHtml(d, rows.join(""), i + 1, pages.length)).join("");
}

/** Open a clean window with only the logbook pages and the print css (A4 landscape). */
export function openLogbookPrintWindow(bodyHtml: string, title = "Subject Logbook"): void {
  const w = window.open("", "_blank", "width=1100,height=800");
  if (!w) {
    window.alert("Please allow pop-ups for this site, then try again.");
    return;
  }
  const css = `@page{size:A4 landscape;margin:9mm;}*{box-sizing:border-box;}body{margin:0;background:#fff;}${LOGBOOK_CSS}`;
  w.document.write(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${css}</style></head><body>${bodyHtml}</body></html>`,
  );
  w.document.close();
  w.focus();
  setTimeout(() => {
    w.print();
    w.close();
  }, 600);
}
