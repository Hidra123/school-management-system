"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { ADMIN_SIDEBAR, MEMBER_SIDEBAR, staffRoleLabel } from "@/lib/permissions";
import { memberNavFor } from "@/lib/memberNav";
import { cls, useFetch } from "@/lib/utils";
import {
  ACADEMIC_MESSAGES,
  ACADEMIC_PROFILE,
  ACADEMIC_SECTIONS,
  findAcademicSection,
} from "@/lib/academicNav";

type SidebarLink = {
  href: string;
  label: string;
  icon: string;
  group: string;
  badge?: string;
  tag?: string;
};

// Chevron SVG icon with smooth rotation transition
function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cls(
        "transition-transform duration-200 text-slate-400 group-hover:text-blue-700",
        open ? "rotate-90 text-indigo-400" : "rotate-0",
      )}
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

// Group definitions with clean icons and colors
const GROUP_CONFIG: Record<
  string,
  { icon: string; defaultOpen?: boolean; accentBg?: string; dotColor?: string }
> = {
  "HOME BASE": { icon: "🏠", defaultOpen: true, accentBg: "from-blue-500/20 to-indigo-500/10", dotColor: "bg-blue-400" },
  "MY CLASSROOM": { icon: "🏫", defaultOpen: true, accentBg: "from-amber-500/20 to-orange-500/10", dotColor: "bg-amber-400" },
  "MY TEACHING": { icon: "👨‍🏫", defaultOpen: true, accentBg: "from-amber-500/20 to-orange-500/10", dotColor: "bg-amber-400" },
  "DAILY ROUTINE": { icon: "🗓️", defaultOpen: true, accentBg: "from-emerald-500/20 to-teal-500/10", dotColor: "bg-emerald-400" },
  "TEACHING & DUTIES": { icon: "📖", defaultOpen: true, accentBg: "from-sky-500/20 to-blue-500/10", dotColor: "bg-sky-400" },
  MAIN: { icon: "⚡", defaultOpen: true, accentBg: "from-blue-500/20 to-indigo-500/10", dotColor: "bg-blue-400" },
  "STUDENT MANAGEMENT": { icon: "👨‍🎓", defaultOpen: true, accentBg: "from-indigo-500/20 to-violet-500/10", dotColor: "bg-indigo-400" },
  "YEAR MANAGEMENT": { icon: "➔", defaultOpen: false, accentBg: "from-violet-500/20 to-purple-500/10", dotColor: "bg-violet-400" },
  "STAFF MANAGEMENT": { icon: "👥", defaultOpen: true, accentBg: "from-purple-500/20 to-pink-500/10", dotColor: "bg-purple-400" },
  ACADEMIC: { icon: "📚", defaultOpen: true, accentBg: "from-sky-500/20 to-blue-500/10", dotColor: "bg-sky-400" },
  MONITORING: { icon: "📈", defaultOpen: false, accentBg: "from-emerald-500/20 to-teal-500/10", dotColor: "bg-emerald-400" },
  "MY CLASS": { icon: "🏫", defaultOpen: false, accentBg: "from-amber-500/20 to-orange-500/10", dotColor: "bg-amber-400" },
  REPORTS: { icon: "📊", defaultOpen: false, accentBg: "from-teal-500/20 to-emerald-500/10", dotColor: "bg-teal-400" },
  FINANCE: { icon: "💰", defaultOpen: false, accentBg: "from-emerald-500/20 to-green-500/10", dotColor: "bg-emerald-400" },
  PARENTS: { icon: "👪", defaultOpen: false, accentBg: "from-rose-500/20 to-red-500/10", dotColor: "bg-rose-400" },
  COMMUNICATION: { icon: "💬", defaultOpen: false, accentBg: "from-cyan-500/20 to-blue-500/10", dotColor: "bg-cyan-400" },
  ADMINISTRATION: { icon: "⚙️", defaultOpen: false, accentBg: "from-slate-500/20 to-zinc-500/10", dotColor: "bg-slate-400" },
  ACCOUNT: { icon: "🔑", defaultOpen: false, accentBg: "from-amber-500/20 to-yellow-500/10", dotColor: "bg-amber-400" },
};

