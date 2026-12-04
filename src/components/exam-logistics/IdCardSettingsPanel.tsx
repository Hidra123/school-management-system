"use client";

import { useState } from "react";
import { Field, Loader, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { exampleRegNos, sanitizeRegFormat, type RegFormat } from "@/lib/idCardRules";
import { putJSON, useFetch } from "@/lib/utils";

type ClassExpiry = { id: number; name: string; section: string; validityYears: number | null; expiryDate: string | null };
type Payload = { format: RegFormat; footerText: string; classes: ClassExpiry[] };
type Msg = { text: string; ok: boolean } | null;
type FormatEdit = { prefix?: string; separator?: string; includeYear?: boolean; digits?: string; start?: string };
type RowEdit = { years?: string; date?: string };

const API = "/api/exam-logistics/id-card-settings";

function MessageLine({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
      {msg.text}
    </p>
  );
}

/** Student ID Card settings: Registration Number format and card validity per class. */
export default function IdCardSettingsPanel() {
  const { data, loading, error, refresh } = useFetch<Payload>(API);
  const [edit, setEdit] = useState<FormatEdit>({});
  const [footerEdit, setFooterEdit] = useState<string | null>(null);
  const [rowEdits, setRowEdits] = useState<Record<number, RowEdit>>({});
  const [busy, setBusy] = useState(false);
  const [fmtMsg, setFmtMsg] = useState<Msg>(null);
  const [expMsg, setExpMsg] = useState<Msg>(null);

  if (loading && !data) return <Loader />;
  if (error) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{error}</p>;
  if (!data) return null;

  const base = data.format;
  const form = {
    prefix: edit.prefix ?? base.prefix,
    separator: edit.separator ?? base.separator,
    includeYear: edit.includeYear ?? base.includeYear,
    digits: edit.digits ?? String(base.digits),
    start: edit.start ?? String(base.start),
  };
  const footerText = footerEdit ?? data.footerText;
  const clean = sanitizeRegFormat(form);
  const examples = exampleRegNos(clean, new Date().getFullYear());

  async function saveFormat() {
    setBusy(true);
    setFmtMsg(null);
    try {
      await putJSON(API, { format: clean, footerText });
      setEdit({});
      setFooterEdit(null);
      setFmtMsg({ text: "✅ Saved. Registration Numbers already given do not change.", ok: true });
      refresh();
    } catch (e) {
      setFmtMsg({ text: e instanceof Error ? e.message : "Could not save.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function saveRow(c: ClassExpiry) {
    const r = rowEdits[c.id] ?? {};
    const years = (r.years ?? (c.validityYears === null ? "" : String(c.validityYears))).trim();
    const date = r.date ?? c.expiryDate ?? "";
    setBusy(true);
    setExpMsg(null);
    try {
      await putJSON(API, {
        expiry: { classId: c.id, validityYears: years === "" ? null : Number(years), expiryDate: date === "" ? null : date },
      });
      setRowEdits((prev) => {
        const next = { ...prev };
        delete next[c.id];
        return next;
      });
      setExpMsg({ text: `✅ Saved for ${c.name}${c.section ? ` (${c.section})` : ""}.`, ok: true });
      refresh();
    } catch (e) {
      setExpMsg({ text: e instanceof Error ? e.message : "Could not save.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="space-y-3">
        <p className="text-sm font-bold text-slate-700">🔢 Registration Number</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Field label="Prefix">
            <input className={inputCls} value={form.prefix} maxLength={20} placeholder="e.g. MWSSS" onChange={(e) => setEdit({ ...edit, prefix: e.target.value })} />
          </Field>
          <Field label="Separator">
            <select className={inputCls} value={form.separator} onChange={(e) => setEdit({ ...edit, separator: e.target.value })}>
              <option value="-">Dash ( - )</option>
              <option value="/">Slash ( / )</option>
              <option value="_">Underscore ( _ )</option>
              <option value="">None</option>
            </select>
          </Field>
          <Field label="Year in number">
            <select className={inputCls} value={form.includeYear ? "yes" : "no"} onChange={(e) => setEdit({ ...edit, includeYear: e.target.value === "yes" })}>
              <option value="yes">Yes (e.g. 2026)</option>
              <option value="no">No</option>
            </select>
          </Field>
          <Field label="Digits">
            <select className={inputCls} value={form.digits} onChange={(e) => setEdit({ ...edit, digits: e.target.value })}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Start from number">
            <input className={inputCls} type="number" min={1} value={form.start} onChange={(e) => setEdit({ ...edit, start: e.target.value })} />
          </Field>
        </div>
        <p className="text-xs text-slate-500">
          Looks like: <b className="text-slate-700">{examples.join(", ")}</b>. When the year is included, numbering starts again each year. Every number is unique.
        </p>
        <Field label="Card footer slogan (bottom of the card)">
          <input className={inputCls} value={footerText} maxLength={80} onChange={(e) => setFooterEdit(e.target.value)} />
        </Field>
        <button onClick={saveFormat} disabled={busy} className={btnPrimary}>
          Save format and slogan
        </button>
        <MessageLine msg={fmtMsg} />
      </div>

      <div className="space-y-3 border-t border-slate-200 pt-4">
        <p className="text-sm font-bold text-slate-700">📅 Card validity (expiry) per class</p>
        <p className="text-xs text-slate-500">
          The card shows &quot;VALID FOR n YEARS, Until date&quot;. An exact date wins. If you enter only the years, the card expires that many years after the student&apos;s enrollment date. Leave both empty to remove.
        </p>
        <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
          {data.classes.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">No classes yet.</p>}
          {data.classes.map((c) => {
            const r = rowEdits[c.id] ?? {};
            const years = r.years ?? (c.validityYears === null ? "" : String(c.validityYears));
            const date = r.date ?? c.expiryDate ?? "";
            const changed = r.years !== undefined || r.date !== undefined;
            return (
              <div key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-28 flex-1 font-semibold text-slate-800">
                  {c.name}
                  {c.section ? ` (${c.section})` : ""}
                </span>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-500">
                  Years
                  <input
                    className={`${inputCls} w-20`}
                    type="number"
                    min={1}
                    max={10}
                    value={years}
                    onChange={(e) => setRowEdits({ ...rowEdits, [c.id]: { ...r, years: e.target.value } })}
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-500">
                  Until
                  <input
                    className={`${inputCls} w-40`}
                    type="date"
                    value={date}
                    onChange={(e) => setRowEdits({ ...rowEdits, [c.id]: { ...r, date: e.target.value } })}
                  />
                </label>
                <button onClick={() => saveRow(c)} disabled={busy || !changed} className={btnGhost}>
                  Save
                </button>
              </div>
            );
          })}
        </div>
        <MessageLine msg={expMsg} />
      </div>
    </div>
  );
}
