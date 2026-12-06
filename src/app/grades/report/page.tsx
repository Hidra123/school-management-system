"use client";

import { useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import { Badge, EmptyState, Loader, PageHeader, inputCls } from "@/components/ui";
import { useFetch } from "@/lib/utils";

type Dist = { A: number; B: number; C: number; D: number; F: number };
type Row = {
  examId: number; examName: string; examType: string;
  classId: number; className: string; subjectId: number; subjectName: string;
  students: number; submitted: number; state: "done" | "partial" | "pending";
  average: number | null; passRate: number | null; dist: Dist;
  prevAverage: number | null; change: number | null;
};
type Report = {
  year: string; years: string[]; teacherName: string;
  reason?: "no_teacher" | "no_assignments" | "no_exams";
  exams: { id: number; name: string; examType: string }[];
  rows: Row[];
};

const GRADE_COLORS: Record<keyof Dist, string> = {
  A: "bg-emerald-500", B: "bg-sky-500", C: "bg-amber-400", D: "bg-orange-400", F: "bg-rose-500",
};

function feedback(r: Row): { tone: string; text: string } {
  if (r.state === "pending") return { tone: "bg-slate-50 text-slate-600", text: "Scores have not been submitted yet." };
  const missing = r.students - r.submitted;
  const note = r.state === "partial" ? ` ${missing} student${missing === 1 ? " is" : "s are"} still missing.` : "";
  const pass = r.passRate ?? 0;
  if (pass >= 70) return { tone: "bg-emerald-50 text-emerald-800", text: `🎉 Excellent work, well done!${note}` };
  if (pass >= 50) return { tone: "bg-amber-50 text-amber-800", text: `👍 Good progress. A little more push can lift the results.${note}` };
  return { tone: "bg-rose-50 text-rose-800", text: `💪 More effort is needed. Consider extra support for the weaker students.${note}` };
}

function StateBadge({ s }: { s: Row["state"] }) {
  if (s === "done") return <Badge tone="emerald">Submitted</Badge>;
  if (s === "partial") return <Badge tone="amber">Partial</Badge>;
  return <Badge tone="slate">Pending</Badge>;
}

export default function SubmissionReportPage() {
  const [year, setYear] = useState("");
  const [examId, setExamId] = useState("");
  const { data, loading, error } = useFetch<Report>(`/api/grades/my-report${year ? `?year=${encodeURIComponent(year)}` : ""}`);

  const rows = useMemo(
    () => (data?.rows ?? []).filter((r) => !examId || String(r.examId) === examId),
    [data, examId],
  );
  const byExam = useMemo(() => {
    const m = new Map<number, Row[]>();
    for (const r of rows) {
      if (!m.has(r.examId)) m.set(r.examId, []);
      m.get(r.examId)!.push(r);
    }
    return m;
  }, [rows]);

  const withScores = rows.filter((r) => r.submitted > 0);
  const totalSubmitted = withScores.reduce((a, r) => a + r.submitted, 0);
  const overallAvg = totalSubmitted
    ? Math.round((withScores.reduce((a, r) => a + (r.average ?? 0) * r.submitted, 0) / totalSubmitted) * 10) / 10
    : null;
  const overallPass = totalSubmitted
    ? Math.round((withScores.reduce((a, r) => a + ((r.passRate ?? 0) * r.submitted) / 100, 0) / totalSubmitted) * 100)
    : null;
  const doneCount = rows.filter((r) => r.state === "done").length;

  return (
    <AppShell permission="grades.report">
      <PageHeader icon="📈" title="Submission Report" subtitle="Your own score submissions and how your subjects are performing" />

      {loading && !data ? (
        <Loader />
      ) : error && !data ? (
        <EmptyState icon="⚠️" title="Failed to load" message={error} />
      ) : !data || data.rows.length === 0 ? (
        <EmptyState
          icon="📈"
          title="No report yet"
          message={
            data?.reason === "no_teacher"
              ? "Your account is not linked to a teacher profile. Please ask the admin."
              : data?.reason === "no_assignments"
                ? "No subject and class has been assigned to you yet. Please ask the admin to assign them."
                : data?.reason === "no_exams"
                  ? `There is no active examination for ${data.year} yet.`
                  : "Nothing to show yet."
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-3">
            <select className={`${inputCls} w-auto`} value={year || data.year} onChange={(e) => { setYear(e.target.value); setExamId(""); }}>
              {data.years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <select className={`${inputCls} w-auto`} value={examId} onChange={(e) => setExamId(e.target.value)}>
              <option value="">All examinations</option>
              {data.exams.map((e) => (
                <option key={e.id} value={e.id}>{e.name} ({e.examType})</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "Submitted", value: `${doneCount}/${rows.length}`, hint: "subject + class entries complete" },
              { label: "Average score", value: overallAvg === null ? "—" : `${overallAvg}`, hint: "across your submitted scores" },
              { label: "Pass rate", value: overallPass === null ? "—" : `${overallPass}%`, hint: "students above grade F" },
              { label: "Students scored", value: `${totalSubmitted}`, hint: "scores entered by you" },
            ].map((c) => (
              <div key={c.label} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{c.label}</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">{c.value}</p>
                <p className="text-[11px] text-slate-400">{c.hint}</p>
              </div>
            ))}
          </div>

          {[...byExam.entries()].map(([id, list]) => (
            <section key={id}>
              <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wide text-slate-500">
                📝 {list[0].examName} <span className="ml-1 text-slate-400">({list[0].examType})</span>
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {list.map((r) => {
                  const fb = feedback(r);
                  const pct = r.students ? Math.round((r.submitted / r.students) * 100) : 0;
                  return (
                    <div key={`${r.examId}-${r.classId}-${r.subjectId}`} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate font-extrabold text-slate-900">{r.subjectName}</h3>
                          <p className="text-xs font-semibold text-slate-500">{r.className}</p>
                        </div>
                        <StateBadge s={r.state} />
                      </div>

                      <div className="mt-3">
                        <div className="flex justify-between text-xs font-semibold text-slate-500">
                          <span>Scores submitted</span>
                          <span>{r.submitted}/{r.students} ({pct}%)</span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      {r.submitted > 0 && (
                        <>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                            <div className="rounded-xl bg-slate-50 px-2 py-2">
                              <p className="text-lg font-extrabold text-slate-900">{r.average}</p>
                              <p className="text-[11px] font-semibold text-slate-500">
                                Average
                                {r.change !== null && r.change !== 0 && (
                                  <span className={r.change > 0 ? " text-emerald-600" : " text-rose-600"}>
                                    {" "}{r.change > 0 ? "▲" : "▼"} {Math.abs(r.change)}
                                  </span>
                                )}
                              </p>
                            </div>
                            <div className="rounded-xl bg-slate-50 px-2 py-2">
                              <p className="text-lg font-extrabold text-slate-900">{r.passRate}%</p>
                              <p className="text-[11px] font-semibold text-slate-500">Passed</p>
                            </div>
                          </div>

                          <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                            {(Object.keys(r.dist) as (keyof Dist)[]).map((g) =>
                              r.dist[g] > 0 ? (
                                <div key={g} className={GRADE_COLORS[g]} style={{ width: `${(r.dist[g] / r.submitted) * 100}%` }} title={`${g}: ${r.dist[g]}`} />
                              ) : null,
                            )}
                          </div>
                          <div className="mt-1.5 flex justify-between text-[11px] font-semibold text-slate-500">
                            {(Object.keys(r.dist) as (keyof Dist)[]).map((g) => (
                              <span key={g}>{g}: {r.dist[g]}</span>
                            ))}
                          </div>
                        </>
                      )}

                      <p className={`mt-3 rounded-xl px-3 py-2 text-xs font-semibold ${fb.tone}`}>{fb.text}</p>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </AppShell>
  );
}
