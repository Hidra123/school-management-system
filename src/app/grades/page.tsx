"use client";

import { useMemo, useState } from "react";
import {
  EmptyState,
  PageHeader,
  inputCls,
  scoreTone,
} from "@/components/ui";
import AppShell from "@/components/AppShell";
import SubmitScoresPanel from "@/components/SubmitScoresPanel";
import { useAuth } from "@/components/AuthProvider";
import { EXAM_TYPES } from "@/lib/examTypes";
import { cls, delJSON, shortDate, useFetch } from "@/lib/utils";

type ClassRow = { id: number; name: string; section: string };
type SubjectRow = { id: number; name: string; code: string; isOptional?: boolean };
type StudentRow = { id: number; admissionNo: string; name: string; gender: "male" | "female" };
type GradeRow = {
  id: number;
  studentId: number;
  subjectId: number;
  examType: string;
  term: string;
  examId: number | null;
  score: number | null; // null = no score (did not sit); 0 = real zero
  createdAt: string;
  studentName: string;
  admissionNo: string;
  subjectName: string;
};
function examLabel(key: string): string {
  if (key === "SE") return "School Examination (SE)";
  if (key === "CA") return "Continuously Assessment (CAs)";
  const legacy: Record<string, string> = {
    midterm: "School Examination (SE)",
    final: "School Examination (SE)",
    assignment: "Continuously Assessment (CAs)",
    quiz: "Continuously Assessment (CAs)",
    project: "Continuously Assessment (CAs)",
  };
  return legacy[key] ?? key;
}

