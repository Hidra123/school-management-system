// Student Progress Report (A4 portrait, one card per page, English).
// The SAME html + css string is used for the on-screen preview and for the print window,
// so what you see is exactly what prints. Logos, names and signatures come from Admin Settings.

import { documentHeaderLines } from "@/lib/documentHeader";

export type ReportCardIdentity = {
  schoolName: string;
  councilName: string;
  motto: string;
  headOfSchoolName: string;
  academicMasterName: string;
  headSignatureData: string;
  academicSignatureData: string;
  logoLeftData: string;
  logoRightData: string;
  // Document header lines from Admin Settings (optional: missing = default text).
  headerLine1?: string;
  headerLine2?: string;
  headerLine3?: string;
};

export type ReportCardData = {
  student: { id: number; name: string; gender: string; admissionNo: string };
  className: string;
  section: string;
  examName: string;
  academicYear: string;
  classTeacherName: string;
  subjectRows: { subjectId: number; subjectName: string; score: number; grade: string; remark: string; points: number }[];
  total: number;
  totalPoints: number;
  average: number;
  overallGrade: string;
  overallRemark: string;
  division: string;
  position: number;
  outOf: number;
  /** 10 behaviour levels in criteria order ("" = not rated), or null when the Class Teacher has not submitted yet. */
  behavior: string[] | null;
};

export type ReportCardSet = {
  className: string;
  section: string;
  examName: string;
  academicYear: string;
  classTeacherName: string;
  criteria: string[];
  levels: string[];
  withoutScores: number;
  behaviorSubmitted: number;
  cards: ReportCardData[];
};

