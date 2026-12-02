"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeAcademicTab, findAcademicSection } from "@/lib/academicNav";
import { cls } from "@/lib/utils";

/** Horizontal sub-navigation shown above Academic pages (sections 1–4). */
export default function AcademicTabs() {
  const pathname = usePathname();
  const section = findAcademicSection(pathname);
  // A section with a single page (e.g. Exam Logistics) has its own tabs inside the page: no bar needed.
  if (!section || section.tabs.length < 2) return null;
  const activeHref = activeAcademicTab(section, pathname);

  return (
    <nav
      aria-label={`${section.label} sections`}
      className="mb-5 -mx-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <ul className="flex min-w-max items-center gap-1">
        {section.tabs.map((t) => {
          const active = t.href === activeHref;
          return (
            <li key={t.href} className="shrink-0">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cls(
                  "flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition",
                  active
                    ? "bg-gradient-to-r from-indigo-700 to-violet-700 text-white shadow-md shadow-blue-900/15"
                    : "text-slate-600 hover:bg-blue-50 hover:text-blue-800",
                )}
              >
                <span className="text-sm">{t.icon}</span>
                <span>{t.label}</span>
                {t.tag && (
                  <span
                    className={cls(
                      "rounded-md border px-1.5 text-[9px] font-black uppercase",
                      active
                        ? "border-white/40 bg-white/20 text-white"
                        : "border-amber-500/30 bg-amber-500/20 text-amber-600",
                    )}
                  >
                    {t.tag}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
