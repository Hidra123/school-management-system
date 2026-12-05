"use client";

import { useEffect } from "react";
import { useFetch } from "@/lib/utils";
import { useAuth } from "@/components/AuthProvider";
import AuthLoginForm from "@/components/auth/AuthLoginForm";

export default function LoginPage() {
  const { user, loading: authLoading } = useAuth();
  const brandFetch = useFetch<{ schoolName: string }>("/api/school-brand");

  useEffect(() => {
    if (!authLoading && user) {
      window.location.href = user.role === "admin" ? "/admin" : user.mustChangePassword ? "/profile" : "/";
    }
  }, [authLoading, user]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 via-white to-blue-100 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-700 text-3xl text-white shadow-lg shadow-blue-900/15">
            🎓
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">TanzaniaSchoolCloud-TSC</h1>
          <p className="mt-1 text-sm text-slate-500">School Management System</p>
          {brandFetch.data?.schoolName && (
            <p className="mt-1 text-xs font-bold uppercase tracking-wide text-slate-400">{brandFetch.data.schoolName}</p>
          )}
        </div>

        <AuthLoginForm />
      </div>
    </div>
  );
}