export const REPORT_CARD_CSS =
  ".rc-card-page{width:190mm;max-width:100%;background:#fff;color:#111;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.3;box-sizing:border-box;border:2px solid #1e293b;border-radius:8px;padding:12px;page-break-after:always;break-after:page;page-break-inside:avoid;}" +
  ".rc-card-page *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;}" +
  ".rc-card-page:last-child{page-break-after:auto;break-after:auto;}" +
  ".rc-hd{background:#f8fafc;border-radius:6px 6px 0 0;padding:8px 8px 4px;margin-bottom:10px;border-bottom:3px solid #1f3864;}" +
  ".rc-hd-top{display:flex;align-items:center;justify-content:space-between;gap:8px;}" +
  ".rc-logo-box{flex:0 0 84px;height:84px;display:flex;align-items:center;justify-content:center;}" +
  ".rc-logo-box img{max-height:100%;max-width:100%;object-fit:contain;}" +
  ".rc-hd-txt{flex:1;text-align:center;font-size:12.5px;line-height:1.25;}" +
  ".rc-hd-txt .rc-m{font-weight:700;text-transform:uppercase;}" +
  ".rc-hd-txt .rc-sch{font-weight:700;color:#1f3864;font-size:21px;margin:4px 0 1px;letter-spacing:.2px;text-transform:uppercase;}" +
  ".rc-hd-txt .rc-mt{font-style:italic;font-size:11.5px;}" +
  ".rc-rpt{text-align:center;font-weight:700;font-size:12.5px;margin:9px 0 5px;}" +
  ".rc-exam{text-align:center;margin:0 0 6px;}.rc-exam span{display:inline-block;border:2px solid #1f3864;border-radius:10px;color:#1f3864;background:#dbe7f7;background:linear-gradient(180deg,#eaf1fb,#cfe0f5);font-weight:700;font-size:12.5px;padding:5px 22px;box-shadow:0 1px 0 rgba(31,56,100,.25);}" +
  ".rc-info{width:100%;border-collapse:collapse;margin-bottom:9px;}" +
  ".rc-info td{border:1px solid #1e293b;padding:6px 10px;font-size:12px;width:50%;}" +
  ".rc-subj{width:100%;border-collapse:collapse;margin-bottom:9px;}" +
  ".rc-subj th{background:#e2e8f0;border:1px solid #1e293b;text-align:center;font-size:10.5px;padding:5px 6px;text-transform:uppercase;font-weight:700;}" +
  ".rc-subj td{border:1px solid #1e293b;padding:3.5px 7px;text-align:center;font-size:11.5px;}" +
  ".rc-subj th:first-child,.rc-subj td:first-child{text-align:left;}" +
  ".rc-subj td:first-child{font-weight:700;}" +
  ".rc-g-A{color:#15803d;font-weight:700;}.rc-g-B{color:#1d4ed8;font-weight:700;}.rc-g-C{color:#a16207;font-weight:700;}.rc-g-D{color:#b45309;font-weight:700;}.rc-g-F{color:#b91c1c;font-weight:700;}" +
  ".rc-subj tr.rc-total td{background:#e2e8f0;font-weight:700;border-top:2px solid #1e293b;}" +
  ".rc-sum{border:2px solid #1e293b;border-radius:8px;background:#e2e8f0;text-align:center;font-weight:700;font-size:12.5px;padding:9px;margin-bottom:9px;}" +
  ".rc-beh{width:100%;border-collapse:collapse;margin-bottom:9px;table-layout:fixed;}" +
  ".rc-beh th.rc-beh-hd{background:#e2e8f0;text-align:left;font-size:10.5px;padding:6px 8px;border:1px solid #1e293b;}" +
  ".rc-beh th.rc-bc{font-size:7.5px;padding:3px 2px;border:1px solid #1e293b;background:#f8fafc;text-align:center;}" +
  ".rc-beh td{font-size:8px;font-weight:700;text-align:center;padding:4px 2px;border:1px solid #1e293b;}" +
  ".rc-b0{color:#15803d;}.rc-b1{color:#1d4ed8;}.rc-b2{color:#a16207;}.rc-b3{color:#b91c1c;}.rc-b-{color:#64748b;}" +
  ".rc-cmts{display:flex;gap:10px;margin-bottom:6px;}" +
  ".rc-cbox{flex:1;border:1.5px solid #1e293b;border-radius:8px;padding:8px 10px;min-height:96px;font-size:11px;}" +
  ".rc-cbox h4{font-size:10.5px;text-decoration:underline;margin:0 0 6px;}" +
  ".rc-cbox p{line-height:1.5;margin:0;}" +
  ".rc-sign{display:flex;justify-content:space-between;gap:20px;margin-top:6px;padding-top:6px;border-top:2px solid #1e293b;}" +
  ".rc-sbox{width:48%;text-align:center;display:flex;flex-direction:column;align-items:center;}" +
  ".rc-stamp{height:58px;display:flex;align-items:center;justify-content:center;margin-bottom:2px;}" +
  ".rc-stamp img{max-height:100%;max-width:190px;object-fit:contain;}" +
  ".rc-sline{width:62%;border-top:3px solid #1f3864;margin:2px 0 6px;}" +
  ".rc-sname{font-weight:800;font-size:12.5px;min-height:15px;}" +
  ".rc-stitle{font-size:11px;color:#444;margin-top:1px;}" +
  ".rc-foot{border-top:1px solid #cbd5e1;text-align:center;font-style:italic;font-size:9.5px;color:#475569;padding-top:6px;margin-top:8px;}";

/** Extra rules for the on-screen preview only. */
export const REPORT_CARD_PREVIEW_CSS = ".rc-preview .rc-card-page{margin:0 auto 20px;box-shadow:0 4px 18px rgba(13,27,54,.1);overflow-x:auto;}";

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Only embed images that really are image data URLs (logos / signatures from Admin Settings). */
function imageTag(src: string, cssClass = ""): string {
  return src.startsWith("data:image/") ? `<img${cssClass ? ` class="${cssClass}"` : ""} src="${escapeHtml(src)}" alt="">` : "";
}

function firstName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first ? first.charAt(0).toUpperCase() + first.slice(1).toLowerCase() : "Student";
}

