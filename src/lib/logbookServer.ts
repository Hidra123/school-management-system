// Server-side helpers for the Subject Logbook APIs (Sehemu 10.4).
// Rule: a user only ever reads/writes THEIR OWN logbook, and only for subject + class pairs
// the admin assigned to them (teacher_subject_classes). Same rule as the Lesson Plan.

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  academicYears,
  subjectLogbookEntries,
  subjectLogbooks,
  teacherSubjectClasses,
} from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import {
  isValidDateString,
  LOGBOOK_CONCEPT_MAX,
  LOGBOOK_SUBTOPIC_MAX,
  LOGBOOK_TOPIC_MAX,
  type LogbookEntry,
} from "@/lib/logbook";
import { getTeacherByUserId } from "@/lib/teachers";

/** Max rows in one logbook (protects the database from runaway input). */
export const LOGBOOK_MAX_ENTRIES = 500;

export function fail(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

/** Positive whole number from a JSON number or a numeric string, else null. */
export function positiveInt(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** The active academic year (falls back to the calendar year, same as the context API). */
export async function getActiveAcademicYear(): Promise<string> {
  const [row] = await db
    .select({ year: academicYears.year })
    .from(academicYears)
    .where(eq(academicYears.isActive, true))
    .limit(1);
  return row?.year || String(new Date().getFullYear());
}

type TeacherCheck = { teacherId: number } | { response: Response };

/** The logged-in user must have a teacher profile. */
export async function requireTeacher(user: SessionUser): Promise<TeacherCheck> {
  const teacher = await getTeacherByUserId(user.id);
  if (!teacher) return { response: fail("You do not have a teacher profile in the system.", 403) };
  return { teacherId: teacher.id };
}

/** The teacher must really be assigned to this subject + class. */
export async function requireOwnPair(
  user: SessionUser,
  subjectId: number,
  classId: number,
): Promise<TeacherCheck> {
  const check = await requireTeacher(user);
  if ("response" in check) return check;

  const [pair] = await db
    .select({ id: teacherSubjectClasses.id })
    .from(teacherSubjectClasses)
    .where(
      and(
        eq(teacherSubjectClasses.teacherId, check.teacherId),
        eq(teacherSubjectClasses.subjectId, subjectId),
        eq(teacherSubjectClasses.classId, classId),
      ),
    )
    .limit(1);
  if (!pair) return { response: fail("You are not assigned to this subject and class.", 403) };
  return check;
}

export async function findLogbook(
  teacherId: number,
  subjectId: number,
  classId: number,
  academicYear: string,
) {
  const [row] = await db
    .select()
    .from(subjectLogbooks)
    .where(
      and(
        eq(subjectLogbooks.teacherId, teacherId),
        eq(subjectLogbooks.subjectId, subjectId),
        eq(subjectLogbooks.classId, classId),
        eq(subjectLogbooks.academicYear, academicYear),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** Finds the logbook, or creates it on the first write. */
export async function getOrCreateLogbook(
  teacherId: number,
  subjectId: number,
  classId: number,
  academicYear: string,
) {
  const existing = await findLogbook(teacherId, subjectId, classId, academicYear);
  if (existing) return existing;

  await db
    .insert(subjectLogbooks)
    .values({ teacherId, subjectId, classId, academicYear })
    .onConflictDoNothing();

  const created = await findLogbook(teacherId, subjectId, classId, academicYear);
  if (!created) throw new Error("Could not create the logbook.");
  return created;
}

/** An entry, but only when it belongs to a logbook of this teacher (otherwise null). */
export async function loadOwnedEntry(teacherId: number, entryId: number) {
  const [row] = await db
    .select({ entry: subjectLogbookEntries })
    .from(subjectLogbookEntries)
    .innerJoin(subjectLogbooks, eq(subjectLogbookEntries.logbookId, subjectLogbooks.id))
    .where(and(eq(subjectLogbookEntries.id, entryId), eq(subjectLogbooks.teacherId, teacherId)))
    .limit(1);
  return row?.entry ?? null;
}

export function toLogbookEntry(row: typeof subjectLogbookEntries.$inferSelect): LogbookEntry {
  return {
    id: row.id,
    topic: row.topic,
    subTopic: row.subTopic,
    concept: row.concept,
    dateFrom: row.dateFrom,
    dateTo: row.dateTo,
  };
}

// ---------- Validation of entry fields ----------

export type EntryFields = {
  topic?: string;
  subTopic?: string;
  concept?: string;
  dateFrom?: string | null;
  dateTo?: string | null;
};

/**
 * Checks the fields of a logbook row.
 * partial = false (new row): Topic and FROM are required. partial = true (edit): only the fields sent are checked.
 */
export function parseEntryFields(
  body: Record<string, unknown>,
  partial: boolean,
): { fields: EntryFields } | { error: string } {
  const has = (key: string) => key in body;
  const fields: EntryFields = {};

  if (has("topic") || !partial) {
    const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    if (!topic) return { error: "Topic is required." };
    if (topic.length > LOGBOOK_TOPIC_MAX) return { error: "Topic is too long." };
    fields.topic = topic;
  }

  if (has("subTopic") || !partial) {
    const subTopic = typeof body.subTopic === "string" ? body.subTopic.trim() : "";
    if (subTopic.length > LOGBOOK_SUBTOPIC_MAX) return { error: "Sub-topic is too long." };
    fields.subTopic = subTopic;
  }

  if (has("concept") || !partial) {
    const concept = typeof body.concept === "string" ? body.concept.trim() : "";
    if (concept.length > LOGBOOK_CONCEPT_MAX) return { error: "Concept is too long." };
    fields.concept = concept;
  }

  if (has("dateFrom") || !partial) {
    if (!isValidDateString(body.dateFrom)) return { error: "The FROM date is not valid." };
    fields.dateFrom = body.dateFrom;
  }

  if (has("dateTo") || !partial) {
    const raw = body.dateTo;
    if (raw === null || raw === undefined || raw === "") {
      fields.dateTo = null;
    } else if (isValidDateString(raw)) {
      fields.dateTo = raw;
    } else {
      return { error: "The TO date is not valid." };
    }
  }

  return { fields };
}

/** TO must not be before FROM (either may be missing). */
export function datesInOrder(from: string | null | undefined, to: string | null | undefined): boolean {
  if (!from || !to) return true;
  return to >= from;
}
