"use client";

import { useState } from "react";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import ExamRoutineResultsTab from "@/components/exams/ExamRoutineResultsTab";
import ManageExaminationsTab from "@/components/exams/ManageExaminationsTab";
import { EmptyState, PageHeader } from "@/components/ui";
import { staffRoleLabel } from "@/lib/permissions";
import { cls } from "@/lib/utils";

type TabKey = "setup" | "deadline" | "publish" | "reports";

export default function ExaminationsPage() {
  const { user, hasPerm } = useAuth();
  const canManage = hasPerm("exams.manage");
  const canPublish = hasPerm("exams.results");

  const tabs = [
    canManage && { key: "setup" as const, label: "Exam Setup", icon: "📝" },
    canPublish && { key: "deadline" as const, label: "Score Deadline", icon: "⏰" },
    canPublish && { key: "publish" as const, label: "Publish Results", icon: "📊" },
    canPublish && { key: "reports" as const, label: "Report Cards", icon: "🪪" },
  ].filter(Boolean) as { key: TabKey; label: string; icon: string }[];

  const [tab, setTab] = useState<TabKey>(tabs[0]?.key ?? "setup");
  const roleBadge = user?.role === "member" ? staffRoleLabel(user.staffRole) : "🛡️ Admin";

  return (
    <AppShell permission="exams.view">
      <PageHeader icon="📋" title="Examination Center" subtitle="Manage examinations, routines and publish results">
        {roleBadge && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3.5 py-1.5 text-xs font-bold text-violet-700 ring-1 ring-inset ring-violet-200">
            {roleBadge}
          </span>
        )}
      </PageHeader>

      {tabs.length === 0 ? (
        <EmptyState icon="🔒" title="View-only access" message="You can view this page but do not have permission to manage examinations or publish results. Contact the admin to request access." />
      ) : (
        <>
          {tabs.length > 1 && (
            <div className="mb-5 flex flex-wrap gap-1 border-b border-slate-200">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={cls(
                    "-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold transition",
                    tab === t.key
                      ? "border-violet-600 text-violet-700"
                      : "border-transparent text-slate-500 hover:text-slate-800",
                  )}
                >
                  <span>{t.icon}</span> {t.label}
                </button>
              ))}
            </div>
          )}

          {tab === "setup" && canManage && <ManageExaminationsTab />}
          {tab === "deadline" && canPublish && <ExamRoutineResultsTab section="deadline" />}
          {tab === "publish" && canPublish && <ExamRoutineResultsTab section="publish" />}
          {tab === "reports" && canPublish && <ExamRoutineResultsTab section="reports" />}
        </>
      )}
    </AppShell>
  );
}
