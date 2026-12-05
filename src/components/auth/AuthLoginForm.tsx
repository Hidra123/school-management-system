"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { PasswordInput } from "@/components/ChangePasswordForm";
import { Spinner, inputCls } from "@/components/ui";
import { cls } from "@/lib/utils";

type Mode = "staff" | "admin";

/* ---------- Small inline icons (no external icon library needed) ---------- */
type IconProps = { className?: string };
const svgBase = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function UserIcon({ className }: IconProps) {
  return (
    <svg {...svgBase} className={className}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-1a6 6 0 016-6h4a6 6 0 016 6v1" />
    </svg>
  );
}
function UsersIcon({ className }: IconProps) {
  return (
    <svg {...svgBase} className={className}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20v-.5A5.5 5.5 0 018 14h2a5.5 5.5 0 015.5 5.5v.5" />
      <path d="M16 4.6a3.5 3.5 0 010 6.8M18.5 14.4A5.5 5.5 0 0121.5 19.5v.5" />
    </svg>
  );
}
function ShieldCheckIcon({ className }: IconProps) {
  return (
    <svg {...svgBase} className={className}>
      <path d="M12 3l8 3v6c0 4.5-3.2 8.2-8 9.5C7.2 20.2 4 16.5 4 12V6l8-3z" />
      <path d="M8.5 12.2l2.5 2.5 4.5-5" />
    </svg>
  );
}
function IdCardIcon({ className }: IconProps) {
  return (
    <svg {...svgBase} className={className}>
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <circle cx="8.5" cy="11" r="2" />
      <path d="M5.5 16c.4-1.4 1.6-2 3-2s2.6.6 3 2M14.5 10h4M14.5 14h3" />
    </svg>
  );
}
function LockIcon({ className }: IconProps) {
  return (
    <svg {...svgBase} className={className}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 018 0v2.5" />
      <path d="M12 14.5v2.5" />
    </svg>
  );
}
function SignInIcon({ className }: IconProps) {
  return (
    <svg {...svgBase} className={className}>
      <path d="M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4M10 16l4-4-4-4M14 12H3" />
    </svg>
  );
}
function InfoIcon({ className }: IconProps) {
  return (
    <svg {...svgBase} className={className}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 11v5.5M12 7.5v.01" />
    </svg>
  );
}

/** Glass look tokens (midnight blue + cyan / purple neon). */
const glassField =
  "w-full rounded-2xl border border-[#00E5FF]/55 bg-[#0B2350]/55 py-3.5 pl-12 pr-4 text-base text-white " +
  "shadow-[inset_0_2px_10px_rgba(0,0,0,0.35),0_0_14px_rgba(0,229,255,0.16)] outline-none backdrop-blur-md " +
  "transition-all duration-300 placeholder:text-[#C8D8F5]/55 hover:border-[#00E5FF]/80 " +
  "focus:border-[#00E5FF] focus:bg-[#0B2350]/75 focus:shadow-[inset_0_2px_10px_rgba(0,0,0,0.35),0_0_0_3px_rgba(0,229,255,0.22),0_0_26px_rgba(0,229,255,0.45)] " +
  "autofill:shadow-[inset_0_0_0_100px_rgba(11,35,80,0.95)] autofill:[-webkit-text-fill-color:white]";