function AccordionNav({ links, pathname }: { links: SidebarLink[]; pathname: string }) {
  // Group links by their group name
  const grouped = useMemo(() => {
    const map: Record<string, SidebarLink[]> = {};
    for (const l of links) {
      if (!map[l.group]) map[l.group] = [];
      map[l.group].push(l);
    }
    return map;
  }, [links]);

  // Track accordion open/collapsed state per group
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const [group, items] of Object.entries(grouped)) {
      // Always open if current active page is inside this group, or if group defaults to open
      const hasActive = items.some(
        (l) => pathname === l.href || (l.href !== "/" && l.href !== "/admin" && pathname.startsWith(l.href)),
      );
      const conf = GROUP_CONFIG[group];
      initial[group] = hasActive || (conf?.defaultOpen ?? true);
    }
    return initial;
  });

  // Automatically expand group when navigating to a child page
  useEffect(() => {
    for (const [group, items] of Object.entries(grouped)) {
      const hasActive = items.some(
        (l) => pathname === l.href || (l.href !== "/" && l.href !== "/admin" && pathname.startsWith(l.href)),
      );
      if (hasActive) {
        setOpenGroups((prev) => ({ ...prev, [group]: true }));
      }
    }
  }, [pathname, grouped]);

  function toggleGroup(group: string) {
    setOpenGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  }

  return (
    <div className="space-y-2">
      {Object.entries(grouped).map(([group, items]) => {
        const isOpen = openGroups[group] ?? false;
        const conf = GROUP_CONFIG[group];
        const hasActiveChild = items.some(
          (l) => pathname === l.href || (l.href !== "/" && l.href !== "/admin" && pathname.startsWith(l.href)),
        );

        return (
          <div
            key={group}
            className={cls(
              "rounded-2xl transition-all duration-200 border",
              hasActiveChild
                ? "border-blue-100 bg-blue-50/70 shadow-sm"
                : "border-transparent bg-transparent hover:border-slate-200 hover:bg-white",
            )}
          >
            {/* Accordion header button */}
            <button
              type="button"
              onClick={() => toggleGroup(group)}
              className={cls(
                "group flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left text-xs font-bold transition rounded-xl select-none border-b-2 border-blue-200",
                hasActiveChild
                  ? "text-blue-900"
                  : "text-slate-500 hover:text-slate-900",
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-sm opacity-90">{conf?.icon || "📁"}</span>
                <span className="truncate uppercase tracking-wider text-[11px] font-extrabold">
                  {group}
                </span>
                <span
                  className={cls(
                    "rounded-full px-1.5 py-0.2 text-[9.5px] font-extrabold",
                    hasActiveChild
                      ? "bg-blue-700 text-white"
                      : "bg-slate-100 text-slate-500 group-hover:text-slate-700",
                  )}
                >
                  {items.length}
                </span>
              </div>
              <ChevronIcon open={isOpen} />
            </button>

            {/* Collapsible submenu items with smooth layout */}
            {isOpen && (
              <div className="pb-2 pt-0.5 px-2 space-y-1">
                {items.map((l) => {
                  const active =
                    pathname === l.href ||
                    (l.href !== "/" && l.href !== "/admin" && pathname.startsWith(l.href));

                  return (
                    <Link
                      key={l.href}
                      href={l.href}
                      className={cls(
                        "group flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition relative pl-3.5",
                        active
                          ? "bg-gradient-to-r from-indigo-700 to-violet-700 text-white font-bold shadow-md shadow-blue-900/15"
                          : "text-slate-600 hover:bg-blue-50 hover:text-blue-800",
                      )}
                    >
                      <span
                        className={cls(
                          "text-sm transition-transform duration-150",
                          active ? "scale-110" : "opacity-80 group-hover:opacity-100 group-hover:scale-105",
                        )}
                      >
                        {l.icon}
                      </span>
                      <span className="flex-1 truncate">{l.label}</span>

                      {/* Tag for TIE upcoming modules */}
                      {l.tag && (
                        <span className="rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.2 text-[9px] font-black uppercase">
                          {l.tag}
                        </span>
                      )}

                      {l.badge && (
                        <span
                          className={cls(
                            "rounded-full px-1.5 py-0.2 text-[9.5px] font-black uppercase",
                            l.badge === "NEW"
                              ? "bg-emerald-500 text-white"
                              : "bg-rose-500 text-white",
                          )}
                        >
                          {l.badge}
                        </span>
                      )}

                      {active && (
                        <span className="h-1.5 w-1.5 rounded-full bg-white shadow-sm" />
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// Flat (non-collapsible) navigation used ONLY for the Academic role.
type FlatItem = { href: string; label: string; icon: string; active: boolean };

function AcademicNav({ pathname }: { pathname: string }) {
  const section = findAcademicSection(pathname);
  const main: FlatItem[] = [
    ...ACADEMIC_SECTIONS.map((s) => ({
      href: s.defaultHref,
      label: s.label,
      icon: s.icon,
      active: section?.key === s.key,
    })),
    { ...ACADEMIC_MESSAGES, active: pathname === "/messages" || pathname.startsWith("/messages/") },
  ];
  const profile: FlatItem = {
    ...ACADEMIC_PROFILE,
    active: pathname === "/profile" || pathname.startsWith("/profile/"),
  };

  const renderItem = (l: FlatItem) => (
    <Link
      key={l.label}
      href={l.href}
      aria-current={l.active ? "page" : undefined}
      className={cls(
        "group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition",
        l.active
          ? "bg-gradient-to-r from-indigo-700 to-violet-700 font-bold text-white shadow-md shadow-blue-900/15"
          : "text-slate-600 hover:bg-blue-50 hover:text-blue-800",
      )}
    >
      <span className="text-base">{l.icon}</span>
      <span className="flex-1 truncate">{l.label}</span>
    </Link>
  );

  return (
    <div className="flex flex-1 flex-col">
      <div className="space-y-1">{main.map(renderItem)}</div>
      <div className="flex-1" />
      <div className="mt-3 border-t border-slate-200 pt-3">{renderItem(profile)}</div>
    </div>
  );
}

export default function Sidebar({ locked = false }: { locked?: boolean }) {
  const pathname = usePathname();
  const { user, hasPerm, logout } = useAuth();
  const brandFetch = useFetch<{ schoolName: string }>("/api/school-brand");
  const schoolName = brandFetch.data?.schoolName ?? "";

  const isAdmin = user?.role === "admin";
  const isAcademicMaster = user?.staffRole === "academic_master";

  // Build navigation items
  const links: SidebarLink[] = locked
    ? [
        {
          href: "/profile",
          label: "Change Password",
          icon: "🔑",
          group: "ACCOUNT",
          badge: "REQUIRED",
        },
      ]
    : isAdmin
      ? ADMIN_SIDEBAR.map((l) => ({ ...l }))
      : (() => {
          const teacherNav = memberNavFor(user?.staffRole);
          if (!isAcademicMaster && teacherNav) {
            // Class Teacher / Subject Teacher: their own layout, filtered by permissions
            return teacherNav
              .filter((l) => l.perm === null || hasPerm(l.perm))
              .map((l) => ({ href: l.href, label: l.label, icon: l.icon, group: l.group }));
          }
          if (!isAcademicMaster) {
            // Other roles (old layout): Regular Teacher & Class Teacher: show their allowed permissions
            // plus Lesson Plans and Subject Log Book (marked with TIE badge for upcoming development)
            return MEMBER_SIDEBAR.filter(
              (l) =>
                hasPerm(l.perm) ||
                l.perm === "profile.edit" ||
                l.href === "/lesson-plans" ||
                l.href === "/logbook",
            ).map((l) => ({
              href: l.href,
              label: l.label,
              icon: l.icon,
              group: l.group,
            }));
          }

          // Academic role: 6 flat items (used for the mobile header strip)
          const academicLinks: SidebarLink[] = [
            ...ACADEMIC_SECTIONS.map((s) => ({
              href: s.defaultHref,
              label: s.label,
              icon: s.icon,
              group: "ACADEMIC",
            })),
            { ...ACADEMIC_MESSAGES, group: "ACADEMIC" },
            { ...ACADEMIC_PROFILE, group: "ACADEMIC" },
          ];

          return academicLinks;
        })();

  const roleLabel = isAdmin
    ? "Administrator Panel"
    : isAcademicMaster
      ? "Academic Panel"
      : "Teacher Panel";

  return (
    <>
      {/* Mobile Header */}
      <header className="sticky top-0 z-40 border-b-2 border-blue-300 bg-indigo-700 text-white shadow-md backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3 px-1">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-700 text-lg text-white shadow-md">
              🎓
            </div>
            <div className="leading-tight">
              <p className="text-base font-extrabold text-white">
                {isAcademicMaster ? "Academic Panel" : "TSC-smstz"}
              </p>
              <p className="text-[11px] font-medium text-blue-100">
                {isAcademicMaster ? schoolName || "School SMS" : roleLabel}
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/20 transition"
          >
            Logout
          </button>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2.5 scrollbar-none">
          {links.map((l) => {
            const sec = findAcademicSection(pathname);
            const active =
              isAcademicMaster && !locked
                ? (() => {
                    const s = ACADEMIC_SECTIONS.find((x) => x.defaultHref === l.href);
                    return s ? sec?.key === s.key : pathname === l.href || pathname.startsWith(l.href + "/");
                  })()
                : pathname === l.href ||
                  (l.href !== "/" && l.href !== "/admin" && pathname.startsWith(l.href));
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cls(
                  "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition",
                  active
                    ? "bg-blue-700 text-white shadow-sm"
                    : "bg-white/10 text-blue-50 hover:bg-white/20 hover:text-white",
                )}
              >
                <span>{l.icon}</span>
                <span>{l.label}</span>
                {l.tag && (
                  <span className="rounded bg-amber-500/20 text-amber-300 text-[9px] px-1 font-extrabold">
                    {l.tag}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Desktop Sidebar with Glassmorphism & Accordion Submenus */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r-2 border-blue-200 bg-white shadow-[4px_0_24px_rgba(31,65,130,0.06)] lg:flex">
        {/* Brand Header */}
        <div className="border-b-2 border-blue-200 px-5 pb-4 pt-6">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-700 to-purple-700 text-xl text-white shadow-lg shadow-blue-900/15 ring-1 ring-blue-100">
              🎓
            </div>
            <div className="leading-tight min-w-0">
              <p className="flex items-center gap-1.5 truncate text-base font-black tracking-tight text-blue-800">
                <span>{isAcademicMaster ? "Academic Panel" : "TSC-smstz"}</span>
              </p>
              <p className="truncate text-[11px] font-bold text-slate-500">
                {isAcademicMaster ? (schoolName ? `School SMS · ${schoolName}` : "School SMS") : roleLabel}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between px-1">
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              System Online
            </span>
            <span className="text-[10px] font-mono text-slate-500 font-bold uppercase">
              v2.0
            </span>
          </div>
        </div>

        {/* Collapsible Accordion Navigation */}
        <nav className="flex flex-1 flex-col overflow-y-auto px-3 py-3 scrollbar-thin scrollbar-thumb-slate-200">
          {isAcademicMaster && !isAdmin && !locked ? (
            <AcademicNav pathname={pathname} />
          ) : (
            <AccordionNav links={links} pathname={pathname} />
          )}
        </nav>

        {/* User Card & Logout Footer */}
        <div className="border-t-2 border-blue-200 bg-white px-4 py-3.5">
          {user && (
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-700 text-xs font-black text-white shadow-sm ring-1 ring-blue-100">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-black tracking-tight text-slate-900">
                  {user.name}
                </p>
                <p className="truncate text-[10px] font-bold text-slate-500">
                  {isAdmin
                    ? "🛡️ Administrator"
                    : isAcademicMaster
                      ? "📘 Academic Master"
                      : (staffRoleLabel(user.staffRole) ?? "👤 Staff")}
                </p>
              </div>
              <button
                onClick={logout}
                title="Logout of TSC-smstz"
                className="rounded-xl p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
                </svg>
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
