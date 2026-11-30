"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { LessonPlan } from "@/components/LessonPlan";
import { EmptyState, Loader, PageHeader } from "@/components/ui";

type LessonPlanContext = {
  teacherName: string;
  schoolName: string;
  districtName: string;
  schoolLogo: string;
  schoolLogoRight?: string;
  assignments: { cls: string; sub: string }[];
  counts: Record<string, { regB: number; regG: number }>;
};

export default function LessonPlansPage() {
  const [data, setData] = useState<LessonPlanContext | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/lesson-plan/context")
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (!r.ok) throw new Error(body?.error || "Imeshindwa kupakia taarifa.");
        return body as LessonPlanContext;
      })
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : "Imeshindwa kupakia taarifa.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell permission="lessonplan.view">
      <div className="space-y-4">
        <PageHeader
          icon="📖"
          title="Lesson Plans"
          subtitle="Prepare and print your lesson plan (A4, one page)"
        />

        {loading && <Loader label="Inapakia..." />}

        {!loading && error && (
          <EmptyState icon="⚠️" title="Hitilafu" message={error} />
        )}

        {!loading && !error && data && (
          <LessonPlan
            teacherName={data.teacherName}
            assignments={data.assignments}
            schoolName={data.schoolName}
            districtName={data.districtName}
            schoolLogo={data.schoolLogo}
            schoolLogoRight={data.schoolLogoRight}
            registeredCounts={data.counts}
          />
        )}
      </div>
    </AppShell>
  );
}
