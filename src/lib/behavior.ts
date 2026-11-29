import { eq } from "drizzle-orm";
import { db } from "@/db";
import { classes } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { getTeacherByUserId } from "@/lib/teachers";

/** The 10 behaviour criteria rated by the Class Teacher (printed on the report card). */
export const BEHAVIOR_CRITERIA = [
  "Discipline",
  "Punctuality",
  "Attendance",
  "Respect",
  "Responsibility",
  "Class Participation",
  "Cooperation",
  "Cleanliness",
  "Self-control",
  "Leadership",
] as const;

/** Rating levels, best to weakest. */
export const BEHAVIOR_LEVELS = ["Excellent", "Very Good", "Average", "Weak"] as const;

/** Turn a list of 10 values (in criteria order) into the stored map, dropping invalid levels. */
export function ratingsToMap(values: unknown): Record<string, string> {
  const list = Array.isArray(values) ? values : [];
  const out: Record<string, string> = {};
  BEHAVIOR_CRITERIA.forEach((criterion, i) => {
    const v = typeof list[i] === "string" ? list[i].trim() : "";
    if ((BEHAVIOR_LEVELS as readonly string[]).includes(v)) out[criterion] = v;
  });
  return out;
}

/** Read the stored JSON map safely. */
export function parseRatingsMap(raw: string): Record<string, string> {
  try {
    const value: unknown = JSON.parse(raw || "{}");
    if (typeof value !== "object" || value === null) return {};
    const out: Record<string, string> = {};
    for (const criterion of BEHAVIOR_CRITERIA) {
      const v = (value as Record<string, unknown>)[criterion];
      if (typeof v === "string" && (BEHAVIOR_LEVELS as readonly string[]).includes(v)) out[criterion] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** Map -> 10 values in criteria order ("" where not rated). */
export function mapToList(map: Record<string, string>): string[] {
  return BEHAVIOR_CRITERIA.map((c) => map[c] ?? "");
}

/** Stable text form used to detect whether ratings changed. */
export function ratingsKey(map: Record<string, string>): string {
  return mapToList(map).join("|");
}

/**
 * Who may fill behaviour for a class: the admin, or the teacher chosen as
 * Class Teacher of that class in Manage Classes (classes.class_teacher_id).
 */
export async function canFillBehavior(user: SessionUser, classId: number): Promise<boolean> {
  if (user.role === "admin") return true;
  const teacher = await getTeacherByUserId(user.id);
  if (!teacher) return false;
  const [row] = await db
    .select({ classTeacherId: classes.classTeacherId })
    .from(classes)
    .where(eq(classes.id, classId))
    .limit(1);
  return !!row && row.classTeacherId === teacher.id;
}