/** Academic Master's comment, written from the student's average. */
export function academicComment(name: string, avg: number, division: string): string {
  const n = firstName(name);
  const a = avg.toFixed(1);
  const dv = division && division !== "—" ? ` with Division ${division}` : "";
  if (avg >= 75) return `Congratulations ${n}${dv}! An average of ${a}% shows outstanding effort and discipline. Keep working hard and be a role model to your classmates.`;
  if (avg >= 65) return `Well done ${n}${dv}! An average of ${a}% reflects your strong effort. There is still room to rise: focus on the subjects with lower marks and you will do even better in the next exam.`;
  if (avg >= 45) return `${n}, you have done well with an average of ${a}%. Put in more effort, especially in the subjects with lower marks, to move up a level in the next exam.`;
  if (avg >= 30) return `${n}, your results (average ${a}%) need more effort. Study every day and ask your teachers for help in the subjects you find difficult.`;
  return `${n}, your results (average ${a}%) are not satisfactory. You need to change your study habits, attend all lessons and work closely with teachers and parents to improve.`;
}

/** Head of School's comment, written from the student's average. */
export function headComment(name: string, avg: number, division: string): string {
  const n = firstName(name);
  const a = avg.toFixed(1);
  const dv = division && division !== "—" ? ` Division ${division} result and` : "";
  if (avg >= 75) return `Congratulations ${n}! The school is proud of your${dv} average of ${a}%. Keep up the spirit of hard work and respect for your teachers; great success awaits you.`;
  if (avg >= 65) return `Well done ${n}! The school is proud of your${dv} average of ${a}%. Keep up your commitment and keep learning from your teachers; great success awaits you.`;
  if (avg >= 45) return `Well done for your effort, ${n}. An average of ${a}% is good; keep working hard and follow your teachers' advice to reach a higher level.`;
  if (avg >= 30) return `${n}, the school encourages you to put in more effort. An average of ${a}% can be improved through hard work and discipline.`;
  return `${n}, the school asks you to work harder. Parents and teachers will work with you so that your results improve.`;
}

function examTitle(name: string): string {
  const n = name.trim();
  return /assessment$/i.test(n) ? n : `${n} Assessment`.trim();
}

