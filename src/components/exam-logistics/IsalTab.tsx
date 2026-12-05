"use client";

import { useMemo, useState } from "react";
import { EmptyState, Loader, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import {
  ATTENDANCE_API,
  ATTENDANCE_LIST_CSS,
  classLabel,
  councilDistrict,
  formLabel,
  isalPagesHtml,
  type AttendanceData,
  type AttSubject,
} from "@/lib/attendanceListTemplate";
import { EXAM_LOGISTICS_BASE_CSS, openExamLogisticsPrintWindow } from "@/lib/examLogisticsPrint";
import type { ReportCardIdentity } from "@/lib/reportCardTemplate";
import { useFetch } from "@/lib/utils";

type Meta = { title?: string; district?: string; centre?: string; form?: string };

const ALL = "all";

/** Exam Logistics → ISAL: Individual Subject Attendance List for one subject, or one list for every subject of a class. */
export default function IsalTab() {
  const baseFetch = useFetch<AttendanceData>(ATTENDANCE_API);
  const identityFetch = useFetch<ReportCardIdentity>("/api/school-settings");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [meta, setMeta] = useState<Meta>({});
  const [official, setOfficial] = useState(false);
  const rosterFetch = useFetch<AttendanceData>(classId ? `${ATTENDANCE_API}?classId=${classId}` : null);

  const roster = rosterFetch.data ?? null;
  const students = useMemo(() => roster?.students ?? [], [roster]);
  const subjects = useMemo(() => baseFetch.data?.subjects ?? [], [baseFetch.data]);
  const cls = baseFetch.data?.classes.find((c) => String(c.id) === classId) ?? null;
  const className = cls ? classLabel(cls) : "";
  const unnumbered = students.filter((s) => !s.examNumber).length;

  // Number of candidates registered for each subject of this class.
  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const sub of subjects) m.set(sub.id, students.filter((st) => st.subjectIds.includes(sub.id)).length);
    return m;
  }, [subjects, students]);

  const selected: AttSubject[] =
    subjectId === ALL ? subjects.filter((s) => (counts.get(s.id) ?? 0) > 0) : subjects.filter((s) => String(s.id) === subjectId);

  // Header fields start from the saved Sitting Plan / school settings; everything can be typed over.
  const examTitle = meta.title ?? roster?.meta?.examTitle ?? "";
  const district = meta.district ?? (roster?.meta?.district || councilDistrict(identityFetch.data?.councilName));
  const centreNo = meta.centre ?? roster?.meta?.centreNo ?? "";
  const formText = meta.form ?? formLabel(className);
  const schoolName = identityFetch.data?.schoolName ?? "";

  function buildHtml(list: AttSubject[]): string {
    return list
      .map((sub) =>
        isalPagesHtml({
          identity: identityFetch.data ?? null,
          official,
          examTitle: examTitle.trim(),
          schoolName,
          district: district.trim(),
          formText: formText.trim(),
          centreNo: centreNo.trim(),
          subjectName: sub.name,
          code: sub.code,
          students: students.filter((st) => st.subjectIds.includes(sub.id)),
        }),
      )
      .join("");
  }

  const canPrint =
    selected.length > 0 && selected.every((s) => (counts.get(s.id) ?? 0) > 0) && unnumbered === 0 && students.length > 0 && examTitle.trim() !== "";

  function print() {
    if (!canPrint) return;
    openExamLogisticsPrintWindow(buildHtml(selected), {
      title: `ISAL ${className}`,
      orientation: "portrait",
      extraCss: ATTENDANCE_LIST_CSS,
      margin: "8mm",
    });
  }

  if (baseFetch.loading && !baseFetch.data) return <Loader />;
  if (baseFetch.error) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{baseFetch.error}</p>;
  const classes = baseFetch.data?.classes ?? [];
  const previewList = selected.slice(0, 1);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Class</span>
          <select
            className={inputCls}
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSubjectId("");
              setMeta((m) => ({ ...m, form: undefined })); // the Form text follows the class again
            }}
          >
            <option value="">Select a class...</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {classLabel(c)} — {c.studentCount} students
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Subject</span>
          <select className={inputCls} value={subjectId} disabled={!classId || !roster} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Select a subject...</option>
            <option value={ALL}>All subjects (one list for each)</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.code ? ` (${s.code})` : ""} — {counts.get(s.id) ?? 0} candidates
              </option>
            ))}
          </select>
        </label>
      </div>

      {classes.length === 0 && <EmptyState icon="📝" title="No classes yet" message="Add classes and students first." />}
      {!classId && classes.length > 0 && <EmptyState icon="📝" title="Choose a class and a subject" message="An ISAL lists the candidates who sit one subject, by examination number, with space for signature and marks." />}
      {classId && rosterFetch.loading && !roster && <Loader />}
      {classId && rosterFetch.error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{rosterFetch.error}</p>}
      {classId && roster && students.length === 0 && <EmptyState icon="👥" title="No students in this class" message="Approved students of this class will appear here." />}

      {classId && roster && students.length > 0 && (
        <>
          {unnumbered > 0 && (
            <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">
              {unnumbered} of {students.length} students have no examination number. Open the Examination Numbers tab and generate the numbers first; the list follows the numbers.
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-500 sm:col-span-2">
              Examination title (printed at the top, type it)
              <input className={`${inputCls} mt-1`} value={examTitle} maxLength={150} placeholder="e.g. MOCK EXAMINATION 2026" onChange={(e) => setMeta({ ...meta, title: e.target.value })} />
            </label>
            <label className="block text-xs font-bold text-slate-500">
              Form
              <input className={`${inputCls} mt-1`} value={formText} maxLength={60} onChange={(e) => setMeta({ ...meta, form: e.target.value })} />
            </label>
            <label className="block text-xs font-bold text-slate-500">
              Centre No
              <input className={`${inputCls} mt-1`} value={centreNo} maxLength={30} placeholder="e.g. S6790" onChange={(e) => setMeta({ ...meta, centre: e.target.value })} />
            </label>
            <label className="block text-xs font-bold text-slate-500 sm:col-span-2">
              District
              <input className={`${inputCls} mt-1`} value={district} maxLength={100} onChange={(e) => setMeta({ ...meta, district: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 sm:col-span-2">
              <input type="checkbox" checked={official} onChange={(e) => setOfficial(e.target.checked)} />
              Also print the official header (logos and ministry lines from Admin Settings)
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={print} disabled={!canPrint} className={btnPrimary}>
              🖨️ Print {subjectId === ALL ? `${selected.length} lists` : "ISAL"}
            </button>
            {subjectId === "" && <span className="text-xs text-amber-700">Choose a subject to print.</span>}
            {subjectId === ALL && selected.length === 0 && <span className="text-xs text-amber-700">No candidate is registered for any subject in this class.</span>}
            {subjectId !== "" && selected.length > 0 && examTitle.trim() === "" && <span className="text-xs text-amber-700">Type the examination title to print.</span>}
            {subjectId !== "" && selected.length === 1 && (counts.get(selected[0].id) ?? 0) === 0 && <span className="text-xs text-amber-700">No candidate is registered for this subject (see Map Students).</span>}
            <button onClick={() => setMeta({})} className={btnGhost} type="button">
              Reset fields
            </button>
          </div>

          {previewList.length > 0 && (
            <div className="at-preview at-portrait overflow-x-auto rounded-xl border border-slate-200 bg-slate-100 p-3">
              <style>{EXAM_LOGISTICS_BASE_CSS + ATTENDANCE_LIST_CSS}</style>
              {subjectId === ALL && selected.length > 1 && (
                <p className="mb-2 text-center text-xs font-semibold text-slate-500">Preview of {previewList[0].name}; {selected.length} lists will be printed.</p>
              )}
              <div dangerouslySetInnerHTML={{ __html: buildHtml(previewList) }} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
