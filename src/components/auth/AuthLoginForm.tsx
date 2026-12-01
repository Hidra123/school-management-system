"use client";

import { useState, type FormEvent } from "react";
import { PasswordInput } from "@/components/ChangePasswordForm";
import { Spinner, inputCls } from "@/components/ui";
import { cls } from "@/lib/utils";

type Mode = "staff" | "admin";

export default function AuthLoginForm({ appearance = "standard" }: { appearance?: "standard" | "glass" }) {
  const [mode, setMode] = useState<Mode>("staff");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const isGlass = appearance === "glass";
  const isAdmin = mode === "admin";
  const idLabel = isAdmin ? "Username" : "Check Number";
  const textTone = isGlass ? "text-white" : "text-slate-900";
  const secondaryTone = isGlass ? "text-blue-100" : "text-slate-600";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await response.json()) as {
        error?: string;
        role?: string;
        mustChangePassword?: boolean;
      };
      if (!response.ok) {
        setError(data.error || "Login failed.");
        return;
      }
      if (data.role === "admin") {
        window.location.href = "/admin";
      } else if (data.mustChangePassword) {
        window.location.href = "/profile";
      } else {
        window.location.href = "/";
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={cls(
        "rounded-2xl",
        isGlass
          ? "border border-white/25 bg-white/10 p-6 shadow-2xl backdrop-blur-2xl sm:p-8"
          : "border border-blue-100 bg-white p-8 shadow-xl shadow-blue-900/10",
      )}
    >
      <div className={cls("mb-6 grid grid-cols-2 gap-1 rounded-xl p-1", isGlass ? "bg-black/20" : "bg-blue-50")}>
        {(["staff", "admin"] as Mode[]).map((currentMode) => (
          <button
            key={currentMode}
            type="button"
            onClick={() => {
              setMode(currentMode);
              setError(null);
            }}
            className={cls(
              "rounded-lg px-3 py-2 text-sm font-bold transition",
              mode === currentMode
                ? "bg-blue-700 text-white shadow"
                : isGlass
                  ? "text-blue-100 hover:bg-white/10 hover:text-white"
                  : "text-slate-600 hover:bg-white hover:text-blue-800",
            )}
          >
            {currentMode === "staff" ? "👨‍🏫 Staff Login" : "🛡️ Admin Login"}
          </button>
        ))}
      </div>

      <h2 className={cls("mb-1 text-xl font-bold", textTone)}>
        {isAdmin ? "Administrator sign in" : "Sign in to your account"}
      </h2>
      <p className={cls("mb-6 text-xs", secondaryTone)}>
        {isAdmin
          ? "Use your admin username and password."
          : "Use the check number and password given to you by the admin."}
      </p>

      {error && (
        <div className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
          {error}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label htmlFor="login-username" className={cls("mb-1.5 block text-sm font-medium", isGlass ? "text-white" : "text-slate-700")}>
            {idLabel}
          </label>
          <input
            id="login-username"
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder={isAdmin ? "Enter your username" : "Enter your check number"}
            required
            autoComplete="username"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="login-password" className={cls("mb-1.5 block text-sm font-medium", isGlass ? "text-white" : "text-slate-700")}>
            Password
          </label>
          <PasswordInput
            value={password}
            onChange={setPassword}
            placeholder="••••••••"
            autoComplete="current-password"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {loading ? (
          <>
            <Spinner size={16} className="text-white" /> Signing in...
          </>
        ) : (
          "Sign In"
        )}
      </button>

      {!isAdmin && (
        <p className={cls("mt-4 text-center text-[11px]", secondaryTone)}>
          First time? Sign in with the default password and you will be asked to set your own.
        </p>
      )}
    </form>
  );
}
