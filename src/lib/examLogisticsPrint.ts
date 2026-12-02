// Shared printing helpers for Exam Logistics & Cards (ID cards, ISAL, CAL, answer booklet, sitting plan).
// Same approach as Report Cards and Logbook: open a clean window with only the document + print CSS.
import { documentHeaderLines } from "@/lib/documentHeader";
import { escapeHtml, type ReportCardIdentity } from "@/lib/reportCardTemplate";

export type PrintOrientation = "portrait" | "landscape";

/** Base CSS shared by all exam-logistics documents (class prefix: xl-). */
export const EXAM_LOGISTICS_BASE_CSS = `
.xl-page{page-break-after:always;font-family:Arial,Helvetica,sans-serif;color:#111;}
.xl-page:last-child{page-break-after:auto;}
.xl-hd{text-align:center;line-height:1.25;margin-bottom:6px;}
.xl-hd-row{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.xl-hd-mid{flex:1;}
.xl-hd-logo{width:62px;height:62px;object-fit:contain;}
.xl-hd-logo-empty{width:62px;height:62px;}
.xl-hd-line{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.3px;}
.xl-hd-school{font-size:15px;font-weight:800;text-transform:uppercase;margin-top:2px;}
.xl-hd-title{font-size:13px;font-weight:800;text-transform:uppercase;margin-top:5px;text-decoration:underline;}
table.xl-table{width:100%;border-collapse:collapse;font-size:11px;}
table.xl-table th,table.xl-table td{border:1px solid #111;padding:4px 6px;text-align:left;}
table.xl-table th{background:#eee;text-transform:uppercase;font-size:10px;}
`;

/**
 * Official document header: logos, the 3 Document Header lines from Admin Settings,
 * council, school name and the document title. Empty lines are not printed.
 */
export function examDocHeaderHtml(identity: ReportCardIdentity | null, title: string): string {
  const e = escapeHtml;
  const logo = (data: string | undefined) =>
    data ? `<img class="xl-hd-logo" src="${e(data)}" alt="" />` : `<div class="xl-hd-logo-empty"></div>`;
  const lines = documentHeaderLines(identity).map((l) => `<div class="xl-hd-line">${e(l)}</div>`).join("");
  const council = identity?.councilName ? `<div class="xl-hd-line">${e(identity.councilName)}</div>` : "";
  const school = identity?.schoolName ? `<div class="xl-hd-school">${e(identity.schoolName)}</div>` : "";
  return (
    `<div class="xl-hd"><div class="xl-hd-row">${logo(identity?.logoLeftData)}` +
    `<div class="xl-hd-mid">${lines}${council}${school}</div>${logo(identity?.logoRightData)}</div>` +
    `<div class="xl-hd-title">${e(title)}</div></div>`
  );
}

/** Open a clean window with only the document HTML and print CSS, then print. */
export function openExamLogisticsPrintWindow(
  bodyHtml: string,
  opts: { title: string; orientation?: PrintOrientation; extraCss?: string; margin?: string } = { title: "Exam Document" },
): void {
  const w = window.open("", "_blank", opts.orientation === "landscape" ? "width=1100,height=800" : "width=900,height=700");
  if (!w) {
    window.alert("Please allow pop-ups for this site, then try again.");
    return;
  }
  const css =
    `@page{size:A4 ${opts.orientation ?? "portrait"};margin:${opts.margin ?? "10mm"};}` +
    `*{box-sizing:border-box;}body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;}` +
    `${EXAM_LOGISTICS_BASE_CSS}${opts.extraCss ?? ""}`;
  w.document.write(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(opts.title)}</title><style>${css}</style></head><body>${bodyHtml}</body></html>`,
  );
  w.document.close();
  w.focus();
  setTimeout(() => {
    w.print();
    w.close();
  }, 600);
}