export default function GradesPage() {
  const { user } = useAuth();
  // Bumped when a score is deleted below, so the entry sheet re-reads saved scores.
  const [panelKey, setPanelKey] = useState(0);

  // ---------- Records list (chini) ----------
  const [fClass, setFClass] = useState("");
  const [fSubject, setFSubject] = useState("");
  const [fExam, setFExam] = useState("");

  const classesFetch = useFetch<ClassRow[]>("/api/classes?strict=1");
  const subjectsFetch = useFetch<SubjectRow[]>("/api/subjects?strict=1");
  const classList = classesFetch.data ?? [];
  const subjectList = subjectsFetch.data ?? [];

  // ---------- Records list ----------
  const listUrl = useMemo(() => {
    const p = new URLSearchParams();
    if (fClass) p.set("classId", fClass);
    if (fSubject) p.set("subjectId", fSubject);
    if (fExam) p.set("examType", fExam);
    const qs = p.toString();
    return qs ? `/api/grades?${qs}` : "/api/grades";
  }, [fClass, fSubject, fExam]);
  const records = useFetch<GradeRow[]>(listUrl);
  const gradeList = records.data ?? [];

  // Class + Subject define the roster; exam category narrows the score.
  // The roster always shows EVERY student, including those with no saved score.
  // 
  // 
  // 
  // When class or subject is not selected, only existing grade records are listed.
  const recordsRosterSelected = !!(fClass && fSubject);
  const recordsRosterUrl = useMemo(
    () => (recordsRosterSelected ? `/api/students?classId=${fClass}&subjectId=${fSubject}&strict=1` : null),
    [recordsRosterSelected, fClass, fSubject],
  );
  const recordsRoster = useFetch<StudentRow[]>(recordsRosterUrl);

  type DisplayRow = { student: StudentRow; grade: GradeRow | null };
  const displayRows: DisplayRow[] | null = useMemo(() => {
    if (!recordsRosterSelected) return null;
    const roster = recordsRoster.data ?? [];
    return roster.map((s) => ({ student: s, grade: gradeList.find((g) => g.studentId === s.id) ?? null }));
  }, [recordsRosterSelected, recordsRoster.data, gradeList]);
  const recordsFSubjectName = subjectList.find((s) => String(s.id) === fSubject)?.name ?? "";

  async function removeGrade(g: GradeRow) {
    if (!window.confirm(`Delete ${g.studentName}'s score (${examLabel(g.examType)})?`)) return;
    try {
      await delJSON(`/api/grades/${g.id}`);
      records.refresh();
      setPanelKey((k) => k + 1);
      recordsRoster.refresh();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Failed to delete.");
    }
  }

  return (
    <AppShell permission="grades.view">
      <div className="space-y-6">
        {user?.staffRole === "academic_master" && (
          <div className="flex items-center gap-2 rounded-xl bg-violet-50 px-4 py-2.5 text-xs font-semibold text-violet-700 ring-1 ring-inset ring-violet-100">
            🎓 As Academic Master you admit students in ALL classes (Students page), but here in Submit Scores you only see the classes and subjects assigned to you by the admin.
          </div>
        )}
        <PageHeader icon="📝" title="Submit Scores" subtitle="Pick Class, Subject, Exam Category and Exam Name, then enter the scores." />

        <SubmitScoresPanel refreshKey={panelKey} />

        {/* ==================== RECORDS (angalia + futa) ==================== */}
        <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xl shadow-slate-200/60">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-violet-600 via-indigo-600 to-purple-700 px-6 py-4">
            <div>
              <p className="text-sm font-bold text-white">📋 Score Records</p>
              <p className="text-[11px] text-violet-100">View and manage submitted scores</p>
            </div>
            <button onClick={() => records.refresh()} className="rounded-lg bg-white/10 backdrop-blur-sm px-4 py-2 text-xs font-bold text-white hover:bg-white/20 transition-all duration-200 border border-white/20">
              🔄 Reload
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-violet-50/30 p-5 sm:grid-cols-3">
            <select value={fClass} onChange={(e) => setFClass(e.target.value)} className={inputCls}>
              <option value="">All classes</option>
              {classList.map((c) => (
                <option key={c.id} value={c.id}>{c.name}{c.section ? ` — ${c.section}` : ""}</option>
              ))}
            </select>
            <select value={fSubject} onChange={(e) => setFSubject(e.target.value)} className={inputCls}>
              <option value="">All subjects</option>
              {subjectList.map((s) => (
                <option key={s.id} value={s.id}>{s.name}{s.code ? ` (${s.code})` : ""}</option>
              ))}
            </select>
            <select value={fExam} onChange={(e) => setFExam(e.target.value)} className={inputCls}>
              <option value="">All exam types</option>
              {EXAM_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          {recordsRosterSelected ? (
            recordsRoster.loading && !displayRows?.length ? (
              <div className="flex flex-col items-center justify-center py-12">
                <div className="relative mb-4">
                  <div className="h-12 w-12 animate-spin rounded-full border-4 border-violet-200 border-t-violet-600"></div>
                </div>
                <p className="text-sm font-semibold text-slate-600">Loading records...</p>
              </div>
            ) : !displayRows || displayRows.length === 0 ? (
              <EmptyState icon="👨‍🎓" title="No students in this class" message="This class has no students enrolled for this subject." />
            ) : (
              <div className="overflow-x-auto">
                <div className="mb-4 flex items-center justify-between px-6">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <div className="h-3 w-3 rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600"></div>
                      <span className="text-xs font-semibold text-slate-600">Scored</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-3 w-3 rounded-full bg-gradient-to-r from-amber-400 to-orange-500"></div>
                      <span className="text-xs font-semibold text-slate-600">Not Scored</span>
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-slate-500">
                    {displayRows.filter(r => r.grade && r.grade.score !== null).length} / {displayRows.length} students scored
                  </div>
                </div>
                <table className="w-full text-sm">
                  <thead className="bg-gradient-to-r from-slate-100 to-violet-50/50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Student</th>
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Subject</th>
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Exam Type</th>
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Term</th>
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Score</th>
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Date</th>
                      <th className="px-4 py-3 text-right text-xs font-bold text-slate-600">Act</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayRows.map(({ student: s, grade: g }) => (
                      <tr 
                        key={s.id} 
                        className={cls(
                          "transition-all duration-200 hover:bg-violet-50/60 hover:shadow-sm",
                          !g && "bg-gradient-to-r from-amber-50/40 to-orange-50/40 hover:from-amber-50/60 hover:to-orange-50/60"
                        )}
                      >
                        <td className="px-4 py-3 font-semibold text-slate-800">
                          {s.name}
                          <p className="text-[11px] font-normal text-slate-400">{s.admissionNo}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{g?.subjectName ?? recordsFSubjectName}</td>
                        <td className="px-4 py-3 text-slate-600">{examLabel(g?.examType ?? fExam) || "All exam types"}</td>
                        <td className="px-4 py-3 text-slate-600">{g?.term ?? "—"}</td>
                        <td className="px-4 py-3">
                          {g ? (
                            g.score === null ? (
                              <span className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-bold text-slate-500 shadow-sm">— No score</span>
                            ) : (
                              <span className={cls("rounded-lg px-3 py-1 text-sm font-bold shadow-sm", scoreTone(g.score))}>
                                {g.score}
                              </span>
                            )
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="rounded-lg bg-gradient-to-r from-amber-100 to-orange-100 px-3 py-1 text-xs font-bold text-amber-700 border border-amber-200 shadow-sm">
                                ⚠️ Not submitted
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">{g ? shortDate(g.createdAt) : "—"}</td>
                        <td className="px-4 py-3 text-right">
                          {g && (
                            <button
                              onClick={() => void removeGrade(g)}
                              className="rounded-lg bg-gradient-to-r from-rose-100 to-red-100 px-3 py-1.5 text-xs font-bold text-rose-700 hover:from-rose-200 hover:to-red-200 transition-all duration-200 border border-rose-200 shadow-sm"
                            >
                              🗑️
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : gradeList.length === 0 ? (
            <EmptyState icon="📭" title="No score records" message="Scores you save above will appear here. Pick a Class and Subject above to see every student, including those without a score." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gradient-to-r from-slate-100 to-violet-50/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Student</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Subject</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Exam Type</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Term</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Score</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-600">Date</th>
                    <th className="px-4 py-3 text-right text-xs font-bold text-slate-600">Act</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {gradeList.map((g) => (
                    <tr key={g.id} className="transition-all duration-200 hover:bg-violet-50/60 hover:shadow-sm">
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {g.studentName}
                        <p className="text-[11px] font-normal text-slate-400">{g.admissionNo}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{g.subjectName}</td>
                      <td className="px-4 py-3 text-slate-600">{examLabel(g.examType)}</td>
                      <td className="px-4 py-3 text-slate-600">{g.term}</td>
                      <td className="px-4 py-3">
                        {g.score === null ? (
                          <span className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-bold text-slate-500 shadow-sm">— No score</span>
                        ) : (
                          <span className={cls("rounded-lg px-3 py-1 text-sm font-bold shadow-sm", scoreTone(g.score))}>
                            {g.score}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{shortDate(g.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => void removeGrade(g)}
                          className="rounded-lg bg-gradient-to-r from-rose-100 to-red-100 px-3 py-1.5 text-xs font-bold text-rose-700 hover:from-rose-200 hover:to-red-200 transition-all duration-200 border border-rose-200 shadow-sm"
                        >
                          🗑️
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
