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
  const secondaryTone = isGlass ? "text-white/75" : "text-slate-600";
  // Glass look: see-through fields with a soft white edge, gold focus ring.
  const fieldCls = isGlass
    ? "w-full rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm text-white shadow-inner shadow-black/10 outline-none transition placeholder:text-white/45 hover:border-white/40 focus:border-yellow-300/80 focus:bg-white/15 focus:ring-2 focus:ring-yellow-300/30 autofill:shadow-[inset_0_0_0_100px_rgba(255,255,255,0.12)] autofill:[-webkit-text-fill-color:white]"
    : inputCls;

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
          ? "p-0" // the popup is the glass card; no second box inside it
          : "border border-blue-100 bg-white p-8 shadow-xl shadow-blue-900/10",
      )}
    >
      <div className={cls("mb-6 grid grid-cols-2 gap-1 rounded-xl p-1", isGlass ? "border border-white/15 bg-white/10 backdrop-blur" : "bg-blue-50")}>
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
                ? isGlass
                  ? "bg-gradient-to-r from-yellow-300 to-amber-400 text-indigo-950 shadow-lg shadow-amber-500/30"
                  : "bg-blue-700 text-white shadow"
                : isGlass
                  ? "text-white/80 hover:bg-white/10 hover:text-white"
                  : "text-slate-600 hover:bg-white hover:text-blue-800",
            )}
          >
            {currentMode === "staff" ? "👨‍🏫 Staff Login" : "🛡️ Admin Login"}
          </button>
        ))}
      </div>

      <h2 className={cls("mb-1 font-bold", isGlass ? "text-2xl tracking-tight" : "text-xl", textTone)}>
        {isAdmin ? "Administrator sign in" : "Sign in to your account"}
      </h2>
      <p className={cls("mb-6 text-xs", secondaryTone)}>
        {isAdmin
          ? "Use your admin username and password."
          : "Use the check number and password given to you by the admin."}
      </p>

      {error && (
        <div className={cls("mb-4 rounded-xl px-4 py-3 text-sm font-semibold ring-1 ring-inset", isGlass ? "bg-rose-500/20 text-rose-50 ring-rose-300/40 backdrop-blur" : "bg-rose-50 text-rose-700 ring-rose-200")}>
          {error}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label htmlFor="login-username" className={cls("mb-1.5 block text-sm font-medium", isGlass ? "text-white/90" : "text-slate-700")}>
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
            className={fieldCls}
          />
        </div>
        <div>
          <label htmlFor="login-password" className={cls("mb-1.5 block text-sm font-medium", isGlass ? "text-white/90" : "text-slate-700")}>
            Password
          </label>
          <div className={isGlass ? "[&_button]:text-white/70 [&_button:hover]:bg-white/15 [&_button:hover]:text-white" : undefined}>
            <PasswordInput
              value={password}
              onChange={setPassword}
              placeholder="••••••••"
              autoComplete="current-password"
              className={fieldCls}
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className={cls(
          "mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-70",
          isGlass
            ? "bg-gradient-to-r from-yellow-300 via-amber-300 to-yellow-400 py-3 font-extrabold text-indigo-950 shadow-lg shadow-amber-400/30 hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:scale-[0.99]"
            : "bg-blue-700 py-2.5 text-white shadow-sm hover:bg-blue-800",
        )}
      >
        {loading ? (
          <>
            <Spinner size={16} className={isGlass ? "text-indigo-950" : "text-white"} /> Signing in...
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
