"use client";

import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import { EmptyState, Loader, PageHeader, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { cls, putJSON, useFetch } from "@/lib/utils";

type ClassOpt = { id: number; name: string; section: string };
type ExamOpt = { id: number; name: string; examType: string; academicYear: string; classIds: number[]; appliesToAllClasses: boolean };
type StudentRow = { id: number; admissionNo: string; name: string; gender: string; ratings: string[] };
type Sheet = { criteria: string[]; levels: string[]; status: "new" | "draft" | "submitted"; students: StudentRow[] };

/** Colour of a chosen level (best to weakest). */
function levelTone(level: string, levels: string[]): string {
  const i = levels.indexOf(level);
  return ["text-emerald-700", "text-sky-700", "text-amber-700", "text-rose-700"][i] ?? "text-slate-500";
}

export default function BehaviorPage() {
  const classesFetch = useFetch<ClassOpt[]>("/api/behavior/classes");
  const examsFetch = useFetch<ExamOpt[]>("/api/exams/active");
  const classList = useMemo(() => classesFetch.data ?? [], [classesFetch.data]);

  const [classId, setClassId] = useState("");
  const [examId, setExamId] = useState("");
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"save" | "submit" | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  // A Class Teacher with a single class does not need to pick it.
  useEffect(() => {
    if (classList.length === 1 && !classId) setClassId(String(classList[0].id));
  }, [classList, classId]);

  const examOptions = useMemo(
    () => (examsFetch.data ?? []).filter((e) => e.appliesToAllClasses || e.classIds.includes(Number(classId))),
    [examsFetch.data, classId],
  );

  const sheetUrl = classId && examId ? `/api/behavior?classId=${classId}&examId=${examId}` : null;
  const sheet = useFetch<Sheet>(sheetUrl);
  const criteria = sheet.data?.criteria ?? [];
  const levels = sheet.data?.levels ?? [];

  useEffect(() => {
    if (sheet.data) {
      setRows(sheet.data.students);
      setDirty(false);
    } else {
      setRows([]);
    }
  }, [sheet.data]);

  const leaveOk = () => !dirty || window.confirm("You have unsaved changes. Discard them?");

  function pickClass(value: string) {
    if (!leaveOk()) return;
    setClassId(value);
    setExamId("");
    setMsg(null);
  }

  function pickExam(value: string) {
    if (!leaveOk()) return;
    setExamId(value);
    setMsg(null);
  }

  function setRating(studentId: number, ci: number, value: string) {
    setRows((prev) => prev.map((r) => (r.id === studentId ? { ...r, ratings: r.ratings.map((v, i) => (i === ci ? value : v)) } : r)));
    setDirty(true);
  }

  function fillColumn(ci: number, value: string) {
    if (!value) return;
    if (!window.confirm(`Set "${criteria[ci]}" to "${value}" for ALL ${rows.length} students?`)) return;
    setRows((prev) => prev.map((r) => ({ ...r, ratings: r.ratings.map((v, i) => (i === ci ? value : v)) })));
    setDirty(true);
  }

  const fullyRated = rows.filter((r) => criteria.length > 0 && criteria.every((_, i) => r.ratings[i])).length;
  const ratedAny = rows.filter((r) => r.ratings.some(Boolean)).length;
  const status = dirty && sheet.data?.status === "submitted" ? "edited" : (sheet.data?.status ?? "new");

  async function save(submit: boolean) {
    if (!classId || !examId) return;
    if (submit) {
      if (ratedAny === 0) {
        setMsg({ text: "Rate at least one student before submitting.", ok: false });
        return;
      }
      let q = `Submit behaviour of ${ratedAny} student(s) to Academic? It will appear on the report cards.`;
      if (fullyRated < rows.length) q += `\n\n${rows.length - fullyRated} student(s) are not fully rated; blank criteria will show "—" on the report.`;
      if (!window.confirm(q)) return;
    }
    setBusy(submit ? "submit" : "save");
    setMsg(null);
    try {
      const res = await putJSON<{ ok: boolean; message: string }>("/api/behavior", {
        classId: Number(classId),
        examId: Number(examId),
        submit,
        rows: rows.map((r) => ({ studentId: r.id, ratings: r.ratings })),
      });
      setMsg({ text: res.message, ok: true });
      setDirty(false);
      sheet.refresh();
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Could not save.", ok: false });
    } finally {
      setBusy(null);
    }
  }

  const banner: Record<string, { tone: string; text: string }> = {
    new: { tone: "border-sky-200 bg-sky-50 text-sky-800", text: "No behaviour saved yet for this exam." },
    draft: { tone: "border-amber-200 bg-amber-50 text-amber-800", text: "✏️ Draft — not yet on the report cards. Press Submit to Academic when you are done." },
    submitted: { tone: "border-emerald-200 bg-emerald-50 text-emerald-800", text: "✅ Submitted — it appears on the report cards. You can still edit and submit again." },
    edited: { tone: "border-amber-200 bg-amber-50 text-amber-800", text: "✏️ You changed submitted behaviour — press Submit to Academic to update the report cards." },
  };

  return (
    <AppShell permission="behavior.manage">
      <PageHeader icon="🌟" title="Student Behaviour" subtitle="Rate your class on 10 behaviour criteria, then submit it to Academic" />

      {classesFetch.loading ? (
        <Loader label="Loading your classes..." />
      ) : classesFetch.error ? (
        <EmptyState icon="⚠️" title="Could not load your classes" message={classesFetch.error} />
      ) : classList.length === 0 ? (
        <EmptyState
          icon="🏫"
          title="You are not a Class Teacher yet"
          message="Ask the Academic Master or admin to set you as Class Teacher of your class in Manage Classes."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-slate-900 to-indigo-950 px-5 py-3">
            <p className="text-sm font-bold text-white">🌟 Behavioural Criteria Assessment</p>
          </div>
          <div className="space-y-4 p-5">
            <p className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
              Choose your class and the exam, rate every student, then press <b>Submit to Academic</b>. Only submitted behaviour is printed
              on the student&apos;s report card. Use <b>Save Draft</b> to continue later.
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">Class</label>
                <select className={inputCls} value={classId} onChange={(e) => pickClass(e.target.value)}>
                  <option value="">-- Select Class --</option>
                  {classList.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}{c.section ? ` — ${c.section}` : ""}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">Exam / Report</label>
                <select className={inputCls} value={examId} onChange={(e) => pickExam(e.target.value)} disabled={!classId}>
                  <option value="">{classId ? "-- Select Exam --" : "-- Select Class First --"}</option>
                  {examOptions.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}{e.academicYear ? ` (${e.academicYear})` : ""}</option>
                  ))}
                </select>
              </div>
            </div>

            {classId && !examsFetch.loading && examOptions.length === 0 && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                No active examination found for this class. Ask Academic to create or activate one in Examination Center.
              </p>
            )}

            {sheetUrl && sheet.loading && <Loader label="Loading students..." />}
            {sheetUrl && sheet.error && <EmptyState icon="⚠️" title="Could not load students" message={sheet.error} />}

            {sheetUrl && sheet.data && (
              <>
                <p className={cls("rounded-xl border px-4 py-2.5 text-xs font-bold", banner[status].tone)}>{banner[status].text}</p>

                {rows.length === 0 ? (
                  <EmptyState icon="👨‍🎓" title="No students in this class" message="Students admitted to this class will appear here." />
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="min-w-full text-xs">
                      <thead className="bg-slate-100">
                        <tr>
                          <th className="w-10 px-2 py-2 text-center">S/N</th>
                          <th className="sticky left-0 min-w-[11rem] bg-slate-100 px-3 py-2 text-left">STUDENT</th>
                          {criteria.map((c) => (
                            <th key={c} className="min-w-[6.5rem] px-2 py-2 text-center">{c}</th>
                          ))}
                        </tr>
                        <tr className="border-t border-slate-200">
                          <th />
                          <th className="sticky left-0 bg-slate-100 px-3 py-1.5 text-left text-[10px] font-semibold normal-case text-slate-500">Set all students to…</th>
                          {criteria.map((c, ci) => (
                            <th key={c} className="px-1.5 py-1.5">
                              <select
                                className="w-full rounded-md border border-slate-200 bg-white px-1 py-1 text-[11px] font-semibold text-slate-600"
                                value=""
                                onChange={(e) => fillColumn(ci, e.target.value)}
                              >
                                <option value="">Set all</option>
                                {levels.map((l) => (
                                  <option key={l} value={l}>{l}</option>
                                ))}
                              </select>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r, si) => (
                          <tr key={r.id} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/50">
                            <td className="px-2 py-1.5 text-center text-slate-500">{si + 1}</td>
                            <td className="sticky left-0 bg-inherit px-3 py-1.5 font-semibold text-slate-800">{r.name}</td>
                            {criteria.map((c, ci) => (
                              <td key={c} className="px-1.5 py-1">
                                <select
                                  className={cls("w-full rounded-md border border-slate-200 bg-white px-1 py-1 text-[11px] font-bold", levelTone(r.ratings[ci], levels))}
                                  value={r.ratings[ci] ?? ""}
                                  onChange={(e) => setRating(r.id, ci, e.target.value)}
                                >
                                  <option value="">—</option>
                                  {levels.map((l) => (
                                    <option key={l} value={l}>{l}</option>
                                  ))}
                                </select>
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {rows.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3">
                    <button onClick={() => save(false)} disabled={busy !== null} className={btnGhost}>
                      {busy === "save" ? "Saving..." : "💾 Save Draft"}
                    </button>
                    <button onClick={() => save(true)} disabled={busy !== null} className={btnPrimary}>
                      {busy === "submit" ? "Submitting..." : "📨 Submit to Academic"}
                    </button>
                    <span className="text-xs font-semibold text-slate-500">
                      {fullyRated} of {rows.length} students fully rated{dirty ? "  •  unsaved changes" : ""}
                    </span>
                  </div>
                )}
              </>
            )}

            {msg && (
              <p className={cls("rounded-xl px-4 py-2.5 text-sm font-semibold", msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>
                {msg.text}
              </p>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
