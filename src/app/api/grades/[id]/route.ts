import { eq } from "drizzle-orm";
import { db } from "@/db";
import { grades, students } from "@/db/schema";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { classAllowed, getTeacherScope, subjectClassAllowed } from "@/lib/teachers";
import { examOpenError, parseScore } from "@/lib/scoreInput";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Loads the grade and checks the caller may touch it: the exact (subject, class)
 * pair must be assigned to them. Returns the exam of the grade, or null if not allowed.
 */
async function assertOwned(scope: Awaited<ReturnType<typeof getTeacherScope>>, gradeId: number) {
  const [row] = await db
    .select({ subjectId: grades.subjectId, classId: students.classId, examId: grades.examId })
    .from(grades)
    .innerJoin(students, eq(grades.studentId, students.id))
    .where(eq(grades.id, gradeId))
    .limit(1);
  if (!row) return null;
  if (scope.scoped) {
    if (!scope.subjectIds.includes(row.subjectId)) return null;
    if (!classAllowed(scope, row.classId)) return null;
    if (!subjectClassAllowed(scope, row.subjectId, row.classId)) return null;
  }
  return { examId: row.examId };
}

export async function PUT(req: Request, ctx: Ctx) {
  const user = await getSessionUser();
  const err = requirePermission(user, "grades.submit");
  if (err) return err;
  const scope = await getTeacherScope(user, { strictForAcademicMaster: true });

  const { id } = await ctx.params;
  const num = Number(id);
  if (!Number.isInteger(num)) return Response.json({ error: "Invalid ID." }, { status: 400 });

  const owned = await assertOwned(scope, num);
  if (!owned) {
    return Response.json({ error: "Grade record not found." }, { status: 404 });
  }
  const lockErr = await examOpenError(user, owned.examId);
  if (lockErr) return lockErr;

  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ error: "Invalid request data." }, { status: 400 });

  const values: Partial<typeof grades.$inferInsert> = {};
  if (body.score !== undefined) {
    // 0 = real score, null/"" = no score. Out-of-range values are rejected (never clamped).
    const parsed = parseScore(body.score);
    if (!parsed.ok) return Response.json({ error: "Score must be between 0 and 100 (or blank for no score)." }, { status: 400 });
    values.score = parsed.value;
  }
  if (typeof body.term === "string" && body.term.trim()) values.term = body.term.trim();

  if (Object.keys(values).length === 0)
    return Response.json({ error: "No changes were provided." }, { status: 400 });

  const [updated] = await db.update(grades).set(values).where(eq(grades.id, num)).returning();
  if (!updated) return Response.json({ error: "Grade record not found." }, { status: 404 });
  return Response.json(updated);
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const user = await getSessionUser();
  const err = requirePermission(user, "grades.submit");
  if (err) return err;
  const scope = await getTeacherScope(user, { strictForAcademicMaster: true });

  const { id } = await ctx.params;
  const num = Number(id);
  if (!Number.isInteger(num)) return Response.json({ error: "Invalid ID." }, { status: 400 });

  const owned = await assertOwned(scope, num);
  if (!owned) {
    return Response.json({ error: "Grade record not found." }, { status: 404 });
  }
  const lockErr = await examOpenError(user, owned.examId);
  if (lockErr) return lockErr;

  await db.delete(grades).where(eq(grades.id, num));
  return Response.json({ ok: true });
}
