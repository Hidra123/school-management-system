"use client";

import { useEffect, useMemo, useState } from "react";
import { EmptyState, Field, inputCls, Loader, Modal, btnGhost, btnPrimary } from "@/components/ui";
import {
  LOGBOOK_CONCEPT_MAX,
  LOGBOOK_SUBTOPIC_MAX,
  LOGBOOK_TOPIC_MAX,
  buildTopicTree,
  formatDMY,
  signatureFromName,
  type LogbookEntry,
} from "@/lib/logbook";
import {
  LOGBOOK_CSS,
  LOGBOOK_PREVIEW_CSS,
  buildLogbookHtml,
  openLogbookPrintWindow,
} from "@/lib/logbookTemplate";

export type LogbookAssignment = { subjectId: number; classId: number; subject: string; cls: string };

export type LogbookContext = {
  schoolName: string;
  academicYear: string;
  headOfSchool: { name: string; signature: string };
  teacher: { id: number; name: string };
  assignments: LogbookAssignment[];
  hodChoices: { id: number; name: string }[];
};

type BookState = { entries: LogbookEntry[]; hodTeacherId: number | null };
type EditForm = { topic: string; subTopic: string; concept: string; dateFrom: string; dateTo: string };

const card = "rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Something went wrong. Please try again.");
  return body as T;
}

function jsonInit(method: string, data: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong. Please try again.";
}

const keyOf = (a: LogbookAssignment) => `${a.subjectId}-${a.classId}`;

// ---------- Outer component: choose subject + class ----------