/** Build ONE report card as an html string. */
export function buildReportCardHtml(card: ReportCardData, identity: ReportCardIdentity, criteria: string[], levels: string[]): string {
  const e = escapeHtml;
  const avg = Number(card.average) || 0;
  const className = `${card.className}${card.section ? ` ${card.section}` : ""}`;

  const rows = card.subjectRows
    .map((s) => {
      const c = `rc-g-${s.grade}`;
      return `<tr><td>${e(s.subjectName)}</td><td class="${c}">${e(s.score)}</td><td class="${c}">${e(s.grade)}</td><td>${e(s.points)}</td><td>${e(s.remark)}</td></tr>`;
    })
    .join("");

  const behHead = criteria.map((c) => `<th class="rc-bc">${e(c)}</th>`).join("");
  const behVals = criteria
    .map((_, i) => {
      const v = card.behavior?.[i] ?? "";
      const k = levels.indexOf(v);
      return `<td class="rc-b${k >= 0 ? k : "-"}">${v ? e(v) : "—"}</td>`;
    })
    .join("");

  const sbox = (name: string, title: string, sign: string) =>
    `<div class="rc-sbox"><div class="rc-stamp">${imageTag(sign)}</div><div class="rc-sline"></div><div class="rc-sname">${e(name)}</div><div class="rc-stitle">${e(title)}</div></div>`;

  return (
    `<div class="rc-card-page">` +
    `<div class="rc-hd"><div class="rc-hd-top">` +
    `<div class="rc-logo-box">${imageTag(identity.logoLeftData)}</div>` +
    `<div class="rc-hd-txt">` +
    documentHeaderLines(identity).map((line) => `<div class="rc-m">${e(line)}</div>`).join("") +
    (identity.councilName ? `<div class="rc-m">${e(identity.councilName)}</div>` : "") +
    `<div class="rc-sch">${e(identity.schoolName)}</div>` +
    (identity.motto ? `<div class="rc-mt">\u201C${e(identity.motto)}\u201D</div>` : "") +
    `</div>` +
    `<div class="rc-logo-box">${imageTag(identity.logoRightData)}</div>` +
    `</div>` +
    `<div class="rc-rpt">STUDENT PROGRESS REPORT</div>` +
    `<div class="rc-exam"><span>\u201C${e(examTitle(card.examName))}\u201D</span></div>` +
    `</div>` +
    `<table class="rc-info"><tbody>` +
    `<tr><td>Student Name: <b>${e(card.student.name)}</b></td><td>Class: <b>${e(className)}</b></td></tr>` +
    `<tr><td>Admission No.: <b>${e(card.student.admissionNo)}</b></td><td>Position: <b>${card.position} out of ${card.outOf}</b></td></tr>` +
    `</tbody></table>` +
    `<table class="rc-subj"><thead><tr><th>SUBJECT</th><th style="width:14%">SCORE</th><th style="width:12%">GRADE</th><th style="width:12%">POINTS</th><th style="width:26%">REMARKS</th></tr></thead><tbody>` +
    rows +
    `<tr class="rc-total"><td>TOTAL (${card.subjectRows.length} subjects)</td><td>${e(card.total)}</td><td class="rc-g-${card.overallGrade}">${e(card.overallGrade)}</td><td>${e(card.totalPoints)}</td><td>${e(card.overallRemark)}</td></tr>` +
    `</tbody></table>` +
    `<div class="rc-sum">Average: ${avg.toFixed(1)}%&nbsp; | &nbsp;Grade: ${e(card.overallGrade)}&nbsp; | &nbsp;Points: ${e(card.totalPoints)}&nbsp; | &nbsp;Division: ${e(card.division)}&nbsp; | &nbsp;Position: ${card.position} / ${card.outOf}</div>` +
    `<table class="rc-beh"><thead><tr><th class="rc-beh-hd" colspan="${criteria.length}"><b>STUDENT BEHAVIOUR ASSESSMENT</b> \u2014 Class Teacher: <b>${card.classTeacherName ? e(card.classTeacherName) : "—"}</b></th></tr><tr>${behHead}</tr></thead>` +
    `<tbody><tr>${behVals}</tr></tbody></table>` +
    `<div class="rc-cmts">` +
    `<div class="rc-cbox"><h4>ACADEMIC MASTER&#39;S COMMENT:</h4><p>${e(academicComment(card.student.name, avg, card.division))}</p></div>` +
    `<div class="rc-cbox"><h4>HEAD OF SCHOOL&#39;S COMMENT:</h4><p>${e(headComment(card.student.name, avg, card.division))}</p></div>` +
    `</div>` +
    `<div class="rc-sign">${sbox(identity.academicMasterName, "Academic Master", identity.academicSignatureData)}${sbox(identity.headOfSchoolName, "Head of School", identity.headSignatureData)}</div>` +
    (identity.schoolName ? `<div class="rc-foot"><b>${e(identity.schoolName)}</b>${identity.motto ? `: ${e(identity.motto)}` : ""}</div>` : "") +
    `</div>`
  );
}

/** Open a clean window with only the cards and the print CSS (A4 portrait, one card per page). */
export function openReportCardPrintWindow(bodyHtml: string, title = "Student Progress Reports"): void {
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) {
    window.alert("Please allow pop-ups for this site, then try again.");
    return;
  }
  const css = `@page{size:A4 portrait;margin:10mm;}*{box-sizing:border-box;}body{margin:0;background:#fff;}${REPORT_CARD_CSS}`;
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${css}</style></head><body>${bodyHtml}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => {
    w.print();
    w.close();
  }, 600);
}
