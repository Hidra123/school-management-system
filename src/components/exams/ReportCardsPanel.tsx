"use client";

import { useMemo, useState } from "react";
import { EmptyState, Loader, inputCls } from "@/components/ui";
import {
  REPORT_CARD_CSS,
  REPORT_CARD_PREVIEW_CSS,
  buildReportCardHtml,
  openReportCardPrintWindow,
  type ReportCardIdentity,
  type ReportCardSet,
} from "@/lib/reportCardTemplate";
import { cls, useFetch } from "@/lib/utils";

type ClassRow = { id: number; name: string; section: string };
type ExamRow = { id: number; name: string; status: string };

/** Examination Center → Report Cards: one A4 card per student, printed from a clean window. */
export default function ReportCardsPanel() {
  const classesFetch = useFetch<ClassRow[]>("/api/classes");
  const examsFetch = useFetch<ExamRow[]>("/api/exams");
  const identityFetch = useFetch<ReportCardIdentity>("/api/school-settings");
  const classList = classesFetch.data ?? [];
  const examList = examsFetch.data ?? [];
  const identity = identityFetch.data;

  const [classId, setClassId] = useState("");
  const [examId, setExamId] = useState("");
  const [search, setSearch] = useState("");
  const [studentId, setStudentId] = useState("");
  const [data, setData] = useState<ReportCardSet | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<"none" | "all" | number>("none");

  function resetPreview() {
    setData(null);
    setPreview("none");
    setStudentId("");
    setError(null);
  }

  async function loadData(): Promise<ReportCardSet | null> {
    if (!classId || !examId) return null;
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/exams/report-cards?classId=${classId}&examId=${examId}`);
      const body = await r.json().catch(() => null);
      if (!r.ok) throw new Error(body?.error || "Could not load report cards.");
      const set = body as ReportCardSet;
      setData(set);
      return set;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load report cards.");
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function generateAll() {
    const set = await loadData();
    if (!set) return;
    if (set.cards.length === 0) {
      setError("No scores found for this class and exam yet.");
      setPreview("none");
      return;
    }
    setPreview("all");
  }

  async function generateSingle() {
    if (!studentId) return;
    const set = data ?? (await loadData());
    if (!set) return;
    setPreview(Number(studentId));
  }

  function onSearch(value: string) {
    setSearch(value);
    setStudentId("");
    // Load the student list on demand, like typing a name before "Generate All".
    if (value.trim() && !data && !loading && classId && examId) void loadData();
  }

  const matches = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return q ? data.cards.filter((c) => c.student.name.toLowerCase().includes(q)) : data.cards;
  }, [data, search]);

  const shown = useMemo(() => {
    if (!data || preview === "none") return [];
    return preview === "all" ? data.cards : data.cards.filter((c) => c.student.id === preview);
  }, [data, preview]);

  const html = useMemo(
    () => (data && identity ? shown.map((c) => buildReportCardHtml(c, identity, data.criteria, data.levels)).join("") : ""),
    [shown, data, identity],
  );

  const noBehavior = data ? data.cards.length - data.behaviorSubmitted : 0;
  const identityMissing = !!identity && (!identity.academicMasterName.trim() || !identity.headOfSchoolName.trim());

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      <div className="bg-gradient-to-r from-slate-900 to-indigo-950 px-5 py-3">
        <p className="text-sm font-bold text-white">🪪 Individual Student Report Cards</p>
      </div>
      <div className="space-y-4 p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className={cls("rounded-xl border p-3", classId ? "border-slate-200 bg-slate-50" : "border-violet-200 bg-violet-50/50")}>
            <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-violet-700">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-violet-600 text-[10px] text-white">1</span> Select Class
            </p>
            <select
              className={inputCls}
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                setExamId("");
                setSearch("");
                resetPreview();
              }}
            >
              <option value="">-- Select Class --</option>
              {classList.map((c) => (
                <option key={c.id} value={c.id}>{c.name}{c.section ? ` ${c.section}` : ""}</option>
              ))}
            </select>
          </div>
          <div className={cls("rounded-xl border p-3", classId && !examId ? "border-violet-200 bg-violet-50/50" : "border-slate-200 bg-slate-50")}>
            <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-violet-700">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-violet-600 text-[10px] text-white">2</span> Select Exam
            </p>
            <select
              className={inputCls}
              value={examId}
              disabled={!classId}
              onChange={(e) => {
                setExamId(e.target.value);
                resetPreview();
              }}
            >
              <option value="">-- Select Exam --</option>
              {examList.map((x) => (
                <option key={x.id} value={x.id}>{x.name}</option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={generateAll}
          disabled={!classId || !examId || loading || !identity}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          📚 Generate All Reports
        </button>

        <div className="rounded-xl border border-slate-200 p-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">🔍 Search &amp; Print Single Student</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input className={cls(inputCls, "flex-1")} value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Type student name to search..." />
            <select className={cls(inputCls, "sm:w-64")} value={studentId} onChange={(e) => setStudentId(e.target.value)} disabled={!classId || !examId}>
              <option value="">-- Select student --</option>
              {matches.map((c) => (
                <option key={c.student.id} value={c.student.id}>{c.student.name}</option>
              ))}
            </select>
            <button
              onClick={generateSingle}
              disabled={!studentId || loading || !identity}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              🧾 Generate Report
            </button>
          </div>
        </div>

        {identityFetch.error && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
            School identity could not be loaded, so report cards cannot be generated: {identityFetch.error}
          </p>
        )}
        {identityMissing && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
            The Head of School or Academic Master name is not set yet. Ask the admin to fill <b>Names &amp; Signatures</b> in Admin Settings, otherwise the signature area prints empty.
          </p>
        )}

        {loading && <Loader label="Loading report cards..." />}
        {error && <EmptyState icon="⚠️" title="Could not generate report cards" message={error} />}

        {data && !loading && preview !== "none" && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => openReportCardPrintWindow(html, `Progress Reports - ${data.className}${data.section ? ` ${data.section}` : ""}`)}
                disabled={!html}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50"
              >
                🖨️ {preview === "all" ? `Print All Reports (${shown.length})` : "Print This Report"}
              </button>
              <span className="text-xs font-semibold text-slate-500">
                A4 portrait · one report per page · allow pop-ups if the print window does not open
              </span>
            </div>
            {noBehavior > 0 && (
              <p className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-800">
                {noBehavior} student(s) have no behaviour submitted by the Class Teacher yet (shown as —).{" "}
                {data.classTeacherName ? `Class Teacher: ${data.classTeacherName}.` : "No Class Teacher is set for this class — set one in Manage Classes."}
              </p>
            )}
            {data.withoutScores > 0 && (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600">
                {data.withoutScores} student(s) with no scores for this exam are left out.
              </p>
            )}
            <style>{REPORT_CARD_CSS + REPORT_CARD_PREVIEW_CSS}</style>
            <div className="rc-preview overflow-x-auto" dangerouslySetInnerHTML={{ __html: html }} />
          </>
        )}
      </div>
    </div>
  );
}
