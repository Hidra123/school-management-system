import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, students, subjects, teacherSubjectClasses } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { ensureAppSettings } from "@/lib/approvals";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { readSchoolLogos } from "@/lib/schoolLogos";
import { getTeacherByUserId } from "@/lib/teachers";

export const dynamic = "force-dynamic";

/**
 * Data for the Lesson Plan form.
 * EVERY user (Academic, Class Teacher, Teacher) only gets the subject + class
 * pairs the admin assigned to them (teacher_subject_classes). No school-wide access.
 */
export async function GET() {
  const user = await getSessionUser();
  const err = requirePermission(user, "lessonplan.view");
  if (err) return err;

  try {
    const settings = await ensureAppSettings();
    let schoolLogo = "";
    let schoolLogoRight = "";
    try {
      const logos = readSchoolLogos(settings.logoData);
      schoolLogo = logos.left;
      schoolLogoRight = logos.right;
    } catch {
      schoolLogo = "";
      schoolLogoRight = "";
    }

    const base = {
      teacherName: user!.name,
      schoolName: settings.schoolName,
      districtName: settings.councilName,
      schoolLogo,
      schoolLogoRight,
    };

    const teacher = await getTeacherByUserId(user!.id);
    if (!teacher) {
      return Response.json({ ...base, assignments: [], counts: {} });
    }

    const pairs = await db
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
      .where(eq(teacherSubjectClasses.teacherId, teacher.id));

    const label = (name: string, section: string) =>
      section.trim() ? `${name.trim()} ${section.trim()}` : name.trim();

    const assignments = pairs
      .map((p) => ({
        cls: label(p.className, p.classSection),
        sub: p.subjectName.trim(),
      }))
      .sort((a, b) => a.sub.localeCompare(b.sub) || a.cls.localeCompare(b.cls));

    const classIds = [...new Set(pairs.map((p) => p.classId))];
    const counts: Record<string, { regB: number; regG: number }> = {};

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

      for (const p of pairs) {
        const row = rows.find((r) => r.classId === p.classId);
        counts[label(p.className, p.classSection)] = {
          regB: row?.boys ?? 0,
          regG: row?.girls ?? 0,
        };
      }
    }

    return Response.json({ ...base, assignments, counts });
  } catch (e) {
    return dbErrorResponse(e, "load lesson plan data");
  }
}
