import { eq } from "drizzle-orm";
import { db } from "@/db";
import { exams } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";

/** Permitted examination score range (inclusive). */
export const SCORE_MIN = 0;
export const SCORE_MAX = 100;

export type ParsedScore = { ok: true; value: number | null } | { ok: false };

/**
 * Parses a score sent by the client.
 *  - null / "" / whitespace  → NULL  (student did not sit the exam)  — NEVER converted to 0
 *  - 0 or "0"                → 0     (sat and scored zero)           — a real score
 *  - 0 … 100                 → that number
 *  - anything else (missing, NaN, <0, >100) → invalid
 */
export function parseScore(v: unknown): ParsedScore {
  if (v === null) return { ok: true, value: null };
  if (typeof v === "string") {
    const t = v.trim();
    if (t === "") return { ok: true, value: null };
    v = Number(t);
  }
  if (typeof v !== "number" || !Number.isFinite(v)) return { ok: false };
  if (v < SCORE_MIN || v > SCORE_MAX) return { ok: false };
  return { ok: true, value: v };
}

/**
 * Corrections are only allowed while the examination is open (ACTIVE and approved).
 * This is the existing "locked" rule of the system: an inactive exam is hidden from
 * teachers, and the Academic Master / Admin reopens it by activating it again.
 * Admin is never blocked. Returns an error Response, or null when allowed.
 */
export async function examOpenError(user: SessionUser | null, examId: number | null): Promise<Response | null> {
  if (examId === null) return null;
  if (user?.role === "admin") return null;
  const [exam] = await db
    .select({ status: exams.status, approvalStatus: exams.approvalStatus })
    .from(exams)
    .where(eq(exams.id, examId))
    .limit(1);
  if (!exam) return Response.json({ error: "Examination not found." }, { status: 404 });
  if (exam.status !== "active" || exam.approvalStatus !== "approved") {
    return Response.json(
      { error: "This examination is closed. Ask the Academic Master to reopen it before correcting scores." },
      { status: 403 },
    );
  }
  return null;
}
