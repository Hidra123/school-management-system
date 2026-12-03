"use client";

import { useMemo, useState } from "react";
import IdCardSettingsPanel from "@/components/exam-logistics/IdCardSettingsPanel";
import { EmptyState, Loader, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { openExamLogisticsPrintWindow } from "@/lib/examLogisticsPrint";
import { escapeHtml, type ReportCardIdentity } from "@/lib/reportCardTemplate";
import { cls, useFetch } from "@/lib/utils";

type ClassRow = { id: number; name: string; section: string; studentCount: number };
type CardStudent = {
  id: number;
  name: string;
  gender: "male" | "female";
  admissionNo: string;
  className: string;
  photoData: string;
};
type Base = { academicYear: string; classes: ClassRow[] };
type Roster = Base & { students: CardStudent[] };

/** CSS for one ID card (94mm x 66mm, 8 per A4 page). Used by the preview and the print window. */
const ID_CARD_CSS = `
.xl-id-sheet{display:grid;grid-template-columns:94mm 94mm;grid-auto-rows:66mm;gap:4mm 4mm;justify-content:center;}
.xl-id{width:94mm;height:66mm;border:0.4mm solid #061943;border-radius:3mm;overflow:hidden;display:flex;flex-direction:column;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#111;}
.xl-id-top{background:#061943;color:#fff;display:flex;align-items:center;gap:2mm;padding:1.6mm 2.5mm;border-bottom:0.8mm solid #f5df16;}
.xl-id-logo{width:10mm;height:10mm;object-fit:contain;flex-shrink:0;}
.xl-id-logo-empty{width:10mm;height:10mm;flex-shrink:0;}
.xl-id-mid{flex:1;text-align:center;line-height:1.2;}
.xl-id-school{font-size:8.5pt;font-weight:800;text-transform:uppercase;}
.xl-id-kind{font-size:6.5pt;font-weight:700;letter-spacing:.4mm;color:#f5df16;margin-top:0.6mm;}
.xl-id-body{flex:1;display:flex;align-items:center;gap:3.5mm;padding:2mm 3.5mm;}
.xl-id-photo{width:24mm;height:30mm;object-fit:cover;border:0.3mm solid #061943;border-radius:1.5mm;flex-shrink:0;}
.xl-id-initial{width:24mm;height:30mm;border:0.3mm solid #061943;border-radius:1.5mm;flex-shrink:0;display:flex;align-items:center;justify-content:center;}
.xl-id-initial span{width:17mm;height:17mm;border-radius:50%;background:#dbe7fb;color:#061943;font-size:17pt;font-weight:800;display:flex;align-items:center;justify-content:center;}
.xl-id-info{flex:1;min-width:0;}
.xl-id-name{font-size:10.5pt;font-weight:800;text-transform:uppercase;line-height:1.15;margin-bottom:1.8mm;word-break:break-word;}
.xl-id-row{font-size:8pt;line-height:1.5;}
.xl-id-row b{display:inline-block;width:15mm;color:#555;font-weight:700;}
.xl-id-foot{background:#061943;color:#fff;text-align:center;font-size:7pt;font-weight:700;letter-spacing:.3mm;padding:1.2mm 0;}
`;

function logoHtml(data: string | undefined): string {
  return data ? `<img class="xl-id-logo" src="${escapeHtml(data)}" alt="" />` : `<div class="xl-id-logo-empty"></div>`;
}

function cardHtml(s: CardStudent, identity: ReportCardIdentity | null, year: string): string {
  const e = escapeHtml;
  const initial = (s.name.trim()[0] ?? "?").toUpperCase();
  const photo = s.photoData
    ? `<img class="xl-id-photo" src="${e(s.photoData)}" alt="" />`
    : `<div class="xl-id-initial"><span>${e(initial)}</span></div>`;
  return (
    `<div class="xl-id">` +
    `<div class="xl-id-top">${logoHtml(identity?.logoLeftData)}` +
    `<div class="xl-id-mid"><div class="xl-id-school">${e(identity?.schoolName || "School")}</div>` +
    `<div class="xl-id-kind">STUDENT IDENTITY CARD</div></div>${logoHtml(identity?.logoRightData)}</div>` +
    `<div class="xl-id-body">${photo}<div class="xl-id-info">` +
    `<div class="xl-id-name">${e(s.name)}</div>` +
    `<div class="xl-id-row"><b>Class</b>${e(s.className)}</div>` +
    `<div class="xl-id-row"><b>Adm No.</b>${e(s.admissionNo)}</div>` +
    `<div class="xl-id-row"><b>Gender</b>${s.gender === "female" ? "Female" : "Male"}</div>` +
    `</div></div>` +
    `<div class="xl-id-foot">ACADEMIC YEAR ${e(year)}</div>` +
    `</div>`
  );
}

/** Exam Logistics → Student ID Cards: 8 cards per A4 page, by class or selected students. */
export default function StudentIdCardsTab() {
  const baseFetch = useFetch<Base>("/api/exam-logistics/id-cards");
  const identityFetch = useFetch<ReportCardIdentity>("/api/school-settings");
  const [classId, setClassId] = useState("");
  const rosterFetch = useFetch<Roster>(classId ? `/api/exam-logistics/id-cards?classId=${classId}` : null);
  const [excluded, setExcluded] = useState<number[]>([]);
  const [showSettings, setShowSettings] = useState(false);

  const identity = identityFetch.data ?? null;
  const year = baseFetch.data?.academicYear ?? String(new Date().getFullYear());
  const students = rosterFetch.data?.students ?? [];
  const selected = useMemo(() => students.filter((s) => !excluded.includes(s.id)), [students, excluded]);
  const withPhoto = students.filter((s) => s.photoData).length;

  function toggle(id: number) {
    setExcluded((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function print() {
    if (selected.length === 0) return;
    const sheets: string[] = [];
    for (let i = 0; i < selected.length; i += 8) {
      const cards = selected.slice(i, i + 8).map((s) => cardHtml(s, identity, year)).join("");
      sheets.push(`<div class="xl-page"><div class="xl-id-sheet">${cards}</div></div>`);
    }
    openExamLogisticsPrintWindow(sheets.join(""), {
      title: "Student ID Cards",
      orientation: "portrait",
      margin: "8mm",
      extraCss: ID_CARD_CSS,
    });
  }

  if (baseFetch.loading && !baseFetch.data) return <Loader />;
  if (baseFetch.error) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{baseFetch.error}</p>;

  return (
    <div className="space-y-4">
      {showSettings && <IdCardSettingsPanel />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Class</span>
          <select
            className={inputCls}
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setExcluded([]);
            }}
          >
            <option value="">Select a class...</option>
            {(baseFetch.data?.classes ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.section ? ` (${c.section})` : ""} — {c.studentCount} students
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button onClick={() => setShowSettings((v) => !v)} className={btnGhost}>
            ⚙️ ID Card Settings
          </button>
          <button onClick={print} disabled={selected.length === 0} className={btnPrimary}>
            🖨️ Print {selected.length > 0 ? `${selected.length} card${selected.length === 1 ? "" : "s"}` : "cards"}
          </button>
        </div>
      </div>

      {!classId && <EmptyState icon="🪪" title="Choose a class" message="Select a class to see its students and print their ID cards (8 per A4 page)." />}
      {classId && rosterFetch.loading && <Loader />}
      {classId && rosterFetch.error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{rosterFetch.error}</p>}

      {classId && !rosterFetch.loading && rosterFetch.data && (
        <>
          {students.length === 0 ? (
            <EmptyState icon="👥" title="No students in this class" message="Approved students of this class will appear here." />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-semibold text-slate-700">
                  {selected.length} of {students.length} selected
                </span>
                <span className="text-slate-500">· {withPhoto} with photo</span>
                <button onClick={() => setExcluded([])} className="font-bold text-indigo-600 hover:underline">
                  Select all
                </button>
                <button onClick={() => setExcluded(students.map((s) => s.id))} className="font-bold text-indigo-600 hover:underline">
                  Select none
                </button>
              </div>
              {withPhoto < students.length && (
                <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                  Students without a photo get a circle with their first letter. Add photos from the 📷 button on the Students page.
                </p>
              )}

              {selected.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Preview (first selected student)</p>
                  <div className="overflow-x-auto pb-1">
                    <style>{ID_CARD_CSS}</style>
                    <div dangerouslySetInnerHTML={{ __html: cardHtml(selected[0], identity, year) }} />
                  </div>
                </div>
              )}

              <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                {students.map((s) => {
                  const on = !excluded.includes(s.id);
                  return (
                    <label key={s.id} className={cls("flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm hover:bg-slate-50", !on && "opacity-50")}>
                      <input type="checkbox" checked={on} onChange={() => toggle(s.id)} className="h-4 w-4" />
                      <span className="flex-1 font-semibold text-slate-800">{s.name}</span>
                      <span className="text-xs text-slate-500">{s.admissionNo}</span>
                      <span className="text-xs">{s.photoData ? "📷" : "—"}</span>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
