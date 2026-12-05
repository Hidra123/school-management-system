// ISAL (Individual Subject Attendance List, A4 portrait) and CAL (Collective Attendance List, A4 landscape).
// Pure functions: the SAME html + css is used for the on-screen preview and for the print window.
// Candidates are listed by examination number. Examination numbers can repeat between classes, so a list is
// always made for ONE class (the caller filters the students).
import { examDocHeaderHtml } from "@/lib/examLogisticsPrint";
import { escapeHtml, type ReportCardIdentity } from "@/lib/reportCardTemplate";

export const ATTENDANCE_API = "/api/exam-logistics/attendance-lists";

export type AttSubject = { id: number; name: string; code: string; isOptional: boolean };
export type AttStudent = { id: number; name: string; gender: "male" | "female"; examNumber: string | null; subjectIds: number[] };
export type AttClassRow = { id: number; name: string; section: string; studentCount: number; numberedCount: number };
export type AttMeta = { examTitle: string; district: string; centreNo: string };
export type AttendanceData = {
  classes: AttClassRow[];
  subjects: AttSubject[];
  students?: AttStudent[];
  meta?: AttMeta | null;
};

/** Rows that fit on one A4 page (row height 5.4 mm for ISAL, 6.2 mm for CAL). */
export const ISAL_ROWS_FIRST = 38;
export const ISAL_ROWS_FIRST_OFFICIAL = 33;
export const ISAL_ROWS_NEXT = 42;
export const CAL_ROWS = 18;
export const CAL_ROWS_OFFICIAL = 14;

export function classLabel(c: { name: string; section: string }): string {
  return c.section ? `${c.name} (${c.section})` : c.name;
}

/** "ROMBO DISTRICT COUNCIL" -> "ROMBO". */
export function councilDistrict(councilName: string | null | undefined): string {
  return (councilName ?? "").replace(/\s*(district\s+)?council\s*$/i, "").trim();
}

const WORDS: Record<string, string> = { "1": "ONE", "2": "TWO", "3": "THREE", "4": "FOUR", "5": "FIVE", "6": "SIX" };

/** "Form 4" -> "FORM FOUR", "Form 2 (A)" -> "FORM TWO (A)". Any other class name is only written in capitals. */
export function formLabel(className: string): string {
  const m = className.trim().match(/^(?:form|f)\s*([1-6]|one|two|three|four|five|six)\b\s*(.*)$/i);
  if (!m) return className.trim().toUpperCase();
  const key = m[1].toLowerCase();
  const word = WORDS[key] ?? key.toUpperCase();
  const rest = m[2].trim();
  return rest ? `FORM ${word} ${rest.toUpperCase()}` : `FORM ${word}`;
}

/** Split rows into pages: the first page may hold fewer rows (it carries the big header). */
export function chunkPages<T>(rows: readonly T[], first: number, next: number): T[][] {
  if (rows.length === 0) return [[]];
  const pages: T[][] = [rows.slice(0, first)];
  for (let i = first; i < rows.length; i += next) pages.push(rows.slice(i, i + next));
  return pages;
}

const sexLetter = (g: "male" | "female") => (g === "female" ? "F" : "M");

