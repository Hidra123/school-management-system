import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { exams, studentBehaviors, students } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";
import {
  BEHAVIOR_CRITERIA,
  BEHAVIOR_LEVELS,
  canFillBehavior,
  mapToList,
  parseRatingsMap,
  ratingsKey,
  ratingsToMap,
} from "@/lib/behavior";

export const dynamic = "force-dynamic";

/** Students of one class with their saved behaviour for one exam (Class Teacher panel). */
export async function GET(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "behavior.manage");
  if (err) return err;

  const url = new URL(req.url);
  const classId = Number(url.searchParams.get("classId"));
  const examId = Number(url.searchParams.get("examId"));
  if (!Number.isInteger(classId) || !Number.isInteger(examId)) {
    return Response.json({ error: "classId and examId are required." }, { status: 400 });
  }

  try {
    if (!(await canFillBehavior(user!, classId))) {
      return Response.json({ error: "You are not the Class Teacher of this class." }, { status: 403 });
    }

    const roster = await db
      .select({ id: students.id, admissionNo: students.admissionNo, name: students.name, gender: students.gender })
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.admissionStatus, "approved")))
      .orderBy(asc(students.name));

    const saved = roster.length
      ? await db
          .select()
          .from(studentBehaviors)
          .where(and(eq(studentBehaviors.examId, examId), inArray(studentBehaviors.studentId, roster.map((s) => s.id))))
      : [];
    const byStudent = new Map(saved.map((r) => [r.studentId, r]));

    const submittedCount = saved.filter((r) => r.status === "submitted").length;
    const status = saved.length === 0 ? "new" : submittedCount === saved.length ? "submitted" : "draft";

    return Response.json({
      criteria: BEHAVIOR_CRITERIA,
      levels: BEHAVIOR_LEVELS,
      status,
      students: roster.map((s) => {
        const row = byStudent.get(s.id);
        return {
          id: s.id,
          admissionNo: s.admissionNo,
          name: s.name,
          gender: s.gender,
          ratings: mapToList(row ? parseRatingsMap(row.ratings) : {}),
        };
      }),
    });
  } catch (e) {
    return dbErrorResponse(e, "load behaviour sheet");
  }
}

/**
 * Save (draft) or submit the behaviour of a class for one exam.
 * body = { classId, examId, rows: [{ studentId, ratings: string[10] }], submit: boolean }
 * Submitted behaviour is final: it shows on the report card right away (no admin approval).
 */
export async function PUT(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "behavior.manage");
  if (err) return err;

  const body = await req.json().catch(() => null);
  const classId = Number(body?.classId);
  const examId = Number(body?.examId);
  const submit = body?.submit === true;
  const rows: unknown[] = Array.isArray(body?.rows) ? body.rows : [];
  if (!Number.isInteger(classId) || !Number.isInteger(examId)) {
    return Response.json({ error: "classId and examId are required." }, { status: 400 });
  }

  try {
    if (!(await canFillBehavior(user!, classId))) {
      return Response.json({ error: "You are not the Class Teacher of this class." }, { status: 403 });
    }
    const [exam] = await db.select({ id: exams.id }).from(exams).where(eq(exams.id, examId)).limit(1);
    if (!exam) return Response.json({ error: "Examination not found." }, { status: 404 });

    const roster = await db
      .select({ id: students.id })
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.admissionStatus, "approved")));
    const allowed = new Set(roster.map((s) => s.id));

    const existingRows = roster.length
      ? await db
          .select()
          .from(studentBehaviors)
          .where(and(eq(studentBehaviors.examId, examId), inArray(studentBehaviors.studentId, roster.map((s) => s.id))))
      : [];
    const existing = new Map(existingRows.map((r) => [r.studentId, r]));

    const now = new Date();
    const toSave: (typeof studentBehaviors.$inferInsert)[] = [];
    let rated = 0;

    for (const raw of rows) {
      const row = raw as { studentId?: unknown; ratings?: unknown };
      const studentId = Number(row.studentId);
      if (!allowed.has(studentId)) continue;
      const map = ratingsToMap(row.ratings);
      const old = existing.get(studentId);
      const hasAny = Object.keys(map).length > 0;
      if (!old && !hasAny) continue;
      if (hasAny) rated++;

      let status = "draft";
      let submittedAt: Date | null = null;
      let submittedByName = "";
      if (submit) {
        status = "submitted";
        submittedAt = now;
        submittedByName = user!.name;
      } else if (old && old.status === "submitted" && ratingsKey(parseRatingsMap(old.ratings)) === ratingsKey(map)) {
        status = "submitted"; // unchanged, so it stays submitted
        submittedAt = old.submittedAt;
        submittedByName = old.submittedByName;
      }
      toSave.push({ studentId, examId, ratings: JSON.stringify(map), status, submittedAt, submittedByName, updatedAt: now });
    }

    if (submit && rated === 0) {
      return Response.json({ error: "Rate at least one student before submitting." }, { status: 400 });
    }

    if (toSave.length > 0) {
      await db
        .insert(studentBehaviors)
        .values(toSave)
        .onConflictDoUpdate({
          target: [studentBehaviors.studentId, studentBehaviors.examId],
          set: {
            ratings: sql`excluded.ratings`,
            status: sql`excluded.status`,
            submittedAt: sql`excluded.submitted_at`,
            submittedByName: sql`excluded.submitted_by_name`,
            updatedAt: sql`excluded.updated_at`,
          },
        });
    }

    return Response.json({
      ok: true,
      saved: toSave.length,
      submitted: submit,
      message: submit
        ? `Behaviour of ${rated} student(s) submitted. It now appears on the report cards.`
        : `Draft saved for ${toSave.length} student(s). Remember to Submit to Academic.`,
    });
  } catch (e) {
    return dbErrorResponse(e, "save behaviour");
  }
}
