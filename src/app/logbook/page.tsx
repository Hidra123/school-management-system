"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { SubjectLogbook, type LogbookContext } from "@/components/SubjectLogbook";
import { EmptyState, Loader, PageHeader } from "@/components/ui";

export default function SubjectLogBookPage() {
  const [data, setData] = useState<LogbookContext | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/logbook/context")
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (!r.ok) throw new Error(body?.error || "Imeshindwa kupakia taarifa.");
        return body as LogbookContext;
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
    <AppShell permission="logbook.view">
      <div className="space-y-4">
        <PageHeader
          icon="📓"
          title="Subject Log Book"
          subtitle="Record the topics you taught from the TIE list and print your logbook (A4 landscape)"
        />

        {loading && <Loader label="Inapakia..." />}

        {!loading && error && <EmptyState icon="⚠️" title="Hitilafu" message={error} />}

        {!loading && !error && data && <SubjectLogbook ctx={data} />}
      </div>
    </AppShell>
  );
}