export function SubjectLogbook({ ctx }: { ctx: LogbookContext }) {
  const [pairKey, setPairKey] = useState(ctx.assignments[0] ? keyOf(ctx.assignments[0]) : "");
  const pair = ctx.assignments.find((a) => keyOf(a) === pairKey) ?? null;

  if (ctx.assignments.length === 0 || !pair) {
    return (
      <EmptyState
        icon="📓"
        title="No subject assigned"
        message="The admin must assign you a subject and class first. Your logbook will then appear here."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className={card}>
        <h2 className="text-sm font-black text-slate-900">Basic information</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="School">
            <div className={`${inputCls} bg-slate-50`}>{ctx.schoolName || "-"}</div>
          </Field>
          <Field label="Academic Year">
            <div className={`${inputCls} bg-slate-50`}>{ctx.academicYear}</div>
          </Field>
          <Field label="Subject Teacher">
            <div className={`${inputCls} bg-slate-50`}>{ctx.teacher.name}</div>
          </Field>
          <Field label="Subject / Class">
            <select className={inputCls} value={pairKey} onChange={(e) => setPairKey(e.target.value)}>
              {ctx.assignments.map((a) => (
                <option key={keyOf(a)} value={keyOf(a)}>
                  {a.subject} — {a.cls}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </div>

      {/* key = a fresh workspace (and fresh form) for every subject + class */}
      <Workspace key={pairKey} ctx={ctx} pair={pair} />
    </div>
  );
}

// ---------- Workspace for one subject + class ----------

function Workspace({ ctx, pair }: { ctx: LogbookContext; pair: LogbookAssignment }) {
  const { subjectId, classId } = pair;

  const [book, setBook] = useState<BookState>({ entries: [], hodTeacherId: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  // add-row form
  const [manual, setManual] = useState(false);
  const [topicIdx, setTopicIdx] = useState("");
  const [subIdx, setSubIdx] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [mTopic, setMTopic] = useState("");
  const [mSub, setMSub] = useState("");
  const [mConcept, setMConcept] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // edit modal
  const [editing, setEditing] = useState<LogbookEntry | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({ topic: "", subTopic: "", concept: "", dateFrom: "", dateTo: "" });

  useEffect(() => {
    let active = true;
    api<{ hodTeacherId: number | null; entries: LogbookEntry[] }>(
      `/api/logbook?subjectId=${subjectId}&classId=${classId}`,
    )
      .then((d) => {
        if (active) setBook({ entries: d.entries, hodTeacherId: d.hodTeacherId });
      })
      .catch((e: unknown) => {
        if (active) setLoadError(errorText(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subjectId, classId]);

  const tree = useMemo(() => buildTopicTree(pair.subject, pair.cls), [pair.subject, pair.cls]);
  const tieAvailable = tree.length > 0;
  const useManual = manual || !tieAvailable;
  const topicNode = topicIdx !== "" ? tree[Number(topicIdx)] : undefined;
  const subNode = topicNode && subIdx !== "" ? topicNode.subtopics[Number(subIdx)] : undefined;

  const hod = ctx.hodChoices.find((t) => t.id === book.hodTeacherId) ?? null;

  const printData = useMemo(
    () => ({
      schoolName: ctx.schoolName,
      academicYear: ctx.academicYear,
      subject: pair.subject,
      className: pair.cls,
      teacherName: ctx.teacher.name,
      hodName: hod?.name ?? "",
      headOfSchoolName: ctx.headOfSchool.name,
      headSignatureImage: ctx.headOfSchool.signature,
      entries: book.entries,
    }),
    [ctx, pair.subject, pair.cls, hod, book.entries],
  );
  const html = useMemo(() => buildLogbookHtml(printData), [printData]);

  // ----- actions -----

  async function changeHod(value: string) {
    const id = value ? Number(value) : null;
    setBusy(true);
    setError("");
    try {
      await api("/api/logbook", jsonInit("PUT", { subjectId, classId, hodTeacherId: id }));
      setBook((b) => ({ ...b, hodTeacherId: id }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function addEntry() {
    setError("");
    let topic = "";
    let subTopic = "";
    let concept = "";

    if (useManual) {
      topic = mTopic.trim();
      subTopic = mSub.trim();
      concept = mConcept.trim();
      if (!topic) return setError("Enter the Topic.");
    } else {
      if (!topicNode) return setError("Select a Topic.");
      if (!subNode) return setError("Select a Sub-topic.");
      const chosen = subNode.concepts.filter((c) => picked.includes(c));
      if (chosen.length === 0) return setError("Select at least one Concept.");
      topic = topicNode.topic;
      subTopic = subNode.subtopic;
      concept = chosen.join("; ");
    }
    if (!dateFrom) return setError("Select the FROM date.");
    if (dateTo && dateTo < dateFrom) return setError("The TO date cannot be before the FROM date.");

    setBusy(true);
    try {
      const d = await api<{ entry: LogbookEntry }>(
        "/api/logbook/entries",
        jsonInit("POST", { subjectId, classId, topic, subTopic, concept, dateFrom, dateTo: dateTo || dateFrom }),
      );
      setBook((b) => ({ ...b, entries: [...b.entries, d.entry] }));
      // ready for the next row: keep the Topic, clear the rest
      setSubIdx("");
      setPicked([]);
      setMTopic("");
      setMSub("");
      setMConcept("");
      setDateFrom("");
      setDateTo("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function startEdit(e: LogbookEntry) {
    setEditing(e);
    setEditForm({
      topic: e.topic,
      subTopic: e.subTopic,
      concept: e.concept,
      dateFrom: e.dateFrom ?? "",
      dateTo: e.dateTo ?? "",
    });
  }

  async function saveEdit() {
    if (!editing) return;
    setError("");
    if (!editForm.topic.trim()) return setError("Enter the Topic.");
    if (!editForm.dateFrom) return setError("Select the FROM date.");
    if (editForm.dateTo && editForm.dateTo < editForm.dateFrom) {
      return setError("The TO date cannot be before the FROM date.");
    }
    setBusy(true);
    try {
      const d = await api<{ entry: LogbookEntry }>(
        "/api/logbook/entries",
        jsonInit("PATCH", {
          id: editing.id,
          topic: editForm.topic,
          subTopic: editForm.subTopic,
          concept: editForm.concept,
          dateFrom: editForm.dateFrom,
          dateTo: editForm.dateTo || null,
        }),
      );
      setBook((b) => ({ ...b, entries: b.entries.map((x) => (x.id === d.entry.id ? d.entry : x)) }));
      setEditing(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function deleteEntry(e: LogbookEntry) {
    if (!window.confirm(`Delete the row "${e.topic}"?`)) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/logbook/entries?id=${e.id}`, { method: "DELETE" });
      setBook((b) => ({ ...b, entries: b.entries.filter((x) => x.id !== e.id) }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  function toggleConcept(c: string) {
    setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));
  }

  if (loading) return <Loader label="Loading logbook..." />;
  if (loadError) return <EmptyState icon="⚠️" title="Error" message={loadError} />;

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Head of Department */}
      <div className={card}>
        <h2 className="text-sm font-black text-slate-900">Head of Department</h2>
        <p className="mt-1 text-xs text-slate-500">
          Choose the teacher who heads the department. Their name and signature will fill in on the sheet.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Head of Department">
            <select
              className={inputCls}
              value={book.hodTeacherId ?? ""}
              disabled={busy}
              onChange={(e) => changeHod(e.target.value)}
            >
              <option value="">— Select —</option>
              {ctx.hodChoices.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end gap-6 text-xs text-slate-500">
            <div>
              <div className="font-semibold text-slate-700">Subject Teacher signature</div>
              <div className="mt-1 text-base italic text-indigo-800">{signatureFromName(ctx.teacher.name)}</div>
            </div>
            <div>
              <div className="font-semibold text-slate-700">HOD signature</div>
              <div className="mt-1 text-base italic text-indigo-800">{hod ? signatureFromName(hod.name) : "—"}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Add a row */}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black text-slate-900">Add a row</h2>
          {tieAvailable && (
            <button type="button" className="text-xs font-semibold text-indigo-600 hover:underline" onClick={() => setManual((m) => !m)}>
              {useManual ? "Choose from the TIE list" : "Type manually"}
            </button>
          )}
        </div>

        {!tieAvailable && (
          <p className="mt-1 text-xs text-slate-500">
            The topic list for this subject has not been added yet. Type the Topic, Sub-topic and Concept manually.
          </p>
        )}

        {!useManual ? (
          <div className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Topic" required>
                <select
                  className={inputCls}
                  value={topicIdx}
                  onChange={(e) => {
                    setTopicIdx(e.target.value);
                    setSubIdx("");
                    setPicked([]);
                  }}
                >
                  <option value="">— Select Topic —</option>
                  {tree.map((t, i) => (
                    <option key={t.topic} value={i}>
                      {t.topic}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Sub-topic" required>
                <select
                  className={inputCls}
                  value={subIdx}
                  disabled={!topicNode}
                  onChange={(e) => {
                    setSubIdx(e.target.value);
                    const sub = topicNode && e.target.value !== "" ? topicNode.subtopics[Number(e.target.value)] : undefined;
                    setPicked(sub ? [...sub.concepts] : []);
                  }}
                >
                  <option value="">— Select Sub-topic —</option>
                  {topicNode?.subtopics.map((s, i) => (
                    <option key={s.subtopic} value={i}>
                      {s.subtopic}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            {subNode && (
              <div>
                <div className="mb-1.5 text-sm font-medium text-slate-700">
                  Concept covered <span className="text-rose-500">*</span>
                </div>
                <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  {subNode.concepts.map((c) => (
                    <label key={c} className="flex items-start gap-2 text-sm text-slate-800">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4"
                        checked={picked.includes(c)}
                        onChange={() => toggleConcept(c)}
                      />
                      <span>{c}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Topic" required>
                <input className={inputCls} maxLength={LOGBOOK_TOPIC_MAX} value={mTopic} onChange={(e) => setMTopic(e.target.value)} />
              </Field>
              <Field label="Sub-topic">
                <input className={inputCls} maxLength={LOGBOOK_SUBTOPIC_MAX} value={mSub} onChange={(e) => setMSub(e.target.value)} />
              </Field>
            </div>
            <Field label="Concept covered">
              <textarea
                className={inputCls}
                rows={3}
                maxLength={LOGBOOK_CONCEPT_MAX}
                value={mConcept}
                onChange={(e) => setMConcept(e.target.value)}
              />
            </Field>
          </div>
        )}

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label="Date FROM" required>
            <input type="date" className={inputCls} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </Field>
          <Field label="Date TO">
            <input type="date" className={inputCls} value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} />
          </Field>
          <div className="flex items-end">
            <button type="button" className={`${btnPrimary} w-full`} disabled={busy} onClick={addEntry}>
              ➕ Add row
            </button>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">If you leave Date TO empty, the FROM date is used.</p>
      </div>

      {/* Rows */}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black text-slate-900">Logbook rows ({book.entries.length})</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnGhost} onClick={() => setShowPreview((s) => !s)}>
              {showPreview ? "Hide Preview" : "👁️ Preview"}
            </button>
            <button
              type="button"
              className={btnPrimary}
              disabled={book.entries.length === 0}
              onClick={() => openLogbookPrintWindow(html, `Subject Logbook - ${pair.subject} - ${pair.cls}`)}
            >
              🖨️ Print
            </button>
          </div>
        </div>

        {book.entries.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No rows yet. Add your first row above.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Topic</th>
                  <th className="py-2 pr-3">Sub-topic</th>
                  <th className="py-2 pr-3">Concept covered</th>
                  <th className="py-2 pr-3 whitespace-nowrap">From</th>
                  <th className="py-2 pr-3 whitespace-nowrap">To</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {book.entries.map((e, i) => (
                  <tr key={e.id} className="border-b border-slate-100 align-top">
                    <td className="py-2 pr-3 text-slate-400">{i + 1}</td>
                    <td className="py-2 pr-3 font-medium text-slate-900">{e.topic}</td>
                    <td className="py-2 pr-3 text-slate-700">{e.subTopic}</td>
                    <td className="py-2 pr-3 text-slate-700">{e.concept}</td>
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-700">{formatDMY(e.dateFrom)}</td>
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-700">{formatDMY(e.dateTo)}</td>
                    <td className="py-2 whitespace-nowrap text-right">
                      <button type="button" className="mr-3 text-xs font-semibold text-indigo-600 hover:underline" disabled={busy} onClick={() => startEdit(e)}>
                        Edit
                      </button>
                      <button type="button" className="text-xs font-semibold text-rose-600 hover:underline" disabled={busy} onClick={() => deleteEntry(e)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showPreview && (
        <div className="lb-preview overflow-x-auto rounded-2xl border border-slate-200 bg-slate-100 p-3">
          <style>{LOGBOOK_CSS + LOGBOOK_PREVIEW_CSS}</style>
          <div dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      )}

      {/* Edit a row */}
      <Modal open={editing !== null} title="Edit row" onClose={() => setEditing(null)} wide>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Topic" required>
              <input className={inputCls} maxLength={LOGBOOK_TOPIC_MAX} value={editForm.topic} onChange={(e) => setEditForm((f) => ({ ...f, topic: e.target.value }))} />
            </Field>
            <Field label="Sub-topic">
              <input className={inputCls} maxLength={LOGBOOK_SUBTOPIC_MAX} value={editForm.subTopic} onChange={(e) => setEditForm((f) => ({ ...f, subTopic: e.target.value }))} />
            </Field>
          </div>
          <Field label="Concept covered">
            <textarea className={inputCls} rows={3} maxLength={LOGBOOK_CONCEPT_MAX} value={editForm.concept} onChange={(e) => setEditForm((f) => ({ ...f, concept: e.target.value }))} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date FROM" required>
              <input type="date" className={inputCls} value={editForm.dateFrom} onChange={(e) => setEditForm((f) => ({ ...f, dateFrom: e.target.value }))} />
            </Field>
            <Field label="Date TO">
              <input type="date" className={inputCls} value={editForm.dateTo} min={editForm.dateFrom || undefined} onChange={(e) => setEditForm((f) => ({ ...f, dateTo: e.target.value }))} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="button" className={btnPrimary} disabled={busy} onClick={saveEdit}>
              Save
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
