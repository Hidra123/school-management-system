// Examination Answer Booklet pages (A4 portrait, one ruled page each).
//   "index": Form 2 and Form 4  -> SUBJECT NAME ..... INDEX NUMBER .....
//   "name" : Form 1 and Form 3  -> SUBJECT NAME ..... STUDENT NAME .....
// The dotted lines can be left blank (candidates write them) or filled in for each student.
import { escapeHtml } from "@/lib/reportCardTemplate";

export type BookletVariant = "index" | "name";

export const BOOKLET_VARIANTS: { key: BookletVariant; label: string; second: string }[] = [
  { key: "index", label: "Form 2 & Form 4 (Subject name + Index number)", second: "INDEX NUMBER" },
  { key: "name", label: "Form 1 & Form 3 (Subject name + Student name)", second: "STUDENT NAME" },
];

/** Ruled lines on one page. */
export const BOOKLET_LINES = 52;
export const BOOKLET_MAX_PAGES = 40;
/** Largest number of pages one print job may hold (keeps the print window fast). */
export const BOOKLET_MAX_TOTAL = 600;

export type BookletFill = { subject: string; value: string };

/** Form 1 / 3 -> "name"; Form 2 / 4 -> "index"; anything else -> null (keep the current choice). */
export function guessBookletVariant(className: string): BookletVariant | null {
  const m = className.trim().match(/^(?:form|f)\s*([1-6]|one|two|three|four|five|six)\b/i);
  if (!m) return null;
  const k = m[1].toLowerCase();
  const num = Number(k) || ["", "one", "two", "three", "four", "five", "six"].indexOf(k);
  if (num === 1 || num === 3) return "name";
  if (num === 2 || num === 4) return "index";
  return null;
}

export const ANSWER_BOOKLET_CSS = `
.ab-page{font-family:Calibri,Arial,sans-serif;color:#000;}
.ab-head{display:flex;align-items:flex-end;font-size:12px;height:7mm;padding-bottom:1px;}
.ab-h{display:flex;align-items:flex-end;white-space:nowrap;}
.ab-h + .ab-h{margin-left:10mm;}
.ab-dots{flex:1;border-bottom:1.6px dotted #000;min-height:14px;margin-left:5px;text-align:center;font-weight:700;padding:0 2px;overflow:hidden;white-space:nowrap;}
table.ab-tbl{width:100%;border-collapse:collapse;table-layout:fixed;}
.ab-tbl td{border:1px solid #000;height:5mm;padding:0;}
.ab-preview .ab-page{background:#fff;width:198mm;margin:0 auto 14px;padding:4mm;box-shadow:0 4px 18px rgba(13,27,54,.12);}
`;

/** One ruled page with the heading line. */
export function answerBookletPageHtml(variant: BookletVariant, fill?: BookletFill | null): string {
  const e = escapeHtml;
  const second = BOOKLET_VARIANTS.find((v) => v.key === variant)?.second ?? "INDEX NUMBER";
  // The name needs more room than an index number.
  const [w1, w2] = variant === "index" ? ["54%", "36%"] : ["38%", "52%"];
  const rows = `<tr><td style="width:8mm"></td><td></td><td style="width:8mm"></td></tr>`.repeat(BOOKLET_LINES);
  return (
    `<div class="xl-page ab-page"><div class="ab-head">` +
    `<div class="ab-h" style="width:${w1}"><span>SUBJECT NAME:</span><span class="ab-dots">${e(fill?.subject ?? "")}</span></div>` +
    `<div class="ab-h" style="width:${w2}"><span>${second}</span><span class="ab-dots">${e(fill?.value ?? "")}</span></div></div>` +
    `<table class="ab-tbl"><colgroup><col style="width:8mm"><col><col style="width:8mm"></colgroup><tbody>${rows}</tbody></table></div>`
  );
}

/**
 * pagesEach pages for every entry in fills (one entry = one booklet). Pass [null] for blank pages
 * (then pagesEach is the number of blank pages).
 */
export function answerBookletHtml(variant: BookletVariant, pagesEach: number, fills: readonly (BookletFill | null)[]): string {
  const out: string[] = [];
  for (const fill of fills) for (let i = 0; i < pagesEach; i++) out.push(answerBookletPageHtml(variant, fill));
  return out.join("");
}
