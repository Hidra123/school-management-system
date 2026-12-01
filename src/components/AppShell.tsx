"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import Sidebar from "@/components/Sidebar";
import { Loader } from "@/components/ui";
import Link from "next/link";
import { ACADEMIC_SECTIONS } from "@/lib/academicNavigation";
import { cls } from "@/lib/utils";

const PASSWORD_PAGE = "/profile";

export default function AppShell({ children, permission }: { children: ReactNode; permission?: string }) {
  const { user, loading, hasPerm } = useAuth();
  const pathname = usePathname();
  const academicSection =
    user?.role === "member" && user.staffRole === "academic_master"
      ? ACADEMIC_SECTIONS.find((section) =>
          section.items.some(
            (item) =>
              pathname === item.href || pathname.startsWith(`${item.href}/`),
          ),
        )
      : undefined;

  // Members who still use the default password must change it before doing anything else.
  const forcePasswordChange = !!user && user.role === "member" && user.mustChangePassword;
  const mustRedirect = forcePasswordChange && pathname !== PASSWORD_PAGE;

  useEffect(() => {
    if (!loading && !user) {
      // Visitors who are not signed in and open the home page see the Welcome page first.
      window.location.href = pathname === "/" ? "/welcome" : "/login";
    }
  }, [loading, user, pathname]);

  useEffect(() => {
    if (!loading && mustRedirect) {
      window.location.href = PASSWORD_PAGE;
    }
  }, [loading, mustRedirect]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader label="Loading..." />
      </div>
    );
  }

  if (!user) return null;

  if (mustRedirect) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader label="Redirecting to password change..." />
      </div>
    );
  }

  if (permission && !hasPerm(permission)) {
    return (
      <>
        <Sidebar />
        <div className="lg:pl-64">
          <main className="w-full px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-20 text-center">
              <div className="text-5xl">🔒</div>
              <h2 className="mt-4 text-xl font-bold text-slate-800">Access Denied</h2>
              <p className="mt-2 max-w-md text-sm text-slate-500">
                You do not have permission to access this page. Contact your admin to request access.
              </p>
            </div>
          </main>
        </div>
      </>
    );
  }

  return (
    <>
      <Sidebar locked={forcePasswordChange} />
      <div className="lg:pl-64">
        <main className="w-full px-4 py-4 sm:px-6 lg:px-6 lg:py-6">
          {academicSection && (
            <nav
              aria-label={`${academicSection.label} navigation`}
              className="mb-5 -mx-4 overflow-x-auto border-b border-slate-200 px-4 sm:mx-0 sm:px-0"
            >
              <div className="flex min-w-max gap-1">
                {academicSection.items.map((item) => {
                  const active =
                    pathname === item.href ||
                    (item.href !== "/grades" &&
                      pathname.startsWith(`${item.href}/`));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cls(
                        "inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors",
                        active
                          ? "border-indigo-700 text-indigo-800"
                          : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800",
                      )}
                    >
                      <span>{item.icon}</span>
                      <span>{item.label}</span>
                      {"tag" in item && item.tag && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-700">
                          {item.tag}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </nav>
          )}
          {children}
        </main>
      </div>
    </>
  );
}
