"use client";

import { useMemo, useState } from "react";
import { EmptyState, Loader, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { openExamLogisticsPrintWindow } from "@/lib/examLogisticsPrint";
import type { ReportCardIdentity } from "@/lib/reportCardTemplate";
import {
  DEFAULT_AISLE_EVERY,
  DEFAULT_COLS,
  DOOR_LABELS,
  DOOR_POSITIONS,
  MAX_PER_ROOM,
  MAX_ROOMS,
  TABLE_LABELS,
  TABLE_POSITIONS,
  assignSeats,
  minRooms,
  parseColCounts,
  roomStudents,
  sortByExamNumber,
  splitColumns,
  splitEvenly,
  validateRooms,
  type DoorPosition,
  type RoomConfig,
  type TablePosition,
} from "@/lib/sittingPlan";
import { SITTING_PLAN_CSS, SITTING_PLAN_FOOTER_HTML, examSheetHeaderHtml, roomPlanHtml, type SeatCell } from "@/lib/sittingPlanTemplate";
import { putJSON, useFetch } from "@/lib/utils";

type ClassRow = { id: number; name: string; section: string; studentCount: number; numberedCount: number; hasPlan: boolean };
type Student = { id: number; name: string; gender: "male" | "female"; examNumber: string | null };
type SavedRoom = { roomNo: number; studentCount: number; colCounts: number[]; aisleEvery: number; door: string; table: string; seats: { row: number; col: number; studentId: number }[] };
type Saved = { updatedAt: string; examTitle: string; examBoard: string; examName: string; district: string; centreNo: string; rooms: SavedRoom[] };
type SubjectRow = { id: number; name: string; code: string };
type Base = { maxPerRoom: number; classes: ClassRow[]; subjects: SubjectRow[] };
type Roster = Base & { students: Student[]; saved: Saved | null };
type Draft = { counts: string; aisle: string; door: DoorPosition; table: TablePosition };
type Meta = { title?: string; board?: string; examName?: string; district?: string; centre?: string; subjectId?: string; code?: string };
type Msg = { text: string; ok: boolean } | null;

const API = "/api/exam-logistics/sitting-plan";
const BOARDS = ["NECTA", "TAHOSA", "TAHISCO", "CSSC", "CASA"];
const EXAM_NAMES: [string, string][] = [
  ["FTNA", "Form Two National Assessment"],
  ["CSEE", "Certificate of Secondary Education Examination"],
  ["RMES", "Regional Mock Examination Assessment"],
  ["DMES", "District Mock Examination Assessment"],
  ["Joint Examination Assessment", ""],
  ["Post Mock Examination Assessment", ""],
];

function defaultDrafts(total: number, rooms: number): Draft[] {
  return splitEvenly(total, rooms).map((count) => ({
    counts: splitColumns(count, DEFAULT_COLS).join(","),
    aisle: String(DEFAULT_AISLE_EVERY),
    door: "front-left",
    table: "front-center",
  }));
}

function savedToDrafts(saved: SavedRoom[]): Draft[] {
  return saved.map((r) => ({
    counts: r.colCounts.join(","),
    aisle: String(r.aisleEvery ?? DEFAULT_AISLE_EVERY),
    door: (DOOR_POSITIONS as readonly string[]).includes(r.door) ? (r.door as DoorPosition) : "front-left",
    table: (TABLE_POSITIONS as readonly string[]).includes(r.table) ? (r.table as TablePosition) : "front-center",
  }));
}

/** Exam Logistics → Sitting Plan: one plan per class (Form 2 and Form 4), rooms of at most 40 students. */
export default function SittingPlanTab() {
  const baseFetch = useFetch<Base>(API);
  const identityFetch = useFetch<ReportCardIdentity>("/api/school-settings");
  const [classId, setClassId] = useState("");
  const rosterFetch = useFetch<Roster>(classId ? `${API}?classId=${classId}` : null);
  const [draft, setDraft] = useState<Draft[] | null>(null);
  const [metaDraft, setMetaDraft] = useState<Meta>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const roster = rosterFetch.data ?? null;
  const students = useMemo(() => roster?.students ?? [], [roster]);
  const total = students.length;
  const unnumbered = students.filter((s) => !s.examNumber).length;
  const cls = baseFetch.data?.classes.find((c) => String(c.id) === classId) ?? null;
  const className = cls ? (cls.section ? `${cls.name} (${cls.section})` : cls.name) : "";

  const drafts: Draft[] = draft ?? (roster?.saved ? savedToDrafts(roster.saved.rooms) : defaultDrafts(total, minRooms(total)));
  const parsed: RoomConfig[] = drafts.map((d) => ({ colCounts: parseColCounts(d.counts), aisleEvery: Number(d.aisle), door: d.door, table: d.table }));
  const problem = total === 0 ? null : validateRooms(parsed, total);
  const assigned = parsed.reduce((sum, r) => sum + (r.colCounts.every(Number.isInteger) ? roomStudents(r) : 0), 0);

  // Header fields. District starts from the council name (ROMBO DISTRICT COUNCIL -> ROMBO); everything can be typed over.
  const councilDistrict = (identityFetch.data?.councilName ?? "").replace(/\s*(district\s+)?council\s*$/i, "").trim();
  const saved = roster?.saved ?? null;
  const examTitle = metaDraft.title ?? saved?.examTitle ?? "";
  const board = metaDraft.board ?? saved?.examBoard ?? "";
  const examName = metaDraft.examName ?? saved?.examName ?? "";
  const district = metaDraft.district ?? (saved?.district || councilDistrict);
  const centreNo = metaDraft.centre ?? saved?.centreNo ?? "";
  const schoolName = identityFetch.data?.schoolName ?? "";
  // Subject and its code are chosen for each paper that is printed (they are not saved with the plan).
  const subjectList = baseFetch.data?.subjects ?? [];
  const subjectId = metaDraft.subjectId ?? "";
  const subject = subjectList.find((s) => String(s.id) === subjectId) ?? null;
  const code = metaDraft.code ?? subject?.code ?? "";
  const headerFor = (roomNo: number) =>
    examSheetHeaderHtml({ title: examTitle.trim(), schoolName, className, district: district.trim(), centreNo: centreNo.trim(), board: board.trim(), examName: examName.trim(), subject: subject?.name ?? "", code: code.trim(), roomNo });

  const parsedKey = JSON.stringify(parsed);
  const seated = useMemo(() => {
    if (problem || unnumbered > 0 || total === 0) return null;
    const sorted = sortByExamNumber(students.filter((s): s is Student & { examNumber: string } => !!s.examNumber));
    const seatsByRoom = assignSeats(sorted, parsed);
    const byId = new Map(sorted.map((s) => [s.id, s]));
    return seatsByRoom.map((seats) => {
      const cells: Record<string, SeatCell> = {};
      for (const seat of seats) {
        const s = byId.get(seat.studentId);
        if (s) cells[`${seat.row}-${seat.col}`] = { examNumber: s.examNumber, name: s.name };
      }
      return cells;
    });
    // parsed is rebuilt each render; parsedKey keeps the memo stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem, unnumbered, total, students, parsedKey]);

  const notInSaved =
    saved && !draft ? students.filter((s) => !saved.rooms.some((r) => r.seats.some((x) => x.studentId === s.id))).length : 0;

  function update(i: number, patch: Partial<Draft>) {
    setMsg(null);
    setDraft(drafts.map((d, idx) => (idx === i ? { ...d, ...patch } : d)));
  }

  /** Typing a number of students for a room shares them evenly over the same columns. */
  function changeStudents(i: number, value: string) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1) return;
    const cols = parseColCounts(drafts[i].counts).length || DEFAULT_COLS;
    update(i, { counts: splitColumns(n, cols).join(",") });
  }

  function changeRoomCount(k: number) {
    setMsg(null);
    setDraft(defaultDrafts(total, k));
  }

  async function save() {
    if (problem || !classId) return;
    setBusy(true);
    setMsg(null);
    try {
      await putJSON(API, {
        classId: Number(classId),
        examTitle: examTitle.trim(),
        examBoard: board.trim(),
        examName: examName.trim(),
        district: district.trim(),
        centreNo: centreNo.trim(),
        rooms: parsed,
      });
      setDraft(null);
      setMetaDraft((m) => ({ subjectId: m.subjectId, code: m.code })); // the subject chosen for printing stays
      setMsg({ text: "✅ Sitting plan saved.", ok: true });
      rosterFetch.refresh();
      baseFetch.refresh();
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Could not save.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  function print() {
    if (!seated || !examTitle.trim()) return;
    const pages = seated.map(
      (cells, i) =>
        `<div class="xl-page">${headerFor(i + 1)}${roomPlanHtml({ roomNo: i + 1, totalRooms: seated.length, config: parsed[i], cells })}${SITTING_PLAN_FOOTER_HTML}</div>`,
    );
    openExamLogisticsPrintWindow(pages.join(""), { title: `Sitting Plan ${className}`, orientation: "portrait", extraCss: SITTING_PLAN_CSS });
  }

  if (baseFetch.loading && !baseFetch.data) return <Loader />;
  if (baseFetch.error) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{baseFetch.error}</p>;
  const classes = baseFetch.data?.classes ?? [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Class (Form 2 and Form 4 only)</span>
          <select
            className={inputCls}
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setDraft(null);
              setMetaDraft({});
              setMsg(null);
            }}
          >
            <option value="">Select a class...</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.section ? ` (${c.section})` : ""} — {c.studentCount} students{c.hasPlan ? " ✓ saved" : ""}
              </option>
            ))}
          </select>
        </label>
        {classId && total > 0 && (
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Number of rooms</span>
            <select className={inputCls} value={drafts.length} onChange={(e) => changeRoomCount(Number(e.target.value))}>
              {Array.from({ length: MAX_ROOMS - minRooms(total) + 1 }, (_, i) => minRooms(total) + i)
                .filter((k) => k <= total)
                .map((k) => (
                  <option key={k} value={k}>
                    {k} room{k === 1 ? "" : "s"}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>

      {classes.length === 0 && <EmptyState icon="🪑" title="No Form 2 or Form 4 class found" message="Sitting plans are made for classes named Form 2 and Form 4." />}
      {!classId && classes.length > 0 && <EmptyState icon="🪑" title="Choose a class" message="Select Form 2 or Form 4 to arrange its candidates in exam rooms. A room holds at most 40 students." />}
      {classId && rosterFetch.loading && !roster && <Loader />}
      {classId && rosterFetch.error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{rosterFetch.error}</p>}

      {classId && roster && total === 0 && <EmptyState icon="👥" title="No students in this class" message="Approved students of this class will appear here." />}

      {classId && roster && total > 0 && (
        <>
          {unnumbered > 0 ? (
            <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">
              {unnumbered} of {total} students have no examination number. Open the Examination Numbers tab and generate the numbers first; the seating follows the numbers.
            </p>
          ) : (
            <>
              <p className="text-sm text-slate-600">
                <b className="text-slate-800">{total} students</b> in {className}, seated by examination number. Each column is numbered from its top seat down, and the next column starts again at the top. A room holds at most {MAX_PER_ROOM}. When a room is full, the next students go to the next room.
              </p>
              {notInSaved > 0 && (
                <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                  {notInSaved} student{notInSaved === 1 ? " is" : "s are"} not in the saved plan (added or numbered later). Press Save again to include them.
                </p>
              )}

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-500 sm:col-span-2">
                  Examination title (printed at the top, type it)
                  <input
                    className={`${inputCls} mt-1`}
                    value={examTitle}
                    maxLength={150}
                    placeholder="e.g. FORM TWO MOCK EXAMINATION 2026"
                    onChange={(e) => setMetaDraft({ ...metaDraft, title: e.target.value })}
                  />
                </label>
                <label className="block text-xs font-bold text-slate-500">
                  Examination board (choose or type)
                  <input className={`${inputCls} mt-1`} list="sp-boards" value={board} maxLength={60} placeholder="e.g. NECTA" onChange={(e) => setMetaDraft({ ...metaDraft, board: e.target.value })} />
                  <datalist id="sp-boards">
                    {BOARDS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </label>
                <label className="block text-xs font-bold text-slate-500">
                  Examination name (choose or type)
                  <input className={`${inputCls} mt-1`} list="sp-exam-names" value={examName} maxLength={150} placeholder="e.g. DMES" onChange={(e) => setMetaDraft({ ...metaDraft, examName: e.target.value })} />
                  <datalist id="sp-exam-names">
                    {EXAM_NAMES.map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </datalist>
                </label>
                <label className="block text-xs font-bold text-slate-500">
                  Subject (for the paper you are printing)
                  <select className={`${inputCls} mt-1`} value={subjectId} onChange={(e) => setMetaDraft({ ...metaDraft, subjectId: e.target.value, code: undefined })}>
                    <option value="">Leave blank</option>
                    {subjectList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-500">
                  Code No (fills in from the subject)
                  <input className={`${inputCls} mt-1`} value={code} maxLength={20} onChange={(e) => setMetaDraft({ ...metaDraft, code: e.target.value })} />
                </label>
                <label className="block text-xs font-bold text-slate-500">
                  District
                  <input className={`${inputCls} mt-1`} value={district} maxLength={100} onChange={(e) => setMetaDraft({ ...metaDraft, district: e.target.value })} />
                </label>
                <label className="block text-xs font-bold text-slate-500">
                  Centre No
                  <input className={`${inputCls} mt-1`} value={centreNo} maxLength={30} placeholder="e.g. S6790" onChange={(e) => setMetaDraft({ ...metaDraft, centre: e.target.value })} />
                </label>
              </div>

              <div className="space-y-3">
                {drafts.map((d, i) => {
                  const counts = parsed[i].colCounts;
                  const valid = counts.length > 0 && counts.every(Number.isInteger);
                  return (
                    <div key={i} className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-4">
                      <p className="col-span-2 text-sm font-extrabold text-slate-800 sm:col-span-4">
                        Room {i + 1}
                        {valid && (
                          <span className="ml-2 text-xs font-bold text-slate-500">
                            {roomStudents(parsed[i])} students · {counts.length} columns
                          </span>
                        )}
                      </p>
                      <label className="block text-xs font-bold text-slate-500">
                        Students
                        <input
                          className={`${inputCls} mt-1`}
                          type="number"
                          min={1}
                          max={MAX_PER_ROOM}
                          value={valid ? roomStudents(parsed[i]) : ""}
                          onChange={(e) => changeStudents(i, e.target.value)}
                        />
                      </label>
                      <label className="col-span-2 block text-xs font-bold text-slate-500">
                        Seats in each column (first to last, like 7,8,8,8,9)
                        <input className={`${inputCls} mt-1`} value={d.counts} onChange={(e) => update(i, { counts: e.target.value })} />
                      </label>
                      <label className="block text-xs font-bold text-slate-500">
                        Aisle after every
                        <select className={`${inputCls} mt-1`} value={d.aisle} onChange={(e) => update(i, { aisle: e.target.value })}>
                          <option value="0">No aisle</option>
                          {[1, 2, 3, 4].map((n) => (
                            <option key={n} value={n}>
                              {n} column{n === 1 ? "" : "s"}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="col-span-2 block text-xs font-bold text-slate-500">
                        Door
                        <select className={`${inputCls} mt-1`} value={d.door} onChange={(e) => update(i, { door: e.target.value as DoorPosition })}>
                          {DOOR_POSITIONS.map((p) => (
                            <option key={p} value={p}>
                              {DOOR_LABELS[p]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="col-span-2 block text-xs font-bold text-slate-500">
                        Invigilation table + chair
                        <select className={`${inputCls} mt-1`} value={d.table} onChange={(e) => update(i, { table: e.target.value as TablePosition })}>
                          {TABLE_POSITIONS.map((p) => (
                            <option key={p} value={p}>
                              {TABLE_LABELS[p]}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  );
                })}
                <p className="text-xs font-semibold text-slate-500">
                  Seated in the rooms: {assigned} of {total}
                </p>
              </div>

              {problem && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{problem}</p>}
              {msg && <p className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{msg.text}</p>}

              <div className="flex flex-wrap gap-2">
                <button onClick={save} disabled={!!problem || busy} className={btnPrimary}>
                  💾 {busy ? "Saving..." : "Save sitting plan"}
                </button>
                <button onClick={print} disabled={!seated || !examTitle.trim()} className={btnGhost}>
                  🖨️ Print
                </button>
                {!examTitle.trim() && <span className="self-center text-xs text-amber-700">Type the examination title to print.</span>}
                {saved && !draft && <span className="self-center text-xs text-slate-500">Showing the saved plan.</span>}
              </div>

              {seated && (
                <div className="space-y-6">
                  <style>{SITTING_PLAN_CSS}</style>
                  {seated.map((cells, i) => (
                    <div
                      key={i}
                      className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-4"
                      dangerouslySetInnerHTML={{
                        __html: (examTitle.trim() ? headerFor(i + 1) : "") + roomPlanHtml({ roomNo: i + 1, totalRooms: seated.length, config: parsed[i], cells }),
                      }}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
