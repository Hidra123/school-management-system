import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { academicYears, classes, students } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Data for the Student ID Cards tab (Exam Logistics).
 *   GET /api/exam-logistics/id-cards            -> { academicYear, classes: [{ id, name, section, studentCount }] }
 *   GET /api/exam-logistics/id-cards?classId=5  -> same, plus { students: [{ id, name, gender, admissionNo, className, photoData }] }
 * Photos are sent only when a class is chosen, so the class list stays small.
 * School name, logos and header lines come from /api/school-settings (the tab loads them itself).
 * Permission: examlogistics.manage (Admin + Academic).
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "examlogistics.manage");
  if (err) return err;

  const url = new URL(req.url);
  const classIdParam = url.searchParams.get("classId");
  const classId = classIdParam === null ? null : Number(classIdParam);
  if (classId !== null && (!Number.isInteger(classId) || classId <= 0)) {
    return Response.json({ error: "Invalid class." }, { status: 400 });
  }

  try {
    // Academic year = the active year; falls back to the calendar year.
    const [activeYear] = await db
      .select({ year: academicYears.year })
      .from(academicYears)
      .where(eq(academicYears.isActive, true))
      .limit(1);
    const academicYear = activeYear?.year || String(new Date().getFullYear());

    const classRows = await db
      .select({
        id: classes.id,
        name: classes.name,
        section: classes.section,
        studentCount: sql<number>`count(${students.id})::int`,
      })
      .from(classes)
      .leftJoin(students, and(eq(students.classId, classes.id), eq(students.admissionStatus, "approved")))
      .groupBy(classes.id, classes.name, classes.section)
      .orderBy(asc(classes.name), asc(classes.section));

    if (classId === null) {
      return Response.json({ academicYear, classes: classRows });
    }

    const chosen = classRows.find((c) => c.id === classId);
    if (!chosen) return Response.json({ error: "Class not found." }, { status: 404 });

    const className = chosen.section ? `${chosen.name} (${chosen.section})` : chosen.name;
    const roster = await db
      .select({
        id: students.id,
        name: students.name,
        gender: students.gender,
        admissionNo: students.admissionNo,
        photoData: students.photoData,
      })
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.admissionStatus, "approved")))
      .orderBy(asc(students.name));

    return Response.json({
      academicYear,
      classes: classRows,
      students: roster.map((s) => ({ ...s, className })),
    });
  } catch (e) {
    return dbErrorResponse(e, "load ID card data");
  }
}
