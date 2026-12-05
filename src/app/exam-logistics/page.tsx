"use client";

import { useState } from "react";
import AppShell from "@/components/AppShell";
import AnswerBookletTab from "@/components/exam-logistics/AnswerBookletTab";
import CalTab from "@/components/exam-logistics/CalTab";
import ExamNumbersTab from "@/components/exam-logistics/ExamNumbersTab";
import IsalTab from "@/components/exam-logistics/IsalTab";
import SittingPlanTab from "@/components/exam-logistics/SittingPlanTab";
import StudentIdCardsTab from "@/components/exam-logistics/StudentIdCardsTab";
import { BrandPageHeader, Card } from "@/components/ui";
import { cls } from "@/lib/utils";

type TabKey = "idcards" | "examno" | "booklet" | "sitting" | "isal" | "cal";

const TABS: { key: TabKey; label: string; icon: string; blurb: string }[] = [
  { key: "idcards", label: "Student ID Cards", icon: "🪪", blurb: "Print student ID cards (8 per A4 page) by class or selected students." },
  { key: "examno", label: "Examination Numbers", icon: "🔢", blurb: "Generate unique candidate numbers for a class and examination." },
  { key: "booklet", label: "Answer Booklet", icon: "📘", blurb: "Print the front page of the examination answer booklet." },
  { key: "sitting", label: "Sitting Plan", icon: "🪑", blurb: "Arrange candidates in exam rooms so classmates do not sit together." },
  { key: "isal", label: "ISAL", icon: "📝", blurb: "Individual subject attendance list per subject for each examination." },
  { key: "cal", label: "CAL", icon: "📋", blurb: "Class attendance list for each examination." },
];

export default function ExamLogisticsPage() {
  const [tab, setTab] = useState<TabKey>("idcards");

  return (
    <AppShell permission="examlogistics.manage">
      <BrandPageHeader
        icon="🗂️"
        title="Exam Logistics & Cards"
        subtitle="ID cards, examination numbers, attendance lists, answer booklets and sitting plans"
      />

      <div className="mb-5 -mx-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex min-w-max items-center gap-2 px-1 py-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              aria-current={tab === t.key ? "page" : undefined}
              className={cls(
                "inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-brand px-4 py-2.5 text-sm font-extrabold transition",
                tab === t.key
                  ? "bg-brand-gradient-button text-white shadow-brand-button"
                  : "border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 hover:text-brand-navy",
              )}
            >
              <span>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <Card>
        {tab === "idcards" ? (
          <StudentIdCardsTab />
        ) : tab === "examno" ? (
          <ExamNumbersTab />
        ) : tab === "sitting" ? (
          <SittingPlanTab />
        ) : tab === "isal" ? (
          <IsalTab />
        ) : tab === "cal" ? (
          <CalTab />
        ) : (
          <AnswerBookletTab />
        )}
      </Card>
    </AppShell>
  );
}
