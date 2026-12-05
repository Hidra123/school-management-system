"use client";

import { useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import { EmptyState, Field, Loader, PageHeader, btnPrimary, inputCls } from "@/components/ui";
import { documentHeaderLines } from "@/lib/documentHeader";
import { putJSON, useFetch } from "@/lib/utils";

type SettingsData = {
  schoolName: string;
  councilName: string;
  motto: string;
  headOfSchoolName: string;
  academicMasterName: string;
  headSignatureData: string;
  academicSignatureData: string;
  headerLine1: string;
  headerLine2: string;
  headerLine3: string;
  logoLeftData: string;
  logoRightData: string;
  currentTerm: string;
  attendanceGoodPct: number;
  attendanceRiskPct: number;
  attendanceCriticalPct: number;
};

type ImageField = "logoLeftData" | "logoRightData" | "headSignatureData" | "academicSignatureData";

const EMPTY: SettingsData = {
  schoolName: "",
  councilName: "",
  motto: "",
  headOfSchoolName: "",
  academicMasterName: "",
  headSignatureData: "",
  academicSignatureData: "",
  headerLine1: "",
  headerLine2: "",
  headerLine3: "",
  logoLeftData: "",
  logoRightData: "",
  currentTerm: "Term 1",
  attendanceGoodPct: 90,
  attendanceRiskPct: 75,
  attendanceCriticalPct: 60,
};

const TERM_OPTIONS = ["Term 1", "Term 2", "Term 3"];

export default function AdminSettingsPage() {
  const fetcher = useFetch<SettingsData>("/api/school-settings");
  const [form, setForm] = useState<SettingsData>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [savingNames, setSavingNames] = useState(false);
  const [savingHeader, setSavingHeader] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [namesMsg, setNamesMsg] = useState<string | null>(null);
  const [headerMsg, setHeaderMsg] = useState<string | null>(null);
  const [savingRules, setSavingRules] = useState(false);
  const [rulesMsg, setRulesMsg] = useState<string | null>(null);
  // Default password for new staff (Admin only; loaded from its own admin-only endpoint).
  const pwFetch = useFetch<{ defaultPassword: string }>("/api/admin/default-password");
  const [defaultPw, setDefaultPw] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const leftFileRef = useRef<HTMLInputElement>(null);
  const rightFileRef = useRef<HTMLInputElement>(null);
  const headSignRef = useRef<HTMLInputElement>(null);
  const academicSignRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (fetcher.data) setForm({ ...EMPTY, ...fetcher.data });
  }, [fetcher.data]);

  useEffect(() => {
    if (pwFetch.data) setDefaultPw(pwFetch.data.defaultPassword);
  }, [pwFetch.data]);

  /** Resize an uploaded image in the browser, then keep it in the form until Save. */
  function resizeImage(file: File, field: ImageField, maxW: number) {
    const isSignature = field === "headSignatureData" || field === "academicSignatureData";
    const report = (text: string) => (isSignature ? setNamesMsg(text) : setMsg(text));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxW / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        report("Could not process this image. Please try another file.");
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/png");
      setForm((f) => ({ ...f, [field]: data }));
      report(isSignature ? "✅ Signature loaded — click Save Names & Signatures to keep it." : "✅ Logo loaded — click Save Settings to keep it.");
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      report("Could not load this image. Please try another file.");
    };
    img.src = url;
  }

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      await putJSON("/api/school-settings", {
        schoolName: form.schoolName,
        councilName: form.councilName,
        motto: form.motto,
        logoLeftData: form.logoLeftData,
        logoRightData: form.logoRightData,
      });
      setMsg("✅ Settings saved — printed reports now use these values.");
      fetcher.refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  async function saveNames() {
    setSavingNames(true);
    setNamesMsg(null);
    try {
      await putJSON("/api/school-settings", {
        headOfSchoolName: form.headOfSchoolName,
        academicMasterName: form.academicMasterName,
        headSignatureData: form.headSignatureData,
        academicSignatureData: form.academicSignatureData,
      });
      setNamesMsg("✅ Names & signatures saved — report cards now use them.");
      fetcher.refresh();
    } catch (err) {
      setNamesMsg(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSavingNames(false);
    }
  }

  async function saveHeader() {
    setSavingHeader(true);
    setHeaderMsg(null);
    try {
      await putJSON("/api/school-settings", {
        headerLine1: form.headerLine1,
        headerLine2: form.headerLine2,
        headerLine3: form.headerLine3,
      });
      setHeaderMsg("✅ Document header saved — report cards and result sheets now use it.");
      fetcher.refresh();
    } catch (err) {
      setHeaderMsg(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSavingHeader(false);
    }
  }

  async function saveRules() {
    setSavingRules(true);
    setRulesMsg(null);
    try {
      await putJSON("/api/school-settings", {
        currentTerm: form.currentTerm,
        attendanceGoodPct: Number(form.attendanceGoodPct),
        attendanceRiskPct: Number(form.attendanceRiskPct),
        attendanceCriticalPct: Number(form.attendanceCriticalPct),
      });
      setRulesMsg("✅ Term and attendance levels saved.");
      fetcher.refresh();
    } catch (err) {
      setRulesMsg(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSavingRules(false);
    }
  }

  async function saveDefaultPassword() {
    setSavingPw(true);
    setPwMsg(null);
    try {
      await putJSON("/api/school-settings", { defaultPassword: defaultPw });
      setPwMsg("✅ Default password saved. It applies to new accounts and password resets from now on.");
      pwFetch.refresh();
    } catch (err) {
      setPwMsg(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <AppShell>
      <PageHeader icon="⚙️" title="System Settings" subtitle="School identity used on printed reports (TOD Duty Report and future documents)">
        <button onClick={save} disabled={saving} className={btnPrimary}>
          {saving ? "Saving..." : "💾 Save Settings"}
        </button>
      </PageHeader>

      {msg && <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">{msg}</p>}

      {fetcher.loading ? (
        <Loader label="Loading settings..." />
      ) : fetcher.error ? (
        <EmptyState icon="⚠️" title="Could not load settings" message={fetcher.error} />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* School identity */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            <div className="bg-slate-900 px-5 py-3">
              <p className="text-sm font-bold text-white">🏫 School Identity</p>
            </div>
            <div className="space-y-4 p-5">
              <Field label="School Name">
                <input
                  value={form.schoolName}
                  onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                  placeholder="e.g. MANGI WINGIA SECONDARY SCHOOL"
                  className={inputCls}
                />
              </Field>
              <Field label="District / Council Name">
                <input
                  value={form.councilName}
                  onChange={(e) => setForm({ ...form, councilName: e.target.value })}
                  placeholder="e.g. ROMBO DISTRICT COUNCIL"
                  className={inputCls}
                />
              </Field>
              <Field label="Motto (shown at the bottom of reports)">
                <input
                  value={form.motto}
                  onChange={(e) => setForm({ ...form, motto: e.target.value })}
                  placeholder="e.g. Honor All Build Together"
                  className={inputCls}
                />
              </Field>
              <p className="text-[11px] text-slate-400">
                The Head of School and Academic Master names are set in the <b>Names &amp; Signatures</b> card below.
              </p>
            </div>
          </section>

          {/* Report logos */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            <div className="bg-slate-900 px-5 py-3">
              <p className="text-sm font-bold text-white">🖼️ Examination Report Logos</p>
            </div>
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {([
                  { side: "logoLeftData", label: "Left Logo", ref: leftFileRef },
                  { side: "logoRightData", label: "Right Logo", ref: rightFileRef },
                ] as const).map(({ side, label, ref }) => (
                  <div key={side} className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <p className="text-sm font-bold text-slate-700">{label}</p>
                    <div className="flex h-28 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-3">
                      {form[side] ? (
                        <img src={form[side]} alt={`${label} preview`} className="max-h-24 max-w-full object-contain" />
                      ) : (
                        <p className="text-sm italic text-slate-400">No logo uploaded.</p>
                      )}
                    </div>
                    <input
                      ref={ref}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) resizeImage(file, side, 240);
                        e.currentTarget.value = "";
                      }}
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => ref.current?.click()}
                        className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-indigo-700"
                      >
                        📤 Upload {label}
                      </button>
                      {form[side] && (
                        <button
                          type="button"
                          onClick={() => setForm((current) => ({ ...current, [side]: "" }))}
                          className="rounded-xl border border-rose-200 bg-white px-4 py-2 text-sm font-bold text-rose-600 hover:bg-rose-50"
                        >
                          🗑️ Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-500">
                Both logos appear on examination reports. The left logo is also used by the Teacher&apos;s Duty Report.
                Images are resized automatically for print.
              </p>
            </div>
          </section>

          {/* Current term & attendance levels */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:col-span-2">
            <div className="bg-slate-900 px-5 py-3">
              <p className="text-sm font-bold text-white">📅 Current Term &amp; Attendance Levels</p>
            </div>
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Current Term">
                  <select
                    value={form.currentTerm}
                    onChange={(e) => setForm({ ...form, currentTerm: e.target.value })}
                    className={inputCls}
                  >
                    {(TERM_OPTIONS.includes(form.currentTerm) ? TERM_OPTIONS : [form.currentTerm, ...TERM_OPTIONS]).map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </Field>
                {([
                  { key: "attendanceGoodPct", label: "Good from (%)" },
                  { key: "attendanceRiskPct", label: "At-risk below (%)" },
                  { key: "attendanceCriticalPct", label: "Critical below (%)" },
                ] as const).map(({ key, label }) => (
                  <Field key={key} label={label}>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={form[key]}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value === "" ? 0 : Number(e.target.value) })}
                      className={inputCls}
                    />
                  </Field>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button onClick={saveRules} disabled={savingRules} className={btnPrimary}>
                  {savingRules ? "Saving..." : "💾 Save Term & Attendance"}
                </button>
                {rulesMsg && <p className="text-sm font-semibold text-emerald-700">{rulesMsg}</p>}
              </div>
              <p className="text-xs text-slate-500">
                The current term is used as the default in Grades. Attendance: at or above <b>Good</b> is excellent,
                below <b>At-risk</b> students are flagged, and below <b>Critical</b> is shown in red. The three numbers
                must go down (for example 90, 75, 60).
              </p>
            </div>
          </section>

          {/* Default password for new staff */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:col-span-2">
            <div className="bg-slate-900 px-5 py-3">
              <p className="text-sm font-bold text-white">🔑 Default Password for New Staff</p>
            </div>
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Default Password (4–100 characters)">
                  <input
                    type="text"
                    value={defaultPw}
                    onChange={(e) => setDefaultPw(e.target.value)}
                    minLength={4}
                    maxLength={100}
                    className={inputCls}
                  />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button onClick={saveDefaultPassword} disabled={savingPw || defaultPw.trim().length < 4} className={btnPrimary}>
                  {savingPw ? "Saving..." : "💾 Save Default Password"}
                </button>
                {pwMsg && <p className="text-sm font-semibold text-emerald-700">{pwMsg}</p>}
              </div>
              <p className="text-xs text-slate-500">
                New staff accounts and password resets receive this password and must change it on first login.
                Changing it here does <b>not</b> change the passwords of accounts that already exist. Only Admin can see it.
              </p>
            </div>
          </section>

          {/* Document Header */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:col-span-2">
            <div className="bg-slate-900 px-5 py-3">
              <p className="text-sm font-bold text-white">📜 Document Header</p>
            </div>
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div className="space-y-4">
                  {([
                    { key: "headerLine1", label: "Header Line 1", placeholder: "e.g. THE UNITED REPUBLIC OF TANZANIA" },
                    { key: "headerLine2", label: "Header Line 2", placeholder: "e.g. PRIME MINISTER'S OFFICE" },
                    { key: "headerLine3", label: "Header Line 3", placeholder: "e.g. REGIONAL ADMINISTRATION AND LOCAL GOVERNMENT" },
                  ] as const).map(({ key, label, placeholder }) => (
                    <Field key={key} label={label}>
                      <input
                        value={form[key]}
                        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                        placeholder={placeholder}
                        className={inputCls}
                      />
                    </Field>
                  ))}
                </div>
                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">Preview</p>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                    {documentHeaderLines(form).map((line, i) => (
                      <p key={i} className="text-[11px] font-bold uppercase leading-tight tracking-wide text-blue-800">{line}</p>
                    ))}
                    {form.councilName && (
                      <p className="text-[11px] font-bold uppercase leading-tight tracking-wide text-blue-800">{form.councilName}</p>
                    )}
                    <p className="mt-1 text-base font-extrabold uppercase leading-tight text-blue-800">{form.schoolName || "School name"}</p>
                    <p className="mt-1 text-[10px] italic text-slate-400">Document title appears here</p>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button onClick={saveHeader} disabled={savingHeader} className={btnPrimary}>
                  {savingHeader ? "Saving..." : "💾 Save Document Header"}
                </button>
                {headerMsg && <p className="text-sm font-semibold text-emerald-700">{headerMsg}</p>}
              </div>
              <p className="text-xs text-slate-500">
                These lines are printed at the top of official documents. Leave a line empty if you do not want it printed.
                The council and school name from School Identity follow below them.
              </p>
            </div>
          </section>

          {/* Names & Signatures */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:col-span-2">
            <div className="bg-slate-900 px-5 py-3">
              <p className="text-sm font-bold text-white">✍️ Names &amp; Signatures</p>
            </div>
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {([
                  {
                    title: "👤 Head of School",
                    nameKey: "headOfSchoolName",
                    placeholder: "Head of School full name",
                    signKey: "headSignatureData",
                    ref: headSignRef,
                  },
                  {
                    title: "🎓 Academic Master",
                    nameKey: "academicMasterName",
                    placeholder: "Academic Master full name",
                    signKey: "academicSignatureData",
                    ref: academicSignRef,
                  },
                ] as const).map(({ title, nameKey, placeholder, signKey, ref }) => (
                  <div key={signKey} className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <p className="text-sm font-bold text-slate-800">{title}</p>
                    <Field label="Full Name">
                      <input
                        value={form[nameKey]}
                        onChange={(e) => setForm({ ...form, [nameKey]: e.target.value })}
                        placeholder={placeholder}
                        className={inputCls}
                      />
                    </Field>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Upload Signature</p>
                    <div className="flex h-32 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-3">
                      {form[signKey] ? (
                        <img src={form[signKey]} alt={`${title} signature`} className="max-h-28 max-w-full object-contain" />
                      ) : (
                        <p className="text-sm italic text-slate-400">No image uploaded</p>
                      )}
                    </div>
                    <input
                      ref={ref}
                      type="file"
                      accept="image/*"
                      className={inputCls}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) resizeImage(file, signKey, 400);
                        e.currentTarget.value = "";
                      }}
                    />
                    {form[signKey] && (
                      <button
                        type="button"
                        onClick={() => setForm((current) => ({ ...current, [signKey]: "" }))}
                        className="rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50"
                      >
                        🗑️ Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button onClick={saveNames} disabled={savingNames} className={btnPrimary}>
                  {savingNames ? "Saving..." : "💾 Save Names & Signatures"}
                </button>
                {namesMsg && <p className="text-sm font-semibold text-emerald-700">{namesMsg}</p>}
              </div>
              <p className="text-xs text-slate-500">
                Names and signatures appear at the bottom of every student report card. Use a signature on a white or transparent
                background; it is resized automatically.
              </p>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
