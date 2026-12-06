"use client";

import { useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import { Loader, PageHeader, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { cls, useFetch } from "@/lib/utils";

type Grade = "A" | "B" | "C" | "D" | "F";
type Options = {
  classes: { id: number; name: string; isClassTeacher: boolean }[];
  exams: { id: number; name: string; examType: string; academicYear: string; classIds: number[] }[];
};
type Subject = { id: number; name: string; code: string };
type StudentRow = {
  id: number; name: string; sex: string;
  scores: Record<number, number | null>; grades: Record<number, Grade | null>;
  sum: number; count: number; average: number | null; grade: Grade | null; remarks: string; position: number;
};
type Sheet = {
  className: string;
  exam: { id: number; name: string; examType: string; academicYear: string };
  coordinator: string;
  scope: "class" | "mine";
  subjects: Subject[];
  students: StudentRow[];
  summary: { total: number; scored: number; unscored: number; zeroScores: number; passes: number; fails: number; gpa: number | null; classGrade: Grade | null };
  analysis: { subjectId: number; dist: Record<Grade, number>; submitted: number; zero: number; missing: number; classSize: number; passRate: number | null; average: number | null }[];
};

const GRADE_TEXT: Record<Grade, string> = {
  A: "text-emerald-700", B: "text-sky-700", C: "text-amber-600", D: "text-orange-600", F: "text-rose-600",
};
const GRADE_PILL: Record<Grade, string> = {
  A: "bg-emerald-600", B: "bg-sky-600", C: "bg-amber-500", D: "bg-orange-500", F: "bg-rose-600",
};
const GRADES: Grade[] = ["A", "B", "C", "D", "F"];

function ordinalDate(d: Date): string {
  const n = d.getDate();
  const suf = n > 3 && n < 21 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suf}, ${d.toLocaleString("en-GB", { month: "long" })} ${d.getFullYear()}`;
}
const shortName = (s: Subject) => (s.code?.trim() ? s.code.trim().toUpperCase() : s.name.slice(0, 5).toUpperCase());

type Tone = "info" | "ok" | "warn";
const TONES: Record<Tone, string> = {
  info: "border-blue-200 bg-blue-50 text-blue-700",
  ok: "border-emerald-200 bg-emerald-50 text-emerald-700",
  warn: "border-amber-200 bg-amber-50 text-amber-800",
};

export default function SubmissionReportPage() {
  const [classId, setClassId] = useState("");
  const [examId, setExamId] = useState("");
  const [genUrl, setGenUrl] = useState<string | null>(null);

  const options = useFetch<Options>("/api/grades/sheet");
  const brand = useFetch<{ schoolName: string }>("/api/school-brand");
  const sheetFetch = useFetch<Sheet>(genUrl);

  const classes = options.data?.classes ?? [];
  const examList = useMemo(
    () =>
      (options.data?.exams ?? []).filter(
        (e) => e.classIds.length === 0 || (classId !== "" && e.classIds.includes(Number(classId))),
      ),
    [options.data, classId],
  );

  const info: { tone: Tone; text: string } | null = (() => {
    if (options.loading && !options.data) return null;
    if (!classes.length) return { tone: "warn", text: "No class is linked to you yet. Ask the admin to assign you a class or a subject." };
    if (!classId) return { tone: "info", text: "Select a class." };
    if (!examList.length) return { tone: "warn", text: "No active examination for this class yet." };
    if (!examId) return { tone: "info", text: "Select an exam name to generate the report." };
    if (!genUrl) return { tone: "ok", text: "Ready — click Generate Report." };
    return null;
  })();

  function generate() {
    if (!classId || !examId) return;
    setGenUrl(`/api/grades/sheet?classId=${classId}&examId=${examId}`);
  }
  function reset() {
    setClassId("");
    setExamId("");
    setGenUrl(null);
  }

  const sheet = genUrl ? sheetFetch.data : null;
  const showSheet = !!genUrl && !sheetFetch.loading && !!sheet && !sheetFetch.error;
  const scored = sheet?.students.filter((s) => s.average !== null) ?? [];
  const notScored = (sheet?.students.length ?? 0) - scored.length;
  const ranked = (sheet?.analysis ?? []).filter((a) => a.passRate !== null);
  const best = ranked.length >= 2 ? [...ranked].sort((a, b) => (b.passRate ?? 0) - (a.passRate ?? 0))[0] : null;
  const worst = ranked.length >= 2 ? [...ranked].sort((a, b) => (a.passRate ?? 0) - (b.passRate ?? 0))[0] : null;
  const subjectName = (id: number) => sheet?.subjects.find((s) => s.id === id);

  return (
    <AppShell permission="grades.report">
      <style>{`@media print{body *{visibility:hidden}#sr-print,#sr-print *{visibility:visible}#sr-print{position:absolute;left:0;top:0;width:100%}}`}</style>
      <PageHeader icon="📈" title="Submission Report" subtitle="Class examination score sheet and subject performance" />

      {/* ---------- selector ---------- */}
      <section className="mb-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-slate-900 px-5 py-3 text-sm font-bold text-white">📄 Submission Report</div>
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">Select Class</label>
              <select
                className={inputCls}
                value={classId}
                onChange={(e) => { setClassId(e.target.value); setExamId(""); setGenUrl(null); }}
              >
                <option value="">-- Select Class --</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}{c.isClassTeacher ? " (my class)" : ""}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">Select Exam Name</label>
              <select
                className={cls(inputCls, (!classId || !examList.length) && "opacity-50")}
                value={examId}
                disabled={!classId || !examList.length}
                onChange={(e) => { setExamId(e.target.value); setGenUrl(null); }}
              >
                <option value="">-- Select Exam --</option>
                {examList.map((e) => (
                  <option key={e.id} value={e.id}>{e.name}{e.academicYear ? ` (${e.academicYear})` : ""} · {e.examType}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button onClick={generate} disabled={!classId || !examId} className={cls(btnPrimary, "px-5 py-2 disabled:cursor-not-allowed disabled:opacity-50")}>
              🔍 Generate Report
            </button>
            <button onClick={reset} className={cls(btnGhost, "px-4 py-2")}>✕ Reset</button>
          </div>
          {info && <div className={cls("rounded-lg border px-3 py-2 text-xs font-semibold", TONES[info.tone])}>{info.text}</div>}
          {options.error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">⚠️ {options.error}</div>}
        </div>
      </section>

      {genUrl && sheetFetch.loading && <Loader />}
      {genUrl && sheetFetch.error && !sheetFetch.loading && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">⚠️ {sheetFetch.error}</div>
      )}

      {/* ---------- report ---------- */}
      {showSheet && sheet && (
        <div id="sr-print" className="space-y-0">
          <div className="rounded-t-2xl border border-slate-200 border-b-2 border-b-blue-800 bg-white px-4 py-4 text-center">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{brand.data?.schoolName || "School"}</p>
            <p className="mt-1 text-base font-extrabold text-slate-900">STUDENT&apos;S SUBJECT(S) SCORES RESULTS</p>
            <p className="mt-2 inline-block rounded-lg bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-800">
              {sheet.className} — {sheet.exam.name} Examination Tracking Scores Sheet: {ordinalDate(new Date())}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 border-x border-blue-800 bg-blue-50 px-3 py-2 text-[13px] font-semibold text-blue-900 sm:grid-cols-3">
            {[
              ["Class", sheet.className],
              ["Exam", sheet.exam.name],
              ["Total Students", String(sheet.summary.total)],
              ["Total Passes", String(sheet.summary.passes)],
              ["Total Fails", String(sheet.summary.fails)],
              ["With Scores", String(sheet.summary.scored)],
              ["Without Scores", String(sheet.summary.unscored)],
              ["Zero Scores (0)", String(sheet.summary.zeroScores)],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-center gap-1 rounded-md bg-white px-2 py-1">
                <b>{k}:</b> <span>{v}</span>
              </div>
            ))}
            <div className="flex items-center justify-center gap-1 rounded-md bg-white px-2 py-1">
              <b>GPA:</b>
              {sheet.summary.gpa === null || !sheet.summary.classGrade ? (
                <span>—</span>
              ) : (
                <span className={cls("rounded-full px-2.5 py-0.5 text-xs font-bold text-white", GRADE_PILL[sheet.summary.classGrade])}>
                  {sheet.summary.gpa.toFixed(2)} GRADE {sheet.summary.classGrade}
                </span>
              )}
            </div>
          </div>

          <div className="border-x border-b border-blue-800 bg-blue-50 px-3 py-1.5 text-center text-sm font-semibold text-blue-900">
            Exam Subject(s) Coordinator: <span className="font-bold text-indigo-900">{sheet.coordinator}</span>
            {sheet.scope === "mine" && <span className="ml-2 text-xs font-medium text-slate-500">(showing your subjects only)</span>}
          </div>

          <div className="rounded-b-2xl border border-t-0 border-slate-200 bg-white">
            {sheet.subjects.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500">No subjects are linked to you in this class.</p>
            ) : sheet.students.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500">This class has no registered students.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-xs">
                  <thead className="bg-slate-900 text-white">
                    <tr>
                      <th rowSpan={2} className="w-8 border border-slate-700 px-1 py-2">#</th>
                      <th rowSpan={2} className="min-w-[150px] border border-slate-700 px-2 py-2 text-left">Student Name</th>
                      <th rowSpan={2} className="w-10 border border-slate-700 px-1 py-2">Sex</th>
                      {sheet.subjects.map((s) => (
                        <th key={s.id} colSpan={2} title={s.name} className="border border-slate-700 px-1 py-2">{shortName(s)}</th>
                      ))}
                      <th rowSpan={2} className="border border-slate-700 px-1.5 py-2">Sum</th>
                      <th rowSpan={2} className="border border-slate-700 px-1.5 py-2">Average</th>
                      <th rowSpan={2} className="border border-slate-700 px-1.5 py-2">Grade</th>
                      <th rowSpan={2} className="border border-slate-700 px-1.5 py-2">Remarks</th>
                      <th rowSpan={2} className="border border-slate-700 px-1.5 py-2">Position</th>
                    </tr>
                    <tr>
                      {sheet.subjects.map((s) => (
                        <FragmentHead key={s.id} />
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.students.map((r, i) => (
                      <tr key={r.id} className={i % 2 ? "bg-slate-50" : "bg-white"}>
                        <td className="border border-slate-200 px-1 py-1.5 text-center font-bold">{i + 1}</td>
                        <td className="border border-slate-200 px-2 py-1.5 text-left font-semibold">{r.name}</td>
                        <td className="border border-slate-200 px-1 py-1.5 text-center">{r.sex}</td>
                        {sheet.subjects.map((s) => (
                          <Cells key={s.id} score={r.scores[s.id]} grade={r.grades[s.id]} />
                        ))}
                        <td className="border border-slate-200 px-1.5 py-1.5 text-center font-semibold">{r.count ? r.sum : "—"}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-center font-semibold">{r.average === null ? "—" : r.average.toFixed(2)}</td>
                        <td className={cls("border border-slate-200 px-1.5 py-1.5 text-center font-extrabold", r.grade && GRADE_TEXT[r.grade])}>{r.grade ?? "—"}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-center text-[10px] font-semibold">{r.remarks}</td>
                        <td className="border border-slate-200 px-1.5 py-1.5 text-center font-bold">{r.position || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {sheet.students.length > 0 && (
              <p className="px-4 py-2 text-[11px] font-semibold text-slate-600">
                {scored.length === 0 && "No scores have been submitted yet for this class and exam. "}
                All {sheet.students.length} registered students are listed: {scored.length} with scores
                {sheet.summary.zeroScores > 0 ? ` (including ${sheet.summary.zeroScores} zero score${sheet.summary.zeroScores === 1 ? "" : "s"})` : ""}
                {" "}and <span className="text-amber-700">{notScored} without a score (shown as —)</span>.
              </p>
            )}

            {sheet.analysis.length > 0 && sheet.students.length > 0 && (
              <>
                <div className="mx-4 mb-2 mt-4 rounded-xl bg-gradient-to-br from-slate-700 to-sky-600 px-4 py-3 text-white shadow">
                  <p className="text-sm font-bold">📊 Subject Performance Analysis</p>
                  <p className="text-xs text-sky-100">Grade distribution and comparison across the subjects</p>
                </div>
                <div className="grid grid-cols-1 gap-3 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {sheet.analysis.map((a) => {
                    const sub = subjectName(a.subjectId);
                    const pct = a.classSize ? Math.round((a.submitted / a.classSize) * 100) : 0;
                    return (
                      <div key={a.subjectId} className="rounded-xl border-l-[6px] border-sky-500 bg-gradient-to-br from-white to-blue-50 p-3 shadow-sm">
                        <p className="mb-2 font-bold text-slate-700" title={sub?.name}>📘 {sub ? shortName(sub) : ""}</p>
                        {GRADES.map((g) => (
                          <div key={g} className="flex justify-between border-b border-dashed border-slate-200 py-0.5 text-xs last:border-0">
                            <span className={cls("font-bold", GRADE_TEXT[g])}>{g}</span>
                            <span>{a.dist[g]}</span>
                          </div>
                        ))}
                        <div className="mt-2 text-[11px] font-semibold text-slate-500">Submitted {a.submitted}/{a.classSize} ({pct}%)</div>
                        <div className="text-[11px] font-semibold text-slate-500">
                          Zero (0): {a.zero} · No score: <span className={a.missing > 0 ? "text-amber-700" : ""}>{a.missing}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200">
                          <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
                        </div>
                        <p className="mt-2 border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-800">
                          Pass Rate: {a.passRate === null ? "—" : `${a.passRate.toFixed(1)}%`}
                          {a.average !== null && <span className="ml-2 text-[11px] font-semibold text-slate-500">avg {a.average}</span>}
                        </p>
                      </div>
                    );
                  })}
                  {best && worst && best.subjectId !== worst.subjectId && (
                    <div className="rounded-xl border-l-[6px] border-emerald-500 bg-gradient-to-br from-cyan-50 to-white p-3 sm:col-span-2 lg:col-span-3 xl:col-span-4">
                      <p className="font-bold">🏆 Best: {subjectName(best.subjectId) ? shortName(subjectName(best.subjectId)!) : ""} ({best.passRate?.toFixed(1)}%)</p>
                      <p className="font-bold">📉 Lowest: {subjectName(worst.subjectId) ? shortName(subjectName(worst.subjectId)!) : ""} ({worst.passRate?.toFixed(1)}%)</p>
                      <p className="mt-1 border-t border-slate-200 pt-1.5 font-bold text-slate-700">
                        📊 Performance Gap: {((best.passRate ?? 0) - (worst.passRate ?? 0)).toFixed(1)}%
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="border-t border-slate-200 px-4 py-3 print:hidden">
              <button onClick={() => window.print()} className={cls(btnPrimary, "px-4 py-2")}>🖨️ Print Report</button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

/** Second header row: Score + Grade under each subject. */
function FragmentHead() {
  return (
    <>
      <th className="border border-slate-700 bg-slate-800 px-1 py-1 text-[10px] font-semibold">Score</th>
      <th className="border border-slate-700 bg-slate-800 px-1 py-1 text-[10px] font-semibold">Grade</th>
    </>
  );
}

function Cells({ score, grade }: { score: number | null | undefined; grade: Grade | null | undefined }) {
  return (
    <>
      <td
        className={cls("border border-slate-200 px-1 py-1.5 text-center", score === null || score === undefined ? "text-slate-400" : score === 0 && "font-semibold text-rose-600")}
        title={score === null || score === undefined ? "No score submitted" : score === 0 ? "Scored zero" : undefined}
      >
        {score === null || score === undefined ? "—" : score}
      </td>
      <td className={cls("border border-slate-200 px-1 py-1.5 text-center font-bold", grade && GRADE_TEXT[grade])}>{grade ?? ""}</td>
    </>
  );
}
