"use client";

import Link from "next/link";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { Badge, EmptyState, Loader, PageHeader } from "@/components/ui";
import { useFetch } from "@/lib/utils";

type Counts = { boys: number; girls: number; total: number };
type OwnClass = Counts & { classId: number; className: string };
type TeachingRow = Counts & { classId: number; subjectId: number; className: string; subjectName: string };
type MyAssignments = { teacherName: string; classTeacherOf: OwnClass[]; teaching: TeachingRow[] };

function CountsLine({ c }: { c: Counts }) {
  return (
    <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm">
      <span className="font-semibold text-slate-600">Students</span>
      <span className="font-extrabold text-slate-900">
        {c.total}
        <span className="ml-2 text-xs font-medium text-slate-400">
          {c.boys} boys · {c.girls} girls
        </span>
      </span>
    </div>
  );
}

export default function AssignmentsPage() {
  const { hasPerm } = useAuth();
  const { data, loading, error } = useFetch<MyAssignments>("/api/my-assignments");

  const shortcuts = [
    { href: "/students", label: "👨‍🎓 Students", show: hasPerm("students.view") },
    { href: "/classes", label: "🏫 Classes", show: hasPerm("classes.view") },
    { href: "/subjects", label: "📚 Subjects", show: hasPerm("subjects.view") },
    { href: "/grades", label: "📝 Submit Scores", show: hasPerm("grades.view") },
    { href: "/logbook", label: "📓 Subject Log Book", show: hasPerm("logbook.view") },
  ].filter((s) => s.show);

  const classTeacherOf = data?.classTeacherOf ?? [];
  const teaching = data?.teaching ?? [];
  const bySubject = new Map<string, TeachingRow[]>();
  for (const t of teaching) {
    const list = bySubject.get(t.subjectName) ?? [];
    list.push(t);
    bySubject.set(t.subjectName, list);
  }

  return (
    <AppShell permission="assignments.view">
      <PageHeader icon="📄" title="Assignments" subtitle="The classes and subjects assigned to you by the admin" />

      {loading && !data ? (
        <Loader />
      ) : error && !data ? (
        <EmptyState icon="⚠️" title="Failed to load" message={error} />
      ) : classTeacherOf.length === 0 && teaching.length === 0 ? (
        <EmptyState
          icon="📄"
          title="Nothing assigned yet"
          message="The admin has not assigned any class or subject to you yet. Ask the admin to go to Manage Teachers → 📚 Assign Subjects & Classes."
        />
      ) : (
        <div className="space-y-8">
          {shortcuts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {shortcuts.map((s) => (
                <Link
                  key={s.href}
                  href={s.href}
                  className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-3.5 py-2 text-sm font-bold text-indigo-700 transition hover:bg-indigo-100"
                >
                  {s.label}
                </Link>
              ))}
            </div>
          )}

          {classTeacherOf.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wide text-slate-500">
                👩‍🏫 My class (as Class Teacher)
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {classTeacherOf.map((c) => (
                  <div key={c.classId} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-lg font-extrabold text-slate-900">{c.className}</h3>
                      <Badge tone="emerald">Class Teacher</Badge>
                    </div>
                    <CountsLine c={c} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {teaching.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wide text-slate-500">
                📚 What I teach
              </h2>
              <div className="space-y-5">
                {[...bySubject.entries()].map(([subject, rows]) => (
                  <div key={subject}>
                    <p className="mb-2 text-sm font-bold text-slate-800">{subject}</p>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {rows.map((r) => (
                        <div
                          key={`${r.subjectId}-${r.classId}`}
                          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="truncate font-extrabold text-slate-900">{r.className}</h3>
                            <Badge tone="blue">{r.subjectName}</Badge>
                          </div>
                          <CountsLine c={r} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </AppShell>
  );
}
