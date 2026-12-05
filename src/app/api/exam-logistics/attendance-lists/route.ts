import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, examNumbers, studentSubjectMap, students, subjects } from "@/db/schema";
import { sittingPlans } from "@/db/sittingPlanSchema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { sortForExamNumbers } from "@/lib/examNumber";

export const dynamic = "force-dynamic";

/**
 * Data for ISAL, CAL and Answer Booklet (Exam Logistics). Permission: examlogistics.manage. Nothing is saved here.
 *   GET /api/exam-logistics/attendance-lists
 *       -> { classes: [{ id, name, section, studentCount, numberedCount }], subjects: [{ id, name, code, isOptional }] }
 *   GET /api/exam-logistics/attendance-lists?classId=5
 *       -> same, plus { students: [{ id, name, gender, examNumber|null, subjectIds }], meta: { examTitle, district, centreNo } | null }
 *          subjectIds = the subjects the student sits: every compulsory subject + the optional subjects from Map Students.
 *          meta comes from the class's saved Sitting Plan (null when there is none).
 * Examination numbers can repeat between classes, so the student list is always for ONE class.
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "examlogistics.manage");
  if (err) return err;

  const param = new URL(req.url).searchParams.get("classId");
  const classId = param === null ? null : Number(param);
  if (param !== null && (!Number.isInteger(classId) || (classId ?? 0) <= 0)) {
    return Response.json({ error: "Invalid class." }, { status: 400 });
  }

  try {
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

    const subjectRows = await db
      .select({ id: subjects.id, name: subjects.name, code: subjects.code, isOptional: subjects.isOptional })
      .from(subjects)
      .orderBy(asc(subjects.name));

    if (classId === null) return Response.json({ classes: classRows, subjects: subjectRows });
    if (!classRows.some((c) => c.id === classId)) return Response.json({ error: "Class not found." }, { status: 404 });

    const roster = await db
      .select({ id: students.id, name: students.name, gender: students.gender, examNumber: examNumbers.examNumber })
      .from(students)
      .leftJoin(examNumbers, eq(examNumbers.studentId, students.id))
      .where(and(eq(students.classId, classId), eq(students.admissionStatus, "approved")));

    const ids = roster.map((s) => s.id);
    const mapRows = ids.length
      ? await db
          .select({ studentId: studentSubjectMap.studentId, subjectId: studentSubjectMap.subjectId })
          .from(studentSubjectMap)
          .where(inArray(studentSubjectMap.studentId, ids))
      : [];
    const mapped = new Map<number, Set<number>>();
    for (const m of mapRows) {
      const set = mapped.get(m.studentId) ?? new Set<number>();
      set.add(m.subjectId);
      mapped.set(m.studentId, set);
    }
    const compulsory = subjectRows.filter((s) => !s.isOptional).map((s) => s.id);
    const optionalIds = subjectRows.filter((s) => s.isOptional).map((s) => s.id);

    const people = roster.map((s) => {
      const own = mapped.get(s.id);
      return {
        id: s.id,
        name: s.name,
        gender: s.gender as "male" | "female",
        examNumber: s.examNumber ?? null,
        subjectIds: [...compulsory, ...optionalIds.filter((id) => own?.has(id))],
      };
    });

    // Numbered students by examination number; students without a number come last (girls first, then by name).
    const numbered = people
      .filter((s) => s.examNumber)
      .sort((a, b) => (a.examNumber ?? "").localeCompare(b.examNumber ?? "", "en", { numeric: true }) || a.id - b.id);
    const unnumbered = sortForExamNumbers(people.filter((s) => !s.examNumber));

    const [plan] = await db
      .select({ examTitle: sittingPlans.examTitle, district: sittingPlans.district, centreNo: sittingPlans.centreNo })
      .from(sittingPlans)
      .where(eq(sittingPlans.classId, classId))
      .limit(1);

    return Response.json({
      classes: classRows,
      subjects: subjectRows,
      students: [...numbered, ...unnumbered],
      meta: plan ?? null,
    });
  } catch (e) {
    return dbErrorResponse(e, "load attendance lists");
  }
}
