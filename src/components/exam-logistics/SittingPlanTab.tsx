"use client";

import { useMemo, useState } from "react";
import { EmptyState, Loader, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { openExamLogisticsPrintWindow, examDocHeaderHtml } from "@/lib/examLogisticsPrint";
import type { ReportCardIdentity } from "@/lib/reportCardTemplate";
import {
  DEFAULT_COLS,
  DOOR_LABELS,
  DOOR_POSITIONS,
  MAX_PER_ROOM,
  MAX_ROOMS,
  TABLE_LABELS,
  TABLE_POSITIONS,
  assignSeats,
  defaultRows,
  minRooms,
  sortByExamNumber,
  splitEvenly,
  validateRooms,
  type DoorPosition,
  type RoomConfig,
  type TablePosition,
} from "@/lib/sittingPlan";
import { SITTING_PLAN_CSS, roomPlanHtml, type SeatCell } from "@/lib/sittingPlanTemplate";
import { putJSON, useFetch } from "@/lib/utils";

type ClassRow = { id: number; name: string; section: string; studentCount: number; numberedCount: number; hasPlan: boolean };
type Student = { id: number; name: string; gender: "male" | "female"; examNumber: string | null };
type SavedRoom = { roomNo: number; studentCount: number; rows: number; cols: number; door: string; table: string; seats: { row: number; col: number; studentId: number }[] };
type Base = { maxPerRoom: number; classes: ClassRow[] };
type Roster = Base & { students: Student[]; saved: { updatedAt: string; rooms: SavedRoom[] } | null };
type Draft = { count: string; rows: string; cols: string; door: DoorPosition; table: TablePosition };
type Msg = { text: string; ok: boolean } | null;

const API = "/api/exam-logistics/sitting-plan";

function defaultDrafts(total: number, rooms: number): Draft[] {
  return splitEvenly(total, rooms).map((count) => ({
    count: String(count),
    rows: String(defaultRows(count, DEFAULT_COLS)),
    cols: String(DEFAULT_COLS),
    door: "back-right",
    table: "front-center",
  }));
}

function savedToDrafts(saved: SavedRoom[]): Draft[] {
  return saved.map((r) => ({
    count: String(r.studentCount),
    rows: String(r.rows),
    cols: String(r.cols),
    door: (DOOR_POSITIONS as readonly string[]).includes(r.door) ? (r.door as DoorPosition) : "back-right",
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
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const roster = rosterFetch.data ?? null;
  const students = useMemo(() => roster?.students ?? [], [roster]);
  const total = students.length;
  const unnumbered = students.filter((s) => !s.examNumber).length;
  const cls = baseFetch.data?.classes.find((c) => String(c.id) === classId) ?? null;
  const className = cls ? (cls.section ? `${cls.name} (${cls.section})` : cls.name) : "";

  const drafts: Draft[] = draft ?? (roster?.saved ? savedToDrafts(roster.saved.rooms) : defaultDrafts(total, minRooms(total)));
  const parsed: RoomConfig[] = drafts.map((d) => ({ studentCount: Number(d.count), rows: Number(d.rows), cols: Number(d.cols), door: d.door, table: d.table }));
  const problem = total === 0 ? null : validateRooms(parsed, total);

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
    // parsed is rebuilt each render; JSON key keeps the memo stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem, unnumbered, total, students, JSON.stringify(parsed)]);

  const notInSaved = roster?.saved && !draft
    ? students.filter((s) => !roster.saved?.rooms.some((r) => r.seats.some((x) => x.studentId === s.id))).length
    : 0;

  function update(i: number, patch: Partial<Draft>) {
    setMsg(null);
    setDraft(drafts.map((d, idx) => (idx === i ? { ...d, ...patch } : d)));
  }

  function changeCount(i: number, value: string) {
    const n = Number(value);
    const cols = Number(drafts[i].cols) || DEFAULT_COLS;
    const rows = Number(drafts[i].rows) || 1;
    // keep the room big enough for its students
    const needRows = Number.isInteger(n) && n > 0 ? defaultRows(n, cols) : rows;
    update(i, { count: value, rows: String(Math.max(rows, needRows)) });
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
      await putJSON(API, { classId: Number(classId), rooms: parsed });
      setDraft(null);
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
    if (!seated) return;
    const header = examDocHeaderHtml(identityFetch.data ?? null, `Sitting Plan: ${className}`);
    const pages = seated.map(
      (cells, i) =>
        `<div class="xl-page">${header}${roomPlanHtml({ className, roomNo: i + 1, totalRooms: seated.length, config: parsed[i], cells })}` +
        `<div class="sp-sign"><span>Invigilator: ______________________________</span><span>Signature: ______________</span></div></div>`,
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
                <b className="text-slate-800">{total} students</b> in {className}, seated by examination number, row by row (front row first, left to right). A room holds at most {MAX_PER_ROOM}.
              </p>
              {notInSaved > 0 && (
                <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                  {notInSaved} student{notInSaved === 1 ? " is" : "s are"} not in the saved plan (added or numbered later). Press Save again to include them.
                </p>
              )}

              <div className="space-y-3">
                {drafts.map((d, i) => (
                  <div key={i} className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-6">
                    <p className="col-span-2 text-sm font-extrabold text-slate-800 sm:col-span-6">Room {i + 1}</p>
                    <label className="block text-xs font-bold text-slate-500">
                      Students
                      <input className={`${inputCls} mt-1`} type="number" min={1} max={MAX_PER_ROOM} value={d.count} onChange={(e) => changeCount(i, e.target.value)} />
                    </label>
                    <label className="block text-xs font-bold text-slate-500">
                      Rows
                      <input className={`${inputCls} mt-1`} type="number" min={1} max={20} value={d.rows} onChange={(e) => update(i, { rows: e.target.value })} />
                    </label>
                    <label className="block text-xs font-bold text-slate-500">
                      Columns
                      <input className={`${inputCls} mt-1`} type="number" min={1} max={20} value={d.cols} onChange={(e) => update(i, { cols: e.target.value })} />
                    </label>
                    <label className="block text-xs font-bold text-slate-500">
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
                ))}
              </div>

              {problem && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{problem}</p>}
              {msg && <p className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{msg.text}</p>}

              <div className="flex flex-wrap gap-2">
                <button onClick={save} disabled={!!problem || busy} className={btnPrimary}>
                  💾 {busy ? "Saving..." : "Save sitting plan"}
                </button>
                <button onClick={print} disabled={!seated} className={btnGhost}>
                  🖨️ Print
                </button>
                {roster.saved && !draft && <span className="self-center text-xs text-slate-500">Showing the saved plan.</span>}
              </div>

              {seated && (
                <div className="space-y-6">
                  <style>{SITTING_PLAN_CSS}</style>
                  {seated.map((cells, i) => (
                    <div
                      key={i}
                      className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-4"
                      dangerouslySetInnerHTML={{ __html: roomPlanHtml({ className, roomNo: i + 1, totalRooms: seated.length, config: parsed[i], cells }) }}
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