export const ATTENDANCE_LIST_CSS = `
.at-page{font-family:"Times New Roman",Times,serif;color:#000;break-inside:avoid;}
.at-titles{text-align:center;font-family:"Bookman Old Style",Georgia,serif;font-weight:700;font-size:14px;text-transform:uppercase;line-height:1.35;}
.at-titles .at-doc{border-bottom:1.5px solid #000;padding-bottom:1px;margin-bottom:5px;}
.at-fields{display:grid;grid-template-columns:1fr 1fr;gap:3px 22px;font-size:12px;margin-bottom:5px;}
.at-f{display:flex;align-items:baseline;gap:6px;}
.at-k{font-family:"Arial Narrow",Arial,sans-serif;font-weight:700;white-space:nowrap;text-transform:uppercase;min-width:27mm;text-align:right;}
.at-v{flex:1;border-bottom:1px solid #000;text-align:center;font-family:"Bookman Old Style",Georgia,serif;font-weight:700;min-height:15px;padding:0 3px;white-space:nowrap;overflow:hidden;}
.at-cont{font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:3px;}
.at-exam{border:1px solid #000;border-bottom:none;padding:2px 5px 3px;font-family:"Arial Narrow",Arial,sans-serif;font-size:11px;}
.at-exam h4{margin:0 0 1px;font-size:12px;font-weight:700;text-decoration:underline;}
.at-exline{display:flex;align-items:flex-end;gap:5px;margin:4px 0;white-space:nowrap;}
.at-exline .at-lab{min-width:38mm;}
.at-ln{display:inline-block;border-bottom:1px solid #000;height:11px;}
table.at-tbl{width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px;}
.at-tbl th,.at-tbl td{border:1px solid #000;padding:0 3px;}
.at-tbl th{font-family:Calibri,Arial,sans-serif;font-size:10.5px;font-weight:700;text-transform:uppercase;text-align:center;line-height:1.1;height:5.4mm;}
.at-tbl td{height:5.4mm;line-height:1;white-space:nowrap;overflow:hidden;}
.at-n{text-align:right;font-family:Calibri,Arial,sans-serif;}
.at-idx{font-family:Calibri,Arial,sans-serif;}
.at-sm{font-size:10px;}
.at-sex{text-align:center;font-weight:700;background:#f2f2f2;}
.at-foot{margin-top:6px;font-family:Calibri,Arial,sans-serif;font-size:11px;font-weight:700;display:grid;gap:7px;}
.at-frow{display:flex;align-items:flex-end;gap:6px;white-space:nowrap;}
.at-frow .at-sp{flex:1;}
.at-fl{display:inline-block;border-bottom:1px solid #000;height:11px;}
.at-pg{font-size:10px;font-weight:400;}
.at-cal-fields{display:grid;grid-template-columns:2.3fr 1.3fr 1fr;gap:3px 14px;margin:2px 0 5px;font-size:12px;}
.at-cal-fields .at-k{min-width:30mm;}
.at-date{font-family:"Bookman Old Style",Georgia,serif;font-weight:700;font-size:13px;text-align:center;text-transform:uppercase;align-self:center;}
table.at-cal th{height:6.2mm;}
table.at-cal th.at-vh{height:38mm;padding:0;vertical-align:bottom;}
.at-v90{writing-mode:vertical-rl;transform:rotate(180deg);white-space:nowrap;font-family:"Arial Narrow",Arial,sans-serif;font-size:9.5px;font-weight:700;margin:0 auto;padding:3px 0;}
.at-v90.at-xs{font-size:8px;}
table.at-cal td{height:6.2mm;}
.at-na{background:#d4d4d4;}
.at-calfoot{margin-top:6px;display:flex;justify-content:space-between;align-items:flex-end;gap:12px;font-family:Arial,Helvetica,sans-serif;font-size:10.5px;}
.at-calfoot div{line-height:1.6;}
.at-calfoot .at-r{text-align:right;}
.at-note{font-size:9px;color:#333;}
.at-preview .at-page{background:#fff;margin:0 auto 14px;box-shadow:0 4px 18px rgba(13,27,54,.12);padding:8mm;}
.at-preview.at-portrait .at-page{width:210mm;}
.at-preview.at-landscape .at-page{width:297mm;}
`;

function field(k: string, v: string): string {
  return `<div class="at-f"><span class="at-k">${escapeHtml(k)}</span><span class="at-v">${escapeHtml(v)}</span></div>`;
}

const line = (w: string) => `<span class="at-fl" style="width:${w}"></span>`;

export type IsalArgs = {
  identity: ReportCardIdentity | null;
  official: boolean;
  examTitle: string;
  schoolName: string;
  district: string;
  formText: string;
  centreNo: string;
  subjectName: string;
  code: string;
  students: readonly AttStudent[];
};

