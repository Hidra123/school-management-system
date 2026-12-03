"use client";

import { useEffect, useMemo, useState } from "react";
import { EmptyState, Field, Loader, btnDanger, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { openExamLogisticsPrintWindow } from "@/lib/examLogisticsPrint";
import { escapeHtml } from "@/lib/reportCardTemplate";
import { cls, postJSON, putJSON, useFetch } from "@/lib/utils";

type Format = { prefix: string; separator: string; digits: number; start: number };
type ClassRow = { id: number; name: string; section: string; studentCount: number; numberedCount: number };
type Base = { format: Format; examples: string[]; classes: ClassRow[] };
type Row = { id: number; name: string; gender: "male" | "female"; admissionNo: string; examNumber: string; className: string };
type Roster = Base & { students: Row[] };

/** Desk label: rounded frame with a big number (10 labels per A4 page, 94mm x 52mm each). */
const LABEL_CSS = `
.xl-no-sheet{display:grid;grid-template-columns:94mm 94mm;grid-auto-rows:53mm;gap:4mm 4mm;justify-content:center;}
.xl-no{width:94mm;height:53mm;display:flex;align-items:center;justify-content:center;font-family:Arial,Helvetica,sans-serif;color:#111;}
.xl-no-frame{width:90mm;height:49mm;border:1.2mm solid #111;border-radius:6mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2mm;padding:0 3mm;text-align:center;}
.xl-no-num{font-weight:800;letter-spacing:.8mm;line-height:1;white-space:nowrap;}
.xl-no-name{font-size:11pt;font-weight:600;text-transform:uppercase;color:#333;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
`;

function labelHtml(r: Row, showName: boolean): string {
  const e = escapeHtml;
  // Longer numbers get a slightly smaller font so they always fit inside the frame.
  const pt = Math.max(16, Math.min(36, Math.floor(340 / Math.max(1, r.examNumber.length))));
  return (
    `<div class="xl-no"><div class="xl-no-frame">` +
    `<div class="xl-no-num" style="font-size:${pt}pt">${e(r.examNumber)}</div>` +
    (showName ? `<div class="xl-no-name">${e(r.name)}</div>` : "") +
    `</div></div>`
  );
}

/** Exam Logistics → Examination Numbers: one number per student, printed as desk labels. */
export default function ExamNumbersTab() {
  const baseFetch = useFetch<Base>("/api/exam-logistics/exam-numbers");
  const [classId, setClassId] = useState("");
  const rosterFetch = useFetch<Roster>(classId ? `/api/exam-logistics/exam-numbers?classId=${classId}` : null);

  const [prefix, setPrefix] = useState("");
  const [separator, setSeparator] = useState("-");
  const [digits, setDigits] = useState("4");
  const [start, setStart] = useState("1");
  const [showName, setShowName] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    const f = baseFetch.data?.format;
    if (!f) return;
    setPrefix(f.prefix);
    setSeparator(f.separator);
    setDigits(String(f.digits));
    setStart(String(f.start));
  }, [baseFetch.data?.format]);

  const students = rosterFetch.data?.students ?? [];
  const numbered = useMemo(
    () => students.filter((s) => s.examNumber).sort((a, b) => a.examNumber.localeCompare(b.examNumber, "en", { numeric: true })),
    [students],
  );
  const missing = students.length - numbered.length;

  const cleanPrefix = prefix.replace(/[^A-Za-z0-9]/g, "");
  const d = Math.min(8, Math.max(1, Number(digits) || 4));
  const s0 = Math.max(1, Math.floor(Number(start)) || 1);
  const sample = (n: number) => {
    const num = String(n).padStart(d, "0");
    return cleanPrefix ? `${cleanPrefix}${separator}${num}` : num;
  };

  function reload() {
    baseFetch.refresh();
    rosterFetch.refresh();
  }

  async function saveFormat() {
    setBusy(true);
    setMsg(null);
    try {
      await putJSON("/api/exam-logistics/exam-numbers", { prefix: cleanPrefix, separator, digits: d, start: s0 });
      setMsg({ text: "✅ Number format saved. It is used for new numbers; numbers already given do not change.", ok: true });
      baseFetch.refresh();
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Could not save.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function generate(regenerate: boolean) {
    if (!classId) return;
    if (regenerate && !window.confirm("This removes the current numbers of this class and gives everyone a new number. Numbers already printed will be wrong. Continue?")) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await postJSON<{ created: number }>("/api/exam-logistics/exam-numbers", { classId: Number(classId), regenerate });
      setMsg({ text: `✅ ${res.created} number${res.created === 1 ? "" : "s"} created.`, ok: true });
      reload();
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Could not create numbers.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  function printLabels() {
    if (numbered.length === 0) return;
    const sheets: string[] = [];
    for (let i = 0; i < numbered.length; i += 10) {
      const cells = numbered.slice(i, i + 10).map((r) => labelHtml(r, showName)).join("");
      sheets.push(`<div class="xl-page"><div class="xl-no-sheet">${cells}</div></div>`);
    }
    openExamLogisticsPrintWindow(sheets.join(""), { title: "Examination Number Labels", orientation: "portrait", margin: "8mm", extraCss: LABEL_CSS });
  }

  if (baseFetch.loading && !baseFetch.data) return <Loader />;
  if (baseFetch.error) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{baseFetch.error}</p>;

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        <p className="text-sm font-bold text-slate-700">⚙️ Number format</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Prefix">
            <input className={inputCls} value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="e.g. S6790" maxLength={20} />
          </Field>
          <Field label="Separator">
            <select className={inputCls} value={separator} onChange={(e) => setSeparator(e.target.value)}>
              <option value="-">Dash ( - )</option>
              <option value="/">Slash ( / )</option>
              <option value="_">Underscore ( _ )</option>
              <option value="">None</option>
            </select>
          </Field>
          <Field label="Digits">
            <select className={inputCls} value={digits} onChange={(e) => setDigits(e.target.value)}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </Field>
          <Field label="Start from">
            <input className={inputCls} type="number" min={1} value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-slate-700">
            Example: <b>{sample(s0)}, {sample(s0 + 1)}, {sample(s0 + 2)} ...</b>
          </p>
          <button onClick={saveFormat} disabled={busy} className={btnGhost}>💾 Save format</button>
        </div>
        <p className="text-xs text-slate-500">
          One number per student, the same for every examination. Girls are numbered first (A to Z), then boys (A to Z). Numbers continue across classes.
        </p>
      </div>

      <label className="block sm:max-w-md">
        <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Class</span>
        <select className={inputCls} value={classId} onChange={(e) => { setClassId(e.target.value); setMsg(null); }}>
          <option value="">Select a class...</option>
          {(baseFetch.data?.classes ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}{c.section ? ` (${c.section})` : ""} — {c.numberedCount}/{c.studentCount} numbered
            </option>
          ))}
        </select>
      </label>

      {msg && <p className={`text-sm font-semibold ${msg.ok ? "text-emerald-700" : "text-rose-700"}`}>{msg.text}</p>}

      {!classId && <EmptyState icon="🔢" title="Choose a class" message="Select a class to give its students examination numbers and print desk labels." />}
      {classId && rosterFetch.loading && <Loader />}
      {classId && rosterFetch.error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{rosterFetch.error}</p>}

      {classId && !rosterFetch.loading && rosterFetch.data && (
        students.length === 0 ? (
          <EmptyState icon="👥" title="No students in this class" message="Approved students of this class will appear here." />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={() => generate(false)} disabled={busy || missing === 0} className={btnPrimary}>
                🔢 Generate numbers{missing > 0 ? ` (${missing})` : ""}
              </button>
              <button onClick={printLabels} disabled={numbered.length === 0} className={btnGhost}>
                🖨️ Print desk labels ({numbered.length})
              </button>
              <button onClick={() => generate(true)} disabled={busy || numbered.length === 0} className={btnDanger}>
                ♻️ Regenerate all
              </button>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} className="h-4 w-4" />
                Show name on label
              </label>
            </div>

            {numbered.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Label preview</p>
                <div className="overflow-x-auto pb-1">
                  <style>{LABEL_CSS}</style>
                  <div dangerouslySetInnerHTML={{ __html: labelHtml(numbered[0], showName) }} />
                </div>
              </div>
            )}

            <div className="max-h-96 overflow-y-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Exam No.</th>
                    <th className="px-4 py-2.5">Student</th>
                    <th className="px-4 py-2.5">Sex</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((s) => (
                    <tr key={s.id}>
                      <td className={cls("px-4 py-2 font-bold", s.examNumber ? "text-slate-900" : "text-slate-300")}>{s.examNumber || "—"}</td>
                      <td className="px-4 py-2 text-slate-800">{s.name}</td>
                      <td className="px-4 py-2 text-slate-600">{s.gender === "female" ? "F" : "M"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      )}
    </div>
  );
}