function GlassFieldWrap({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-[#00E5FF] drop-shadow-[0_0_6px_rgba(0,229,255,0.7)]">
        {icon}
      </span>
      {children}
    </div>
  );
}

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
  const secondaryTone = isGlass ? "text-[#C8D8F5]" : "text-slate-600";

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

  const heading = (
    <>
      <h2 className={cls("font-bold", isGlass ? "text-2xl leading-tight tracking-tight" : "mb-1 text-xl", textTone)}>
        {isAdmin ? "Administrator sign in" : "Sign in to your account"}
      </h2>
      <p className={cls(isGlass ? "mt-1 text-[13px] leading-snug" : "mb-6 text-xs", secondaryTone)}>
        {isAdmin
          ? "Use your admin username and password."
          : "Use the check number and password given to you by the admin."}
      </p>
    </>
  );

  const labelCls = isGlass
    ? "mb-2 flex items-center gap-2 text-sm font-semibold text-white"
    : "mb-1.5 block text-sm font-medium text-slate-700";

  return (
    <form
      onSubmit={handleSubmit}
      className={cls(
        "rounded-2xl",
        isGlass
          ? "p-0" // the popup itself is the glass panel; no second box inside it
          : "border border-blue-100 bg-white p-8 shadow-xl shadow-blue-900/10",
      )}
    >
      <div
        className={cls(
          "mb-6 grid grid-cols-2 gap-1 rounded-2xl p-1",
          isGlass ? "border border-[#9B35FF]/40 bg-[#102B55]/45 backdrop-blur-md" : "rounded-xl bg-blue-50",
        )}
      >
        {(["staff", "admin"] as Mode[]).map((currentMode) => (
          <button
            key={currentMode}
            type="button"
            onClick={() => {
              setMode(currentMode);
              setError(null);
            }}
            className={cls(
              "text-sm font-bold",
              isGlass
                ? "flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 transition-all duration-300"
                : "rounded-lg px-3 py-2 transition",
              mode === currentMode
                ? isGlass
                  ? "bg-gradient-to-r from-[#9B35FF] via-[#168BFF] to-[#00E5FF] text-white shadow-[0_0_20px_rgba(22,139,255,0.5)]"
                  : "bg-blue-700 text-white shadow"
                : isGlass
                  ? "text-[#C8D8F5] hover:bg-white/10 hover:text-white"
                  : "text-slate-600 hover:bg-white hover:text-blue-800",
            )}
          >
            {isGlass ? (
              <>
                {currentMode === "staff" ? <UsersIcon className="h-[18px] w-[18px]" /> : <ShieldCheckIcon className="h-[18px] w-[18px]" />}
                {currentMode === "staff" ? "Staff Login" : "Admin Login"}
              </>
            ) : currentMode === "staff" ? (
              "👨‍🏫 Staff Login"
            ) : (
              "🛡️ Admin Login"
            )}
          </button>
        ))}
      </div>

      {isGlass ? (
        <div className="mb-6 flex items-start gap-3.5">
          <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF] shadow-[0_0_14px_rgba(0,229,255,0.25)]">
            <UserIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">{heading}</div>
        </div>
      ) : (
        heading
      )}

      {error && (
        <div
          className={cls(
            "mb-4 rounded-xl px-4 py-3 text-sm font-semibold ring-1 ring-inset",
            isGlass ? "bg-rose-500/20 text-rose-50 ring-rose-300/40 backdrop-blur" : "bg-rose-50 text-rose-700 ring-rose-200",
          )}
        >
          {error}
        </div>
      )}

      <div className={isGlass ? "space-y-5" : "space-y-4"}>
        <div>
          <label htmlFor="login-username" className={labelCls}>
            {isGlass && (isAdmin ? <UserIcon className="h-[18px] w-[18px] text-[#00E5FF]" /> : <IdCardIcon className="h-[18px] w-[18px] text-[#00E5FF]" />)}
            {idLabel}
          </label>
          {isGlass ? (
            <GlassFieldWrap icon={<UserIcon className="h-5 w-5" />}>
              <input
                id="login-username"
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder={isAdmin ? "Enter your username" : "Enter your check number"}
                required
                autoComplete="username"
                className={glassField}
              />
            </GlassFieldWrap>
          ) : (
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
          )}
        </div>
        <div>
          <label htmlFor="login-password" className={labelCls}>
            {isGlass && <LockIcon className="h-[18px] w-[18px] text-[#00E5FF]" />}
            Password
          </label>
          {isGlass ? (
            <GlassFieldWrap icon={<LockIcon className="h-5 w-5" />}>
              <div className="[&_button]:text-[#C8D8F5] [&_button:hover]:bg-white/10 [&_button:hover]:text-white">
                <PasswordInput
                  value={password}
                  onChange={setPassword}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className={glassField}
                />
              </div>
            </GlassFieldWrap>
          ) : (
            <PasswordInput
              value={password}
              onChange={setPassword}
              placeholder="••••••••"
              autoComplete="current-password"
            />
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className={cls(
          "mt-6 inline-flex w-full items-center justify-center gap-2.5 rounded-2xl px-4 text-sm font-semibold text-white transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-70",
          isGlass
            ? "bg-gradient-to-r from-[#9B35FF] via-[#168BFF] to-[#00E5FF] py-3.5 text-base font-extrabold shadow-[0_0_24px_rgba(22,139,255,0.5)] ring-1 ring-white/25 hover:-translate-y-0.5 hover:shadow-[0_0_34px_rgba(0,229,255,0.6)] hover:brightness-110 active:translate-y-0 active:scale-[0.99] disabled:hover:translate-y-0 disabled:hover:brightness-100"
            : "bg-blue-700 py-2.5 shadow-sm hover:bg-blue-800",
        )}
      >
        {loading ? (
          <>
            <Spinner size={isGlass ? 20 : 16} className="text-white" /> Signing in...
          </>
        ) : (
          <>
            {isGlass && <SignInIcon className="h-5 w-5" />}
            Sign In
          </>
        )}
      </button>

      {!isAdmin && (
        <>
          {isGlass && (
            <div className="mt-6 flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#00E5FF]/50" />
              <ShieldCheckIcon className="h-5 w-5 text-[#00E5FF] drop-shadow-[0_0_6px_rgba(0,229,255,0.7)]" />
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#9B35FF]/60" />
            </div>
          )}
          <p
            className={cls(
              isGlass ? "mt-3 flex items-start justify-center gap-2 text-xs leading-relaxed" : "mt-4 text-center text-[11px]",
              secondaryTone,
            )}
          >
            {isGlass && <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#00E5FF]" />}
            <span className={isGlass ? "text-left sm:text-center" : undefined}>
              First time? Sign in with the default password and you will be asked to set your own.
            </span>
          </p>
        </>
      )}
    </form>
  );
}