const ISAL_DOC_TITLE = "INDIVIDUAL SUBJECT ATTENDANCE LIST (ISAL)";

/** All pages of one subject's ISAL (A4 portrait). */
export function isalPagesHtml(a: IsalArgs): string {
  const e = escapeHtml;
  const first = a.official ? ISAL_ROWS_FIRST_OFFICIAL : ISAL_ROWS_FIRST;
  const pages = chunkPages(a.students, first, ISAL_ROWS_NEXT);
  let count = 0;

  const top = a.official
    ? examDocHeaderHtml(a.identity, ISAL_DOC_TITLE) + `<div class="at-titles"><div class="at-doc">${e(a.examTitle)}</div></div>`
    : `<div class="at-titles"><div>${e(a.examTitle)}</div><div class="at-doc">${ISAL_DOC_TITLE}</div></div>`;

  const fields =
    `<div class="at-fields">` +
    field("School name:", a.schoolName) +
    field("Form:", a.formText) +
    field("District:", a.district) +
    field("Centre No:", a.centreNo) +
    field("Subject:", a.subjectName) +
    field("Code No:", a.code) +
    `</div>`;

  const examiner =
    `<div class="at-exam"><h4>FOR EXAMINER'S ONLY:</h4>` +
    [`MARKER'S NAME:`, `CHECKER'S NAME:`, `CHAIR PERSON'S NAME:`]
      .map((l) => `<div class="at-exline"><span class="at-lab">${l}</span><span class="at-ln" style="flex:1"></span><span>INITIAL</span>${line("26mm")}<span>DATE</span>${line("30mm")}</div>`)
      .join("") +
    `</div>`;

  const thead =
    `<colgroup><col style="width:5%"><col style="width:14%"><col style="width:36%"><col style="width:5%"><col style="width:17%"><col style="width:12%"><col style="width:11%"></colgroup>` +
    `<thead><tr><th rowspan="2">S/ №</th><th rowspan="2">CANDIDATE INDEX №</th><th rowspan="2">CANDIDATE NAME</th><th rowspan="2">SEX</th>` +
    `<th rowspan="2">CANDIDATE'S SIGNATURE</th><th colspan="2">FOR EXAMINERS USE ONLY</th></tr><tr><th>MARKS</th><th>REMARKS</th></tr></thead>`;

  return pages
    .map((rows, p) => {
      const body = rows
        .map((s) => {
          count += 1;
          return (
            `<tr><td class="at-n">${count}</td><td class="at-idx">${e(s.examNumber ?? "")}</td>` +
            `<td class="${s.name.length > 30 ? "at-sm" : ""}">${e(s.name)}</td><td class="at-sex">${sexLetter(s.gender)}</td><td></td><td></td><td></td></tr>`
          );
        })
        .join("");
      const cont =
        p === 0 ? "" : `<div class="at-cont">${e(a.subjectName)}${a.code ? ` (${e(a.code)})` : ""} · ${e(a.formText)} · ${e(a.examTitle)} · continued</div>`;
      const footer =
        `<div class="at-foot">` +
        `<div class="at-frow"><span>Total No: of Absentees:</span>${line("45mm")}<span class="at-sp"></span><span class="at-pg">Page ${p + 1} of ${pages.length}</span></div>` +
        `<div class="at-frow"><span>Name of H/M</span>${line("85mm")}<span>Signature</span>${line("45mm")}</div>` +
        `<div class="at-frow"><span>Mob No:</span>${line("45mm")}<span>School stamp</span>${line("50mm")}<span class="at-sp"></span><span>Date</span>${line("34mm")}</div>` +
        `</div>`;
      return (
        `<div class="xl-page at-page">${p === 0 ? top + fields : cont}${examiner}` +
        `<table class="at-tbl">${thead}<tbody>${body}</tbody></table>${footer}</div>`
      );
    })
    .join("");
}

