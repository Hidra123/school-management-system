"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, EmptyState, Field, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { EXAM_TYPES } from "@/lib/examTypes";
import { cls, postJSON, useFetch } from "@/lib/utils";

type ClassRow = { id: number; name: string; section: string };
type SubjectRow = { id: number; name: string; code: string; isOptional?: boolean };
type StudentRow = { id: number; admissionNo: string; name: string; gender: "male" | "female" };
type GradeRow = { id: number; studentId: number; subjectId: number; examId: number | null; score: number | null };
type ActiveExam = {
  id: number;
  name: string;
  examType: string;
  academicYear: string;
  classIds: number[];
  appliesToAllClasses: boolean;
};
type MyAssignments = { teaching: { classId: number; subjectId: number; subjectName: string }[] };

const TERMS = ["Term 1", "Term 2", "Term 3", "Full Year"];
type Tone = "info" | "ok" | "warn" | "err";
const TONES: Record<Tone, string> = {
  info: "border-blue-200 bg-blue-50 text-blue-700",
  ok: "border-emerald-200 bg-emerald-50 text-emerald-700",
  warn: "border-amber-200 bg-amber-50 text-amber-800",
  err: "border-rose-200 bg-rose-50 text-rose-700",
};

function StepLabel({ n, done, children }: { n: number; done: boolean; children: React.ReactNode }) {
  return (
    <p className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
      <span
        className={cls(
          "grid h-[18px] w-[18px] place-items-center rounded-full text-[9px] font-extrabold text-white",
          done ? "bg-emerald-500" : "bg-indigo-600",
        )}
      >
        {done ? "✓" : n}
      </span>
      {children}
    </p>
  );
}

function parseScore(raw: string): { ok: boolean; value: number | null } {
  const t = raw.trim();
  if (t === "") return { ok: true, value: null };
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > 100) return { ok: false, value: null };
  return { ok: true, value: n };
}

/**
 * Submit Scores: 4 steps (Class → Subject → Exam Category → Exam Name) and a score sheet.
 * - Subjects offered are the ones the teacher was assigned in the chosen class.
 * - Saved scores are loaded for the chosen EXAM (not just its type).
 * - Only changed scores are sent; the button stays off until something changed.
 */
