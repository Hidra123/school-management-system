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
        "transition-transform duration-200 text-indigo-300 group-hover:text-white",
        open ? "rotate-90 text-amber-300" : "rotate-0",
      )}
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

// Logout icon (door with arrow), shared by the desktop footer and the mobile header
function LogoutIcon({ size = 17 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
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
                ? "border-white/15 bg-white/10 shadow-sm"
                : "border-transparent bg-transparent hover:border-white/10 hover:bg-white/5",
            )}
          >
            {/* Accordion header button */}
            <button
              type="button"
              onClick={() => toggleGroup(group)}
              className={cls(
                "group flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left text-xs font-bold transition rounded-xl select-none border-b border-white/10",
                hasActiveChild
                  ? "text-white"
                  : "text-indigo-200 hover:text-white",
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
                      ? "bg-amber-400 text-indigo-950"
                      : "bg-white/10 text-indigo-200 group-hover:text-white",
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
                          ? "bg-gradient-to-r from-indigo-500 to-violet-500 text-white font-bold shadow-lg shadow-black/25 ring-1 ring-white/20"
                          : "text-indigo-100 hover:bg-white/10 hover:text-white",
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
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-300 shadow-sm" />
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
          ? "bg-gradient-to-r from-indigo-500 to-violet-500 font-bold text-white shadow-lg shadow-black/25 ring-1 ring-white/20"
          : "text-indigo-100 hover:bg-white/10 hover:text-white",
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
      <div className="mt-3 border-t border-white/10 pt-3">{renderItem(profile)}</div>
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
      <header className="sticky top-0 z-40 border-b-2 border-white/10 bg-[linear-gradient(180deg,#171b4d_0%,#241a5c_55%,#2d1b69_100%)] text-white shadow-md backdrop-blur lg:hidden">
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
            aria-label="Logout"
            className="flex items-center gap-1.5 rounded-full bg-gradient-to-br from-rose-500 to-red-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-lg shadow-red-950/40 ring-1 ring-white/25 transition hover:from-rose-400 hover:to-red-500 active:scale-95"
          >
            <LogoutIcon size={14} />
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
                    ? "bg-amber-400 text-indigo-950 shadow-sm"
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
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 flex-col border-r border-white/10 bg-[linear-gradient(180deg,#171b4d_0%,#241a5c_55%,#2d1b69_100%)] shadow-[4px_0_30px_rgba(23,27,77,0.35)] lg:flex">
        {/* Brand Header */}
        <div className="border-b border-white/10 px-5 pb-4 pt-6">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-400 via-violet-500 to-purple-600 text-xl text-white shadow-lg shadow-black/30 ring-1 ring-white/25">
              🎓
            </div>
            <div className="leading-tight min-w-0">
              <p className="flex items-center gap-1.5 truncate text-base font-black tracking-tight text-white">
                <span>{isAcademicMaster ? "Academic Panel" : "TSC-smstz"}</span>
              </p>
              <p className="truncate text-[11px] font-bold text-indigo-200">
                {isAcademicMaster ? (schoolName ? `School SMS · ${schoolName}` : "School SMS") : roleLabel}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between px-1">
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              System Online
            </span>
            <span className="text-[10px] font-mono text-indigo-300 font-bold uppercase">
              v2.0
            </span>
          </div>
        </div>

        {/* Collapsible Accordion Navigation */}
        <nav className="flex flex-1 flex-col overflow-y-auto px-3 py-3 scrollbar-thin scrollbar-thumb-white/20">
          {isAcademicMaster && !isAdmin && !locked ? (
            <AcademicNav pathname={pathname} />
          ) : (
            <AccordionNav links={links} pathname={pathname} />
          )}
        </nav>

        {/* User Card & Logout Footer */}
        <div className="border-t border-white/10 bg-black/20 px-4 py-3.5">
          {user && (
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-700 text-xs font-black text-white shadow-sm ring-1 ring-white/25">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-black tracking-tight text-white">
                  {user.name}
                </p>
                <p className="truncate text-[10px] font-bold text-indigo-200">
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
                aria-label="Logout"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-lg shadow-red-950/40 ring-1 ring-white/25 transition hover:-translate-y-0.5 hover:from-rose-400 hover:to-red-500 hover:shadow-red-900/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200 active:translate-y-0 active:scale-95"
              >
                <LogoutIcon size={18} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
