"use client";

import { useMemo, useState } from "react";
import { EmptyState, Loader, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import {
  ATTENDANCE_API,
  ATTENDANCE_LIST_CSS,
  CAL_ROWS,
  CAL_ROWS_OFFICIAL,
  calPagesHtml,
  classLabel,
  councilDistrict,
  type AttendanceData,
} from "@/lib/attendanceListTemplate";
import { EXAM_LOGISTICS_BASE_CSS, openExamLogisticsPrintWindow } from "@/lib/examLogisticsPrint";
import type { ReportCardIdentity } from "@/lib/reportCardTemplate";
import { useFetch } from "@/lib/utils";

type Meta = { title?: string; district?: string; region?: string; centre?: string; date?: string };

/** Exam Logistics → CAL: Collective Attendance List of a class, one column for each subject. */
export default function CalTab() {
  const baseFetch = useFetch<AttendanceData>(ATTENDANCE_API);
  const identityFetch = useFetch<ReportCardIdentity>("/api/school-settings");
  const [classId, setClassId] = useState("");
  const [meta, setMeta] = useState<Meta>({});
  const [official, setOfficial] = useState(false);
  const [picked, setPicked] = useState<number[] | null>(null); // null = every subject that has candidates
  const rosterFetch = useFetch<AttendanceData>(classId ? `${ATTENDANCE_API}?classId=${classId}` : null);

  const roster = rosterFetch.data ?? null;
  const students = useMemo(() => roster?.students ?? [], [roster]);
  const subjects = useMemo(() => baseFetch.data?.subjects ?? [], [baseFetch.data]);
  const cls = baseFetch.data?.classes.find((c) => String(c.id) === classId) ?? null;
  const className = cls ? classLabel(cls) : "";
  const unnumbered = students.filter((s) => !s.examNumber).length;

  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const sub of subjects) m.set(sub.id, students.filter((st) => st.subjectIds.includes(sub.id)).length);
    return m;
  }, [subjects, students]);

  const defaultIds = subjects.filter((s) => (counts.get(s.id) ?? 0) > 0).map((s) => s.id);
  const chosenIds = picked ?? defaultIds;
  const chosen = subjects.filter((s) => chosenIds.includes(s.id));

  const examTitle = meta.title ?? roster?.meta?.examTitle ?? "";
  const district = meta.district ?? (roster?.meta?.district || councilDistrict(identityFetch.data?.councilName));
  const centreNo = meta.centre ?? roster?.meta?.centreNo ?? "";
  const region = meta.region ?? "";
  const dateText = meta.date ?? "";
  const schoolName = identityFetch.data?.schoolName ?? "";

  const html =
    students.length === 0
      ? ""
      : calPagesHtml({
          identity: identityFetch.data ?? null,
          official,
          examTitle: examTitle.trim(),
          schoolName,
          district: district.trim(),
          region: region.trim(),
          centreNo: centreNo.trim(),
          dateText: dateText.trim(),
          subjects: chosen,
          students,
        });

  const canPrint = students.length > 0 && unnumbered === 0 && chosen.length > 0 && examTitle.trim() !== "";
  const perPage = official ? CAL_ROWS_OFFICIAL : CAL_ROWS;
  const pageCount = Math.max(1, Math.ceil(students.length / perPage));

  function toggle(id: number) {
    setPicked(chosenIds.includes(id) ? chosenIds.filter((x) => x !== id) : [...chosenIds, id]);
  }

  function print() {
    if (!canPrint) return;
    openExamLogisticsPrintWindow(html, { title: `CAL ${className}`, orientation: "landscape", extraCss: ATTENDANCE_LIST_CSS, margin: "8mm" });
  }

  if (baseFetch.loading && !baseFetch.data) return <Loader />;
  if (baseFetch.error) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{baseFetch.error}</p>;
  const classes = baseFetch.data?.classes ?? [];

  return (
    <div className="space-y-4">
      <label className="block max-w-xl">
        <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Class</span>
        <select
          className={inputCls}
          value={classId}
          onChange={(e) => {
            setClassId(e.target.value);
            setPicked(null); // subjects follow the new class again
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

      {classes.length === 0 && <EmptyState icon="📋" title="No classes yet" message="Add classes and students first." />}
      {!classId && classes.length > 0 && <EmptyState icon="📋" title="Choose a class" message="A CAL lists every candidate of the class by examination number, with one column for each subject and a space to sign." />}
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
              <input className={`${inputCls} mt-1`} value={examTitle} maxLength={150} placeholder="e.g. FORM FOUR MOCK EXAMINATION 2026" onChange={(e) => setMeta({ ...meta, title: e.target.value })} />
            </label>
            <label className="block text-xs font-bold text-slate-500">
              District
              <input className={`${inputCls} mt-1`} value={district} maxLength={100} onChange={(e) => setMeta({ ...meta, district: e.target.value })} />
            </label>
            <label className="block text-xs font-bold text-slate-500">
              Region
              <input className={`${inputCls} mt-1`} value={region} maxLength={100} placeholder="e.g. KILIMANJARO" onChange={(e) => setMeta({ ...meta, region: e.target.value })} />
            </label>
            <label className="block text-xs font-bold text-slate-500">
              Centre No
              <input className={`${inputCls} mt-1`} value={centreNo} maxLength={30} placeholder="e.g. S6790" onChange={(e) => setMeta({ ...meta, centre: e.target.value })} />
            </label>
            <label className="block text-xs font-bold text-slate-500">
              Month and year (top right)
              <input className={`${inputCls} mt-1`} value={dateText} maxLength={40} placeholder="e.g. MAY, 2026" onChange={(e) => setMeta({ ...meta, date: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 sm:col-span-2">
              <input type="checkbox" checked={official} onChange={(e) => setOfficial(e.target.checked)} />
              Also print the official header (logos and ministry lines from Admin Settings)
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Subject columns ({chosen.length} chosen)</p>
              <div className="flex gap-2 text-xs font-bold">
                <button type="button" className="text-indigo-600 hover:underline" onClick={() => setPicked(subjects.map((s) => s.id))}>
                  All
                </button>
                <button type="button" className="text-indigo-600 hover:underline" onClick={() => setPicked([])}>
                  None
                </button>
                <button type="button" className="text-indigo-600 hover:underline" onClick={() => setPicked(null)}>
                  Only subjects with candidates
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((s) => (
                <label key={s.id} className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={chosenIds.includes(s.id)} onChange={() => toggle(s.id)} />
                  <span>
                    {s.name}
                    <span className="ml-1 text-xs text-slate-400">({counts.get(s.id) ?? 0})</span>
                  </span>
                </label>
              ))}
            </div>
            {chosen.length > 16 && <p className="mt-2 text-xs font-semibold text-amber-700">More than 16 subject columns make the columns very narrow. Untick the subjects this class does not sit.</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={print} disabled={!canPrint} className={btnPrimary}>
              🖨️ Print CAL ({pageCount} page{pageCount === 1 ? "" : "s"})
            </button>
            {examTitle.trim() === "" && <span className="text-xs text-amber-700">Type the examination title to print.</span>}
            {chosen.length === 0 && <span className="text-xs text-amber-700">Choose at least one subject column.</span>}
            <button onClick={() => setMeta({})} className={btnGhost} type="button">
              Reset fields
            </button>
          </div>

          {html && (
            <div className="at-preview at-landscape overflow-x-auto rounded-xl border border-slate-200 bg-slate-100 p-3">
              <style>{EXAM_LOGISTICS_BASE_CSS + ATTENDANCE_LIST_CSS}</style>
              <div dangerouslySetInnerHTML={{ __html: html }} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
