"use client";

import { useMemo, useState } from "react";
import { Loader, btnPrimary, inputCls } from "@/components/ui";
import { ATTENDANCE_API, classLabel, type AttendanceData } from "@/lib/attendanceListTemplate";
import {
  ANSWER_BOOKLET_CSS,
  BOOKLET_MAX_PAGES,
  BOOKLET_MAX_TOTAL,
  BOOKLET_VARIANTS,
  answerBookletHtml,
  answerBookletPageHtml,
  guessBookletVariant,
  type BookletFill,
  type BookletVariant,
} from "@/lib/answerBookletTemplate";
import { EXAM_LOGISTICS_BASE_CSS, openExamLogisticsPrintWindow } from "@/lib/examLogisticsPrint";
import { useFetch } from "@/lib/utils";

/**
 * Exam Logistics → Answer Booklet. Ruled A4 answer pages with the heading line:
 *   Form 2 & Form 4: Subject name + Index number      Form 1 & Form 3: Subject name + Student name
 * Blank (candidates fill the dotted lines) or filled in for every student of a class.
 */
export default function AnswerBookletTab() {
  const baseFetch = useFetch<AttendanceData>(ATTENDANCE_API);
  const [variant, setVariant] = useState<BookletVariant>("index");
  const [pages, setPages] = useState("2");
  const [classId, setClassId] = useState(""); // "" = blank pages
  const [subjectId, setSubjectId] = useState("");
  const rosterFetch = useFetch<AttendanceData>(classId ? `${ATTENDANCE_API}?classId=${classId}` : null);

  const students = useMemo(() => rosterFetch.data?.students ?? [], [rosterFetch.data]);
  const subjects = baseFetch.data?.subjects ?? [];
  const classes = baseFetch.data?.classes ?? [];
  const cls = classes.find((c) => String(c.id) === classId) ?? null;
  const subjectName = subjects.find((s) => String(s.id) === subjectId)?.name ?? "";
  const filled = classId !== "";
  const unnumbered = students.filter((s) => !s.examNumber).length;
  const needsNumbers = filled && variant === "index" && unnumbered > 0;

  const pagesN = Number(pages);
  const pagesOk = Number.isInteger(pagesN) && pagesN >= 1 && pagesN <= BOOKLET_MAX_PAGES;
  const bookletCount = filled ? students.length : 1;
  const totalPages = pagesOk ? pagesN * bookletCount : 0;
  const tooMany = totalPages > BOOKLET_MAX_TOTAL;

  const fills: (BookletFill | null)[] = filled
    ? students.map((s) => ({ subject: subjectName, value: variant === "index" ? (s.examNumber ?? "") : s.name }))
    : [null];

  const canPrint = pagesOk && !tooMany && !needsNumbers && (!filled || (rosterFetch.data !== null && students.length > 0));

  function print() {
    if (!canPrint) return;
    openExamLogisticsPrintWindow(answerBookletHtml(variant, pagesN, fills), {
      title: filled && cls ? `Answer Booklets ${classLabel(cls)}` : "Answer Booklet",
      orientation: "portrait",
      extraCss: ANSWER_BOOKLET_CSS,
      margin: "8mm 6mm",
    });
  }

  function chooseClass(id: string) {
    setClassId(id);
    const c = classes.find((x) => String(x.id) === id);
    const guess = c ? guessBookletVariant(c.name) : null;
    if (guess) setVariant(guess); // Form 1/3 -> student name, Form 2/4 -> index number (can still be changed)
  }

  if (baseFetch.loading && !baseFetch.data) return <Loader />;
  if (baseFetch.error) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{baseFetch.error}</p>;

  const firstFill = fills[0] ?? null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">Heading line</span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {BOOKLET_VARIANTS.map((v) => (
              <label
                key={v.key}
                className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition ${
                  variant === v.key ? "border-indigo-400 bg-indigo-50 text-indigo-800" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <input type="radio" name="booklet-variant" checked={variant === v.key} onChange={() => setVariant(v.key)} />
                {v.label}
              </label>
            ))}
          </div>
        </div>

        <label className="block text-xs font-bold text-slate-500">
          {filled ? "Pages for each student" : "Number of pages to print"} (1 to {BOOKLET_MAX_PAGES})
          <input className={`${inputCls} mt-1`} type="number" min={1} max={BOOKLET_MAX_PAGES} value={pages} onChange={(e) => setPages(e.target.value)} />
        </label>

        <label className="block text-xs font-bold text-slate-500">
          Fill in for a class (optional)
          <select className={`${inputCls} mt-1`} value={classId} onChange={(e) => chooseClass(e.target.value)}>
            <option value="">No, print blank pages</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {classLabel(c)} — {c.studentCount} students
              </option>
            ))}
          </select>
        </label>

        {filled && (
          <label className="block text-xs font-bold text-slate-500 sm:col-span-2">
            Subject name to print (optional)
            <select className={`${inputCls} mt-1`} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">Leave the subject line blank</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {!filled && <p className="text-sm text-slate-600">Blank pages: the candidates write the dotted lines themselves. Choose a class above to print the {variant === "index" ? "index number" : "student name"} for every student.</p>}
      {filled && rosterFetch.loading && !rosterFetch.data && <Loader />}
      {filled && rosterFetch.error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{rosterFetch.error}</p>}
      {filled && rosterFetch.data && students.length === 0 && <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">This class has no approved students.</p>}
      {needsNumbers && (
        <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">
          {unnumbered} of {students.length} students have no examination number. Open the Examination Numbers tab and generate the numbers first, or choose the student name heading.
        </p>
      )}
      {!pagesOk && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">Enter a whole number of pages from 1 to {BOOKLET_MAX_PAGES}.</p>}
      {tooMany && (
        <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">
          {totalPages} pages is too many for one print job (limit {BOOKLET_MAX_TOTAL}). Reduce the pages for each student.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={print} disabled={!canPrint} className={btnPrimary}>
          🖨️ Print {totalPages > 0 ? `${totalPages} page${totalPages === 1 ? "" : "s"}` : "booklet"}
        </button>
        {filled && students.length > 0 && !needsNumbers && (
          <span className="text-xs text-slate-500">
            {students.length} students × {pagesOk ? pagesN : "?"} page{pagesN === 1 ? "" : "s"}
          </span>
        )}
      </div>

      <div className="ab-preview max-h-[560px] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-3">
        <style>{EXAM_LOGISTICS_BASE_CSS + ANSWER_BOOKLET_CSS}</style>
        <p className="mb-2 text-center text-xs font-semibold text-slate-500">Preview of the first page</p>
        <div dangerouslySetInnerHTML={{ __html: answerBookletPageHtml(variant, firstFill) }} />
      </div>
    </div>
  );
}