export type CalArgs = {
  identity: ReportCardIdentity | null;
  official: boolean;
  examTitle: string;
  schoolName: string;
  district: string;
  region: string;
  centreNo: string;
  dateText: string;
  subjects: readonly AttSubject[];
  students: readonly AttStudent[];
};

const CAL_DOC_TITLE = "COLLECTIVE ATTENDANCE LIST (CAL)";

/** All pages of the class's CAL (A4 landscape). Shaded cells = the candidate is not registered for that (optional) subject. */
export function calPagesHtml(a: CalArgs): string {
  const e = escapeHtml;
  const pages = chunkPages(a.students, a.official ? CAL_ROWS_OFFICIAL : CAL_ROWS, a.official ? CAL_ROWS_OFFICIAL : CAL_ROWS);
  const n = Math.max(a.subjects.length, 1);
  const subjW = Math.min(14, Math.max(6.5, 140 / n));
  let count = 0;
  let anyNa = false;

  const top =
    (a.official
      ? examDocHeaderHtml(a.identity, CAL_DOC_TITLE) + `<div class="at-titles"><div>${e(a.examTitle)}</div></div>`
      : `<div class="at-titles"><div>${e(a.examTitle)}</div><div>${CAL_DOC_TITLE}</div></div>`) +
    `<div class="at-cal-fields">` +
    field("Name of school:", a.schoolName) +
    field("Centre No:", a.centreNo) +
    `<div class="at-date">${e(a.dateText)}</div>` +
    field("District:", a.district) +
    field("Region:", a.region) +
    `<div></div></div>`;

  const colgroup =
    `<colgroup><col style="width:9mm"><col style="width:23mm"><col><col style="width:8mm">` +
    a.subjects.map(() => `<col style="width:${subjW.toFixed(1)}mm">`).join("") +
    `<col style="width:30mm"></colgroup>`;
  const vh = (text: string, extra = "") =>
    `<th class="at-vh"><div class="at-v90 ${text.length > 24 ? "at-xs" : ""} ${extra}">${e(text)}</div></th>`;
  const thead =
    `<thead><tr><th class="at-vh" style="vertical-align:bottom">S /№</th>${vh("INDEX №.")}<th class="at-vh">CANDIDATE'S NAME</th>${vh("SEX")}` +
    a.subjects.map((s) => vh(s.name)).join("") +
    vh("Candidate's Signature") +
    `</tr></thead>`;

  const pagesHtml = pages.map((rows, p) => {
    const body = rows
      .map((s) => {
        count += 1;
        const cells = a.subjects
          .map((sub) => {
            const registered = s.subjectIds.includes(sub.id);
            if (!registered) anyNa = true;
            return registered ? "<td></td>" : `<td class="at-na"></td>`;
          })
          .join("");
        return (
          `<tr><td class="at-n">${count}</td><td class="at-idx">${e(s.examNumber ?? "")}</td>` +
          `<td class="${s.name.length > 32 ? "at-sm" : ""}">${e(s.name)}</td><td class="at-sex">${sexLetter(s.gender)}</td>${cells}<td></td></tr>`
        );
      })
      .join("");
    return { body, p };
  });

  // The shaded-cells note is only printed when at least one candidate is not registered for a listed subject.
  return pagesHtml
    .map(
      ({ body, p }) =>
        `<div class="xl-page at-page">${top}<table class="at-tbl at-cal">${colgroup}${thead}<tbody>${body}</tbody></table>` +
        `<div class="at-calfoot"><div>DECLARATION: I certify that the Information given in this form is correct<br>Tel.No. HOS ${line("80mm")}` +
        `${anyNa ? `<br><span class="at-note">Shaded cell = candidate is not registered for that subject.</span>` : ""}</div>` +
        `<div class="at-pg">Page ${p + 1} of ${pages.length}</div>` +
        `<div class="at-r">${line("55mm")} Date:${line("38mm")}<br>Name and Signature of Head of School (Stamp required)</div></div></div>`,
    )
    .join("");
}
