import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, students, subjects, teacherSubjectClasses } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { getTeacherByUserId } from "@/lib/teachers";

export const dynamic = "force-dynamic";

/**
 * "My Assignments": what the logged-in teacher was assigned by the admin.
 * - classTeacherOf: classes where this teacher is the class teacher.
 * - teaching: subject + class pairs (teacher_subject_classes).
 * Read-only. Only counts of approved students are returned (no names).
 */
export async function GET() {
  const user = await getSessionUser();
  const err = requirePermission(user, "assignments.view");
  if (err) return err;

  try {
    const teacher = await getTeacherByUserId(user!.id);
    if (!teacher) {
      return Response.json({ teacherName: user!.name, classTeacherOf: [], teaching: [] });
    }

    const [ownClasses, pairs] = await Promise.all([
      db
        .select({ classId: classes.id, name: classes.name, section: classes.section })
        .from(classes)
        .where(eq(classes.classTeacherId, teacher.id)),
      db
        .select({
          classId: teacherSubjectClasses.classId,
          className: classes.name,
          classSection: classes.section,
          subjectId: teacherSubjectClasses.subjectId,
          subjectName: subjects.name,
        })
        .from(teacherSubjectClasses)
        .innerJoin(classes, eq(teacherSubjectClasses.classId, classes.id))
        .innerJoin(subjects, eq(teacherSubjectClasses.subjectId, subjects.id))
        .where(eq(teacherSubjectClasses.teacherId, teacher.id)),
    ]);

    const classIds = [...new Set([...ownClasses.map((c) => c.classId), ...pairs.map((p) => p.classId)])];
    const counts = new Map<number, { boys: number; girls: number }>();

    if (classIds.length > 0) {
      const rows = await db
        .select({
          classId: students.classId,
          girls: sql<number>`count(*) filter (where ${students.gender} = 'female')::int`,
          boys: sql<number>`count(*) filter (where ${students.gender} = 'male')::int`,
        })
        .from(students)
        .where(and(inArray(students.classId, classIds), eq(students.admissionStatus, "approved")))
        .groupBy(students.classId);
      for (const r of rows) {
        if (r.classId !== null) counts.set(r.classId, { boys: r.boys, girls: r.girls });
      }
    }

    const label = (name: string, section: string) =>
      section.trim() ? `${name.trim()} ${section.trim()}` : name.trim();
    const countsFor = (classId: number) => {
      const c = counts.get(classId) ?? { boys: 0, girls: 0 };
      return { boys: c.boys, girls: c.girls, total: c.boys + c.girls };
    };

    const classTeacherOf = ownClasses
      .map((c) => ({ classId: c.classId, className: label(c.name, c.section), ...countsFor(c.classId) }))
      .sort((a, b) => a.className.localeCompare(b.className));

    const teaching = pairs
      .map((p) => ({
        classId: p.classId,
        subjectId: p.subjectId,
        className: label(p.className, p.classSection),
        subjectName: p.subjectName.trim(),
        ...countsFor(p.classId),
      }))
      .sort((a, b) => a.subjectName.localeCompare(b.subjectName) || a.className.localeCompare(b.className));

    return Response.json({ teacherName: teacher.name, classTeacherOf, teaching });
  } catch (e) {
    return dbErrorResponse(e, "load my assignments");
  }
}
