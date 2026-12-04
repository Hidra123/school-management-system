"use client";

import { useEffect, useMemo, useState } from "react";
import IdCardSettingsPanel from "@/components/exam-logistics/IdCardSettingsPanel";
import StudentPhotoModal from "@/components/StudentPhotoModal";
import { EmptyState, Loader, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { openExamLogisticsPrintWindow } from "@/lib/examLogisticsPrint";
import { computeExpiry, fmtDmy, type ExpiryConfig } from "@/lib/idCardRules";
import { ID_CARD_CSS, buildCardCodes, idCardHtml, type IdCardData } from "@/lib/idCardTemplate";
import type { ReportCardIdentity } from "@/lib/reportCardTemplate";
import { cls, useFetch } from "@/lib/utils";

type ClassRow = { id: number; name: string; section: string; studentCount: number };
type CardStudent = {
  id: number;
  name: string;
  gender: "male" | "female";
  admissionNo: string;
  registrationNo: string;
  dateOfBirth: string | null;
  enrollmentDate: string | null;
  className: string;
  photoData: string;
};
type Base = { academicYear: string; classes: ClassRow[] };
type Roster = Base & { footerText: string; expiry: ExpiryConfig | null; students: CardStudent[] };
type Codes = { qrSvg: string; barcodeSvg: string };

function toCardData(s: CardStudent, roster: Roster, identity: ReportCardIdentity | null, codes: Codes): IdCardData {
  const ex = computeExpiry(roster.expiry, s.enrollmentDate, new Date());
  return {
    schoolName: identity?.schoolName ?? "",
    logo: identity?.logoLeftData || identity?.logoRightData || "",
    signature: identity?.headSignatureData ?? "",
    footerText: roster.footerText,
    name: s.name,
    registrationNo: s.registrationNo,
    dob: fmtDmy(s.dateOfBirth),
    gender: s.gender,
    admissionNo: s.admissionNo,
    photo: s.photoData,
    validYears: ex.years,
    validUntil: fmtDmy(ex.until),
    qrSvg: codes.qrSvg,
    barcodeSvg: codes.barcodeSvg,
  };
}

/** Exam Logistics → Student ID Cards: 8 cards per A4 page, by class or selected students. */
export default function StudentIdCardsTab() {
  const baseFetch = useFetch<Base>("/api/exam-logistics/id-cards");
  const identityFetch = useFetch<ReportCardIdentity>("/api/school-settings");
  const [classId, setClassId] = useState("");
  const rosterFetch = useFetch<Roster>(classId ? `/api/exam-logistics/id-cards?classId=${classId}` : null);
  const [excluded, setExcluded] = useState<number[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [photoFor, setPhotoFor] = useState<CardStudent | null>(null);
  const [printing, setPrinting] = useState(false);
  const [printErr, setPrintErr] = useState("");
  const [pv, setPv] = useState<({ key: string } & Codes) | null>(null);

  const identity = identityFetch.data ?? null;
  const roster = rosterFetch.data ?? null;
  const students = roster?.students ?? [];
  const selected = useMemo(() => students.filter((s) => !excluded.includes(s.id)), [students, excluded]);
  const withPhoto = students.filter((s) => s.photoData).length;
  const noDob = students.filter((s) => !s.dateOfBirth).length;

  // The preview card (first selected student) needs its QR code and barcode.
  const first = selected[0];
  const pName = first?.name ?? "";
  const pAdm = first?.admissionNo ?? "";
  const school = identity?.schoolName ?? "";
  const codeKey = `${pName}|${pAdm}|${school}`;
  useEffect(() => {
    if (!pName) return;
    let off = false;
    buildCardCodes(school, pName, pAdm)
      .then((c) => {
        if (!off) setPv({ key: `${pName}|${pAdm}|${school}`, ...c });
      })
      .catch(() => {
        if (!off) setPv(null);
      });
    return () => {
      off = true;
    };
  }, [pName, pAdm, school]);
  const pvCodes: Codes = pv && pv.key === codeKey ? pv : { qrSvg: "", barcodeSvg: "" };

  function toggle(id: number) {
    setExcluded((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function print() {
    if (!roster || selected.length === 0) return;
    setPrinting(true);
    setPrintErr("");
    try {
      const cards = await Promise.all(
        selected.map(async (s) => idCardHtml(toCardData(s, roster, identity, await buildCardCodes(school, s.name, s.admissionNo)))),
      );
      const sheets: string[] = [];
      for (let i = 0; i < cards.length; i += 8) {
        sheets.push(`<div class="xl-page"><div class="xl-id-sheet">${cards.slice(i, i + 8).join("")}</div></div>`);
      }
      openExamLogisticsPrintWindow(sheets.join(""), {
        title: "Student ID Cards",
        orientation: "portrait",
        margin: "8mm",
        extraCss: ID_CARD_CSS,
      });
    } catch (e) {
      setPrintErr(e instanceof Error ? e.message : "Could not prepare the cards.");
    } finally {
      setPrinting(false);
    }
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
        <div className="flex flex-wrap items-end gap-2">
          <button onClick={() => setShowSettings((v) => !v)} className={btnGhost}>
            ⚙️ ID Card Settings
          </button>
          <button onClick={print} disabled={selected.length === 0 || printing} className={btnPrimary}>
            🖨️ {printing ? "Preparing..." : `Print ${selected.length > 0 ? `${selected.length} card${selected.length === 1 ? "" : "s"}` : "cards"}`}
          </button>
        </div>
      </div>

      {printErr && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{printErr}</p>}
      {!classId && <EmptyState icon="🪪" title="Choose a class" message="Select a class to see its students and print their ID cards (8 per A4 page)." />}
      {classId && rosterFetch.loading && !roster && <Loader />}
      {classId && rosterFetch.error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{rosterFetch.error}</p>}

      {classId && roster && (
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

              {!roster.expiry && (
                <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                  Card validity is not set for this class. Open ⚙️ ID Card Settings and set the years or the expiry date.
                </p>
              )}
              {noDob > 0 && (
                <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                  {noDob} student{noDob === 1 ? " has" : "s have"} no date of birth (shown as a dash on the card).
                </p>
              )}
              {withPhoto < students.length && (
                <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                  Students without a photo get a blue silhouette. Use the 📷 button next to a student below to add a photo.
                </p>
              )}

              {first && (
                <div>
                  <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Preview (first selected student)</p>
                  <style>{ID_CARD_CSS}</style>
                  <div dangerouslySetInnerHTML={{ __html: idCardHtml(toCardData(first, roster, identity, pvCodes), true) }} />
                </div>
              )}

              <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                {students.map((s) => {
                  const on = !excluded.includes(s.id);
                  return (
                    <label key={s.id} className={cls("flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm hover:bg-slate-50", !on && "opacity-50")}>
                      <input type="checkbox" checked={on} onChange={() => toggle(s.id)} className="h-4 w-4" />
                      <span className="flex-1 font-semibold text-slate-800">{s.name}</span>
                      <span className="hidden text-xs text-slate-500 sm:inline">{s.registrationNo}</span>
                      <span className="text-xs text-slate-500">{s.admissionNo}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setPhotoFor(s);
                        }}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
                      >
                        📷 {s.photoData ? "Change" : "Add photo"}
                      </button>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      <StudentPhotoModal
        student={photoFor ? { id: photoFor.id, name: photoFor.name, hasPhoto: !!photoFor.photoData } : null}
        onClose={() => setPhotoFor(null)}
        onSaved={() => rosterFetch.refresh()}
      />
    </div>
  );
}
