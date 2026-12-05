import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userPermissions, users } from "@/db/schema";
import { getDefaultPassword } from "./defaultPassword";
import type { PermissionKey } from "./permissions";

// Simple password hashing (no bcrypt needed — uses Web Crypto)
async function hashPassword(pw: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(pw + "shulehub_salt_2025");
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyPassword(pw: string, hashed: string): Promise<boolean> {
  const check = await hashPassword(pw);
  return check === hashed;
}

export async function createPasswordHash(pw: string): Promise<string> {
  return hashPassword(pw);
}

/**
 * Create a member login account (username = check number).
 * Password defaults to the default password set in System Settings and the member is forced
 * to change it on first login.
 */
export async function createMemberAccount(opts: {
  name: string;
  username: string;
  email?: string;
  password?: string;
  permissions?: string[];
  staffRole?: string;
}): Promise<{ id: number; username: string; rawPassword: string } | { error: string; status: number }> {
  const username = opts.username.trim();
  if (!username) return { error: "Username (Check Number) is required.", status: 400 };

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
  if (existing.length > 0) {
    return { error: `Username "${username}" is already taken. Choose a different check number.`, status: 409 };
  }

  const rawPassword = opts.password && opts.password.length >= 4 ? opts.password : await getDefaultPassword();
  const hash = await hashPassword(rawPassword);

  const [created] = await db
    .insert(users)
    .values({
      name: opts.name.trim(),
      username,
      email: opts.email?.trim() ?? "",
      password: hash,
      rawPassword,
      role: "member",
      active: true,
      mustChangePassword: true,
      staffRole: opts.staffRole ?? null,
    })
    .returning({ id: users.id, username: users.username, rawPassword: users.rawPassword });

  const perms = Array.from(new Set(opts.permissions ?? []));
  if (perms.length > 0) {
    await db.insert(userPermissions).values(perms.map((p) => ({ userId: created.id, permission: p })));
  }

  return created;
}

// Session: cookie = "<userId>.<HMAC-SHA256 signature>".
// The signature can only be made with SESSION_SECRET (set it in Vercel -> Environment Variables).
const SESSION_NAME = "shulehub_session";

/** The secret used to sign sessions. In production it must come from SESSION_SECRET. */
function getSessionSecret(): string | null {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  // Local development only. In production there is NO fallback: without a secret nobody can sign in.
  if (process.env.NODE_ENV !== "production") return "local-development-only-session-secret";
  return null;
}

function toBase64Url(bytes: ArrayBuffer): string {
  let bin = "";
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(val: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64Url(await crypto.subtle.sign("HMAC", key, enc.encode(val)));
}

/** Compare two strings without stopping at the first difference. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sign(val: string): Promise<string> {
  const secret = getSessionSecret();
  if (!secret) throw new Error("SESSION_SECRET is not configured on the server.");
  return `${val}.${await hmac(val, secret)}`;
}

async function unsign(signed: string): Promise<string | null> {
  const secret = getSessionSecret();
  if (!secret) return null;
  const idx = signed.lastIndexOf(".");
  if (idx < 0) return null;
  const val = signed.slice(0, idx);
  const sig = signed.slice(idx + 1);
  return safeEqual(sig, await hmac(val, secret)) ? val : null;
}

export async function createSession(userId: number): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_NAME, await sign(String(userId)), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_NAME);
}

export async function getSessionUserId(): Promise<number | null> {
  const jar = await cookies();
  const cookie = jar.get(SESSION_NAME);
  if (!cookie?.value) return null;
  const val = await unsign(cookie.value);
  if (!val || !/^\d+$/.test(val)) return null;
  return Number(val);
}

export type SessionUser = {
  id: number;
  name: string;
  username: string;
  role: "admin" | "member";
  mustChangePassword: boolean;
  permissions: string[];
  staffRole: string | null;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const userId = await getSessionUserId();
  if (!userId) return null;

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !user.active) return null;

  if (user.role === "admin") {
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      role: "admin",
      mustChangePassword: false,
      permissions: ["*"],
      staffRole: null,
    };
  }

  const perms = await db
    .select({ permission: userPermissions.permission })
    .from(userPermissions)
    .where(eq(userPermissions.userId, user.id));

  // Monitor Dashboards global lock: deny every member session when locked.
  const { systemLockState } = await import("@/lib/approvals");
  const lock = await systemLockState();
  if (lock.locked) return null;

  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: "member",
    mustChangePassword: user.mustChangePassword,
    permissions: perms.map((p) => p.permission),
    staffRole: user.staffRole,
  };
}

export function hasPermission(user: SessionUser | null, perm: PermissionKey): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  return user.permissions.includes(perm);
}

export function requireAuth(user: SessionUser | null): Response | null {
  if (!user) {
    return Response.json({ error: "Not authenticated." }, { status: 401 });
  }
  return null;
}

export function requirePermission(user: SessionUser | null, perm: PermissionKey): Response | null {
  const authErr = requireAuth(user);
  if (authErr) return authErr;
  if (!hasPermission(user!, perm)) {
    return Response.json({ error: "You do not have permission for this action." }, { status: 403 });
  }
  return null;
}

/**
 * Passes if the user has ANY ONE of the given permissions (admin always
 * passes). Used by routes that serve BOTH the member pages and the
 * school-wide tracking centre — e.g. attendance monthly/report:
 *   - teachers are granted "attendance.view"
 *   - Academic Master / school-wide roles are granted "attendance.trackall"
 * A user with either one must be able to load the data (scoping is enforced
 * separately via getTeacherScope / classAllowed).
 */
export function requireAnyPermission(user: SessionUser | null, perms: PermissionKey[]): Response | null {
  const authErr = requireAuth(user);
  if (authErr) return authErr;
  const allowed = perms.some((p) => hasPermission(user!, p));
  if (!allowed) {
    return Response.json({ error: "You do not have permission for this action." }, { status: 403 });
  }
  return null;
}

export function requireAdmin(user: SessionUser | null): Response | null {
  const authErr = requireAuth(user);
  if (authErr) return authErr;
  if (user!.role !== "admin") {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }
  return null;
}
