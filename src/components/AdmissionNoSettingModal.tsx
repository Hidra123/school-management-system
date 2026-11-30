"use client";

import { useEffect, useState } from "react";
import { Field, Modal, btnPrimary, inputCls } from "@/components/ui";
import { putJSON, useFetch } from "@/lib/utils";

type Format = { prefix: string; separator: string; digits: number; start: number; examples: string[] };

/** Admission No Setting: how numbers are created for new students (also used by Excel import when Adm No. is blank). */
export default function AdmissionNoSettingModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const fetcher = useFetch<Format>(open ? "/api/admission-settings" : null);
  const [prefix, setPrefix] = useState("");
  const [separator, setSeparator] = useState("-");
  const [digits, setDigits] = useState("4");
  const [start, setStart] = useState("1");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (!fetcher.data) return;
    setPrefix(fetcher.data.prefix);
    setSeparator(fetcher.data.separator);
    setDigits(String(fetcher.data.digits));
    setStart(String(fetcher.data.start));
  }, [fetcher.data]);

  const cleanPrefix = prefix.replace(/[^A-Za-z0-9]/g, "");
  const d = Math.min(8, Math.max(1, Number(digits) || 4));
  const s = Math.max(1, Math.floor(Number(start)) || 1);
  const sample = (n: number) => {
    const num = String(n).padStart(d, "0");
    return cleanPrefix ? `${cleanPrefix}${separator}${num}` : num;
  };

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const saved = await putJSON<Format>("/api/admission-settings", { prefix: cleanPrefix, separator, digits: d, start: s });
      setPrefix(saved.prefix);
      setSeparator(saved.separator);
      setDigits(String(saved.digits));
      setStart(String(saved.start));
      setMsg({ text: "✅ Admission number setting saved. New students will use it.", ok: true });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Could not save.", ok: false });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="⚙️ Admission No Setting" wide>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Every school has its own admission numbers. Choose how numbers are created for new students (also used by Excel import when the
          Adm No. is left blank).
        </p>
        {fetcher.error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{fetcher.error}</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Prefix (optional)">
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
          <Field label="Number of digits">
            <select className={inputCls} value={digits} onChange={(e) => setDigits(e.target.value)}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </Field>
          <Field label="Start from number">
            <input className={inputCls} type="number" min={1} value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
        </div>
        <p className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm text-slate-700">
          Example: <b>{sample(s)}, {sample(s + 1)}, {sample(s + 2)} ...</b>
        </p>
        <p className="text-xs text-slate-500">
          Numbering continues from the highest number already used in this format, so an existing student number is never repeated.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={save} disabled={saving} className={btnPrimary}>
            {saving ? "Saving..." : "💾 Save Admission No."}
          </button>
          {msg && <p className={`text-sm font-semibold ${msg.ok ? "text-emerald-700" : "text-rose-700"}`}>{msg.text}</p>}
        </div>
      </div>
    </Modal>
  );
}