export default function SubmitScoresPanel({ refreshKey = 0 }: { refreshKey?: number }) {
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [examType, setExamType] = useState("");
  const [examId, setExamId] = useState("");
  const [values, setValues] = useState<Record<number, string>>({});
  const [hideSelectors, setHideSelectors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false); // re-reading saved scores after a save (no spinner flash)
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  const settingsFetch = useFetch<{ currentTerm: string }>("/api/school-settings");
  const [termChoice, setTermChoice] = useState<string | null>(null);
  const term = termChoice ?? settingsFetch.data?.currentTerm ?? "";

  const classesFetch = useFetch<ClassRow[]>("/api/classes?strict=1");
  const subjectsFetch = useFetch<SubjectRow[]>("/api/subjects?strict=1");
  const examsFetch = useFetch<ActiveExam[]>("/api/exams/active");
  const assignFetch = useFetch<MyAssignments>("/api/my-assignments");

  const classList = useMemo(() => classesFetch.data ?? [], [classesFetch.data]);
  const allSubjects = useMemo(() => subjectsFetch.data ?? [], [subjectsFetch.data]);
  const allExams = useMemo(() => examsFetch.data ?? [], [examsFetch.data]);

  // Step 2: only the subjects assigned to this teacher in the chosen class.
  const subjectOptions = useMemo(() => {
    if (!classId) return [];
    const teaching = assignFetch.data?.teaching ?? [];
    const ids = new Set(teaching.filter((t) => String(t.classId) === classId).map((t) => t.subjectId));
    return ids.size > 0 ? allSubjects.filter((s) => ids.has(s.id)) : allSubjects;
  }, [classId, assignFetch.data, allSubjects]);

  // Step 3/4: ACTIVE exams that apply to the chosen class.
  const examsForClass = useMemo(
    () => allExams.filter((e) => !classId || e.appliesToAllClasses || e.classIds.includes(Number(classId))),
    [allExams, classId],
  );
  const activeTypes = useMemo(() => [...new Set(examsForClass.map((e) => e.examType))], [examsForClass]);
  const examsForType = useMemo(() => examsForClass.filter((e) => e.examType === examType), [examsForClass, examType]);

  const step1 = !!classId;
  const step2 = !!subjectId;
  const step3 = !!examType;
  const step4 = !!examId;
  const ready = step1 && step2 && step3 && step4;

  const selectedClass = classList.find((c) => String(c.id) === classId) ?? null;
  const selectedSubject = allSubjects.find((s) => String(s.id) === subjectId) ?? null;
  const selectedExam = examsForType.find((e) => String(e.id) === examId) ?? null;

  const studentsUrl = ready ? `/api/students?classId=${classId}&strict=1&subjectId=${subjectId}` : null;
  const gradesUrl = ready ? `/api/grades?classId=${classId}&subjectId=${subjectId}&examType=${examType}&examId=${examId}` : null;
  const studentsFetch = useFetch<StudentRow[]>(studentsUrl);
  const gradesFetch = useFetch<GradeRow[]>(gradesUrl);
  const students = useMemo(() => studentsFetch.data ?? [], [studentsFetch.data]);
  const saved = useMemo(() => {
    // A row with score === null means "saved as no score" (did not sit). It is NOT zero.
    const m: Record<number, number | null> = {};
    for (const g of gradesFetch.data ?? []) m[g.studentId] = g.score;
    return m;
  }, [gradesFetch.data]);

  // Refresh saved scores when the Records table below deletes something.
  const firstKey = useRef(refreshKey);
  useEffect(() => {
    if (refreshKey !== firstKey.current) gradesFetch.refresh();
  }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!gradesFetch.loading) setRefreshing(false);
  }, [gradesFetch.loading]);

  // Load the sheet: saved scores fill the boxes; focus the first empty one.
  useEffect(() => {
    const m: Record<number, string> = {};
    for (const s of students) m[s.id] = saved[s.id] !== undefined && saved[s.id] !== null ? String(saved[s.id]) : "";
    setValues(m);
    if (students.length > 0) {
      const t = setTimeout(() => {
        const idx = students.findIndex((s) => saved[s.id] === undefined);
        inputsRef.current[idx >= 0 ? idx : 0]?.focus();
      }, 50);
      return () => clearTimeout(t);
    }
  }, [students, saved]);

  // Per-row state.
  //  - blank  = NULL (no score / did not sit)     - "0" = a real zero score
  const rows = students.map((s) => {
    const raw = values[s.id] ?? "";
    const p = parseScore(raw);
    const savedVal = saved[s.id]; // undefined = no record yet, null = saved as no score, number = saved score
    const hasRecord = savedVal !== undefined;
    // New value for a saved row (including clearing it back to NULL), or a typed value for a new row.
    const changed = p.ok && (hasRecord ? p.value !== savedVal : p.value !== null);
    const isSaved = hasRecord && p.ok && p.value === savedVal;
    // Blank + never saved: goes in as NULL when the sheet is submitted.
    const pendingNull = !hasRecord && p.ok && p.value === null;
    return { s, raw, invalid: !p.ok, changed, isSaved, pendingNull, hasRecord, savedVal, value: p.value };
  });
  const invalidCount = rows.filter((r) => r.invalid).length;
  const changedRows = rows.filter((r) => r.changed);
  const nullRows = rows.filter((r) => r.pendingNull);
  const clearedRows = changedRows.filter((r) => r.hasRecord && r.value === null);
  const filled = rows.filter((r) => r.raw.trim() !== "").length;
  const savedCount = Object.keys(saved).length;
  const anySaved = savedCount > 0;
  const savedScored = Object.values(saved).filter((v) => v !== null).length;
  const pct = students.length ? Math.round((filled / students.length) * 100) : 0;
  const canSend = !saving && invalidCount === 0 && changedRows.length > 0;

  // Contextual guidance for each step.
  const info: { tone: Tone; text: string } | null = (() => {
    if (!classList.length && !classesFetch.loading) return { tone: "warn", text: "No classes assigned to you yet — ask the admin to assign them in Manage Teachers." };
    if (!step1) return { tone: "info", text: "Step 1: select a class." };
    if (!step2) {
      return subjectOptions.length
        ? { tone: "info", text: `Select a subject for ${selectedClass?.name ?? "this class"}.` }
        : { tone: "warn", text: "No subjects are assigned to you in this class." };
    }
    if (!step3) {
      return activeTypes.length
        ? { tone: "info", text: `${activeTypes.length} exam categor${activeTypes.length === 1 ? "y" : "ies"} available.` }
        : { tone: "warn", text: "There is no ACTIVE exam for this class. Ask the Academic Master to activate one (it may also be waiting for Admin approval)." };
    }
    if (!step4) {
      return examsForType.length
        ? { tone: "info", text: `${examsForType.length} active exam(s) — select one to load the students.` }
        : { tone: "warn", text: `No active ${examType} exam for this class. Ask the Academic Master to activate one.` };
    }
    if ((studentsFetch.loading || gradesFetch.loading) && !refreshing) return { tone: "info", text: "Loading students…" };
    if (!students.length) return { tone: "warn", text: "No students found for this class and subject." };
    const absent = savedCount - savedScored;
    return {
      tone: "ok",
      text: `${students.length} students loaded.${savedScored ? ` ${savedScored} already scored (green).` : " No scores saved yet for this exam."}${absent ? ` ${absent} saved with no score.` : ""} To correct a score, change it and press Update. Leave a box blank for a student who did not sit the exam; 0 is a real score.`,
    };
  })();

  function resetAll() {
    setClassId("");
    setSubjectId("");
    setExamType("");
    setExamId("");
    setValues({});
    setMsg(null);
    setHideSelectors(false);
  }

  async function submit() {
    if (!canSend || !ready) return;
    // Blank boxes of students with no saved record are saved as NULL ("did not sit") — confirm first.
    if (nullRows.length > 0 || clearedRows.length > 0) {
      const parts: string[] = [];
      if (nullRows.length > 0) parts.push(`${nullRows.length} student${nullRows.length === 1 ? " has" : "s have"} a blank score and will be saved as NO SCORE (did not sit the exam)`);
      if (clearedRows.length > 0) parts.push(`${clearedRows.length} saved score${clearedRows.length === 1 ? " was" : "s were"} cleared and will become NO SCORE`);
      if (!window.confirm(`${parts.join("; ")}.\n\nA zero must be typed as 0. Continue?`)) return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const toSend = [...changedRows, ...nullRows];
      await postJSON("/api/grades", {
        subjectId: Number(subjectId),
        examType,
        term,
        examId: Number(examId) || null,
        // value is a number (0 included) or null — null is never turned into 0.
        entries: toSend.map((r) => ({ studentId: r.s.id, score: r.value })),
      });
      setMsg({ tone: "ok", text: `✅ ${toSend.length} score${toSend.length === 1 ? "" : "s"} ${anySaved ? "updated" : "submitted"} for ${selectedSubject?.name} — ${selectedExam?.name}.` });
      setRefreshing(true);
      gradesFetch.refresh();
    } catch (err) {
      setMsg({ tone: "err", text: err instanceof Error ? err.message : "Failed to save. Try again." });
    } finally {
      setSaving(false);
    }
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>, i: number) {
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      inputsRef.current[i + 1]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      inputsRef.current[i - 1]?.focus();
    }
  }

  const selectCls = "transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100";

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-slate-500">📝 Score Submission</p>
        {ready && students.length > 0 && (
          <button onClick={() => setHideSelectors((v) => !v)} className={cls(btnGhost, "px-3 py-1.5 text-xs")}>
            {hideSelectors ? "⚙️ Show selectors" : "⌃ Hide selectors"}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* ---------- LEFT: 4 steps ---------- */}
        {!hideSelectors && (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-5">
            <div className="bg-slate-900 px-5 py-3 text-sm font-bold text-white">📝 Score Submission</div>
            <div className="space-y-3 p-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <StepLabel n={1} done={step1}>Select Class</StepLabel>
                <select
                  value={classId}
                  className={cls(inputCls, selectCls)}
                  onChange={(e) => { setClassId(e.target.value); setSubjectId(""); setExamType(""); setExamId(""); setMsg(null); }}
                >
                  <option value="">-- Select Class --</option>
                  {classList.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}{c.section ? ` — ${c.section}` : ""}</option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <StepLabel n={2} done={step2}>Select Subject</StepLabel>
                <select
                  value={subjectId}
                  disabled={!step1}
                  className={cls(inputCls, selectCls, !step1 && "opacity-50")}
                  onChange={(e) => { setSubjectId(e.target.value); setMsg(null); }}
                >
                  <option value="">-- Select Subject --</option>
                  {subjectOptions.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}{s.code ? ` (${s.code})` : ""}</option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <StepLabel n={3} done={step3}>Exam Category</StepLabel>
                <select
                  value={examType}
                  disabled={!step2 || activeTypes.length === 0}
                  className={cls(inputCls, selectCls, (!step2 || activeTypes.length === 0) && "opacity-50")}
                  onChange={(e) => { setExamType(e.target.value); setExamId(""); setMsg(null); }}
                >
                  <option value="">-- Select Category --</option>
                  {EXAM_TYPES.filter((t) => activeTypes.includes(t.value)).map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <StepLabel n={4} done={step4}>Exam Name</StepLabel>
                <select
                  value={examId}
                  disabled={!step3}
                  className={cls(inputCls, selectCls, !step3 && "opacity-50")}
                  onChange={(e) => { setExamId(e.target.value); setMsg(null); }}
                >
                  <option value="">-- Select Exam --</option>
                  {examsForType.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}{e.academicYear ? ` (${e.academicYear})` : ""}</option>
                  ))}
                </select>
              </div>

              {info && <div className={cls("rounded-lg border px-3 py-2 text-xs font-semibold leading-relaxed", TONES[info.tone])}>{info.text}</div>}

              {(classesFetch.error || subjectsFetch.error || examsFetch.error) && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  ⚠️ {classesFetch.error || subjectsFetch.error || examsFetch.error}
                  <button
                    onClick={() => { classesFetch.refresh(); subjectsFetch.refresh(); examsFetch.refresh(); }}
                    className="rounded-md border border-rose-300 bg-white px-3 py-1 font-bold hover:bg-rose-50"
                  >
                    🔄 Refresh
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ---------- RIGHT: score sheet ---------- */}
        <section className={cls("overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm", hideSelectors ? "lg:col-span-12" : "lg:col-span-7")}>
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-5 py-3">
            <p className="text-sm font-bold text-white">
              📋 Enter Scores
              {ready && students.length > 0 && <span className="ml-2 text-[11px] font-medium opacity-70">({students.length} students{anySaved ? `, ${savedScored} scored` : ""})</span>}
            </p>
            {ready && (
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold text-white">
                {selectedClass?.name} · {selectedSubject?.name} · {selectedExam?.name}
              </span>
            )}
          </div>

          {!ready ? (
            <EmptyState icon="🎓" title="Complete the 4 steps to load students" message="Class → Subject → Exam Category → Exam Name. The class list will appear here." />
          ) : studentsFetch.error || gradesFetch.error ? (
            <EmptyState icon="⚠️" title="Could not load the sheet" message={studentsFetch.error || gradesFetch.error || ""} />
          ) : (studentsFetch.loading || gradesFetch.loading) && !refreshing ? (
            <div className="flex flex-col items-center justify-center py-14">
              <div className="mb-3 h-10 w-10 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
              <p className="text-sm font-semibold text-slate-500">Loading students…</p>
            </div>
          ) : students.length === 0 ? (
            <EmptyState
              icon="👨‍🎓"
              title="No students available"
              message={
                selectedSubject?.isOptional
                  ? `No students are mapped to this optional subject (${selectedSubject.name}) in this class. Use "Map Students" to enrol them.`
                  : "This class has no students, or you are not assigned to teach this subject in it."
              }
            />
          ) : (
            <div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
                <Field label="Term">
                  <select value={term} onChange={(e) => setTermChoice(e.target.value)} className={cls(inputCls, "w-32")}>
                    {(!term || TERMS.includes(term) ? TERMS : [term, ...TERMS]).map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </Field>
                <div className="min-w-[180px] flex-1">
                  <div className="flex justify-between text-[11px] font-bold text-slate-500">
                    <span>{filled} / {students.length} scored</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full rounded-full bg-emerald-500 transition-all duration-300" style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <Badge tone="emerald">{rows.filter((r) => r.isSaved).length} saved</Badge>
                  {nullRows.length > 0 && <Badge tone="amber">{nullRows.length} blank (no score)</Badge>}
                  {changedRows.length > 0 && <Badge tone="amber">{changedRows.length} to save</Badge>}
                  {invalidCount > 0 && <Badge tone="rose">{invalidCount} invalid</Badge>}
                </div>
              </div>

              <div className="max-h-[560px] overflow-auto">
                <table className="w-full min-w-[620px] border-separate border-spacing-0 text-sm">
                  <thead className="sticky top-0 z-[1] bg-slate-100 text-slate-600">
                    <tr>
                      {["#", "Student Name", "Sex", "Adm No.", "Score /100"].map((h) => (
                        <th key={h} className="border-b border-slate-200 px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wide">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={r.s.id} className={cls("transition-colors hover:bg-indigo-50/50", r.isSaved && r.savedVal !== null ? "bg-emerald-50/50" : i % 2 ? "bg-slate-50/60" : "bg-white")}>
                        <td className="border-b border-slate-100 px-3 py-2 text-xs font-bold tabular-nums text-slate-500">{i + 1}</td>
                        <td className="border-b border-slate-100 px-3 py-2 font-semibold text-slate-900">{r.s.name}</td>
                        <td className="border-b border-slate-100 px-3 py-2">
                          <span className={cls("inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold", r.s.gender === "female" ? "bg-amber-100 text-amber-900" : "bg-sky-100 text-sky-900")}>
                            {r.s.gender === "female" ? "Female" : "Male"}
                          </span>
                        </td>
                        <td className="border-b border-slate-100 px-3 py-2 text-[11px] text-slate-500">{r.s.admissionNo}</td>
                        <td className="border-b border-slate-100 px-3 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={(el) => { inputsRef.current[i] = el; }}
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              inputMode="decimal"
                              placeholder="—"
                              value={r.raw}
                              onChange={(e) => { setValues((v) => ({ ...v, [r.s.id]: e.target.value })); setMsg(null); }}
                              onKeyDown={(e) => onKey(e, i)}
                              aria-label={`Score out of 100 for ${r.s.name}`}
                              className={cls(
                                "h-9 w-24 rounded-lg border bg-white px-2 text-center text-sm font-semibold tabular-nums outline-none transition [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
                                r.invalid
                                  ? "border-rose-400 bg-rose-50 text-rose-700"
                                  : r.changed
                                    ? "border-amber-400 bg-amber-50"
                                    : r.isSaved && r.savedVal !== null
                                      ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                                      : "border-slate-300 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100",
                              )}
                            />
                            {r.isSaved && r.savedVal !== null && <span className="text-emerald-600" title="Saved">✔</span>}
                            {r.isSaved && r.savedVal === null && <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600" title="Saved as no score (did not sit)">No score</span>}
                            {r.changed && r.hasRecord && (
                              <>
                                <span className="text-[10px] font-semibold text-amber-700">was {r.savedVal === null ? "—" : r.savedVal}</span>
                                <button
                                  type="button"
                                  title="Undo this edit"
                                  onClick={() => setValues((v) => ({ ...v, [r.s.id]: r.savedVal === null || r.savedVal === undefined ? "" : String(r.savedVal) }))}
                                  className="rounded px-1 text-xs font-bold text-slate-500 hover:bg-slate-100"
                                >
                                  ↺
                                </button>
                              </>
                            )}
                            {r.invalid && <span className="text-[11px] font-bold text-rose-600">0–100</span>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="sticky bottom-0 z-10 space-y-2 border-t border-slate-200 bg-white/95 px-5 py-3 backdrop-blur">
                {msg && <div className={cls("rounded-lg border px-3 py-2 text-sm font-semibold", TONES[msg.tone])}>{msg.text}</div>}
                {invalidCount > 0 && <div className={cls("rounded-lg border px-3 py-2 text-xs font-semibold", TONES.err)}>Fix the {invalidCount} red score{invalidCount === 1 ? "" : "s"} first (allowed: 0 to 100).</div>}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button onClick={resetAll} disabled={saving} className={cls(btnGhost, "px-4 py-2")}>✕ Clear</button>
                  <button onClick={() => void submit()} disabled={!canSend} className={cls(btnPrimary, "px-5 py-2 disabled:cursor-not-allowed disabled:opacity-50")}>
                    {saving
                      ? "Saving…"
                      : changedRows.length === 0
                        ? "✓ Nothing to save"
                        : `${anySaved ? "🔄 Update" : "📤 Submit"} Scores (${changedRows.length + nullRows.length})`}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
