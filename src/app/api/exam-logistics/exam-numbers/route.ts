import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, classes, examNumbers, students } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { ensureAppSettings } from "@/lib/approvals";
import { getSessionUser, requirePermission } from "@/lib/auth";
import {
  exampleExamNumbers,
  getExamNoFormat,
  planExamNumbers,
  sanitizeExamNoFormat,
  sortForExamNumbers,
  type NumberableStudent,
} from "@/lib/examNumber";

export const dynamic = "force-dynamic";

/**
 * Examination numbers (Exam Logistics). Permission: examlogistics.manage.
 *   GET  /api/exam-logistics/exam-numbers             -> { format, examples, classes: [{ id, name, section, studentCount, numberedCount }] }
 *   GET  /api/exam-logistics/exam-numbers?classId=5   -> same, plus { students: [{ id, name, gender, admissionNo, className, examNumber }] }
 *   POST { classId, regenerate? }                     -> numbers students of the class who have none ({ created });
 *                                                        regenerate = true removes the class's numbers first and numbers everyone again
 *   PUT  { prefix, separator, digits, start }         -> saves the number format
 */

function parseClassId(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "examlogistics.manage");
  if (err) return err;

  const classIdParam = new URL(req.url).searchParams.get("classId");
  const classId = classIdParam === null ? null : parseClassId(classIdParam);
  if (classIdParam !== null && classId === null) return Response.json({ error: "Invalid class." }, { status: 400 });

  try {
    const format = await getExamNoFormat();
    const examples = exampleExamNumbers(format);

    const classRows = await db
      .select({
        id: classes.id,
        name: classes.name,
        section: classes.section,
        studentCount: sql<number>`count(${students.id})::int`,
        numberedCount: sql<number>`count(${examNumbers.id})::int`,
      })
      .from(classes)
      .leftJoin(students, and(eq(students.classId, classes.id), eq(students.admissionStatus, "approved")))
      .leftJoin(examNumbers, eq(examNumbers.studentId, students.id))
      .groupBy(classes.id, classes.name, classes.section)
      .orderBy(asc(classes.name), asc(classes.section));

    if (classId === null) return Response.json({ format, examples, classes: classRows });

    const chosen = classRows.find((c) => c.id === classId);
    if (!chosen) return Response.json({ error: "Class not found." }, { status: 404 });
    const className = chosen.section ? `${chosen.name} (${chosen.section})` : chosen.name;

    const roster = await db
      .select({
        id: students.id,
        name: students.name,
        gender: students.gender,
        admissionNo: students.admissionNo,
        examNumber: examNumbers.examNumber,
      })
      .from(students)
      .leftJoin(examNumbers, eq(examNumbers.studentId, students.id))
      .where(and(eq(students.classId, classId), eq(students.admissionStatus, "approved")));

    const ordered = sortForExamNumbers(roster.map((s) => ({ ...s, gender: s.gender as "male" | "female" })));
    return Response.json({
      format,
      examples,
      classes: classRows,
      students: ordered.map((s) => ({ ...s, examNumber: s.examNumber ?? "", className })),
    });
  } catch (e) {
    return dbErrorResponse(e, "load examination numbers");
  }
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "examlogistics.manage");
  if (err) return err;

  const body = (await req.json().catch(() => null)) as { classId?: unknown; regenerate?: unknown } | null;
  const classId = parseClassId(body?.classId);
  if (!classId) return Response.json({ error: "Choose a class first." }, { status: 400 });
  const regenerate = body?.regenerate === true;

  try {
    const roster = await db
      .select({ id: students.id, name: students.name, gender: students.gender })
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.admissionStatus, "approved")));
    if (roster.length === 0) return Response.json({ error: "This class has no students." }, { status: 400 });

    const people: NumberableStudent[] = roster.map((s) => ({ id: s.id, name: s.name, gender: s.gender as "male" | "female" }));
    const ids = people.map((s) => s.id);
    const format = await getExamNoFormat();

    const created = await db.transaction(async (tx) => {
      if (regenerate) await tx.delete(examNumbers).where(inArray(examNumbers.studentId, ids));

      const have = await tx.select({ studentId: examNumbers.studentId }).from(examNumbers).where(inArray(examNumbers.studentId, ids));
      const haveIds = new Set(have.map((h) => h.studentId));
      const todo = sortForExamNumbers(people.filter((s) => !haveIds.has(s.id)));
      if (todo.length === 0) return 0;

      // Only this class's numbers count: every class starts again at the start number.
      const all = await tx
        .select({ no: examNumbers.examNumber })
        .from(examNumbers)
        .innerJoin(students, eq(students.id, examNumbers.studentId))
        .where(eq(students.classId, classId));
      const plan = planExamNumbers(todo, format, all.map((r) => r.no));
      await tx.insert(examNumbers).values(plan.map((p) => ({ studentId: p.studentId, examNumber: p.examNumber })));
      return plan.length;
    });

    return Response.json({ ok: true, created });
  } catch (e) {
    return dbErrorResponse(e, "create examination numbers");
  }
}

export async function PUT(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "examlogistics.manage");
  if (err) return err;

  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ error: "Invalid request data." }, { status: 400 });

  try {
    const format = sanitizeExamNoFormat(body);
    const existing = await ensureAppSettings();
    await db
      .update(appSettings)
      .set({
        examNoPrefix: format.prefix,
        examNoSeparator: format.separator,
        examNoDigits: format.digits,
        examNoStart: format.start,
        updatedAt: new Date(),
      })
      .where(eq(appSettings.id, existing.id));
    return Response.json({ format, examples: exampleExamNumbers(format) });
  } catch (e) {
    return dbErrorResponse(e, "save examination number settings");
  }
}
