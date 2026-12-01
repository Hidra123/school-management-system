import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { academicYears, classes, subjects, teacherSubjectClasses, teachers } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { ensureAppSettings } from "@/lib/approvals";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { getTeacherByUserId } from "@/lib/teachers";

export const dynamic = "force-dynamic";

/**
 * Basic information for the Subject Logbook page.
 * Like the Lesson Plan, EVERY user only gets the subject + class pairs the admin assigned to them
 * (teacher_subject_classes). The list of teachers is only used to pick a Head of Department.
 */
export async function GET() {
  const user = await getSessionUser();
  const err = requirePermission(user, "logbook.view");
  if (err) return err;

  try {
    const settings = await ensureAppSettings();

    // Academic year = the active year (Admin -> Academic Year). Falls back to the calendar year.
    const [activeYear] = await db
      .select({ year: academicYears.year })
      .from(academicYears)
      .where(eq(academicYears.isActive, true))
      .limit(1);
    const academicYear = activeYear?.year || String(new Date().getFullYear());

    const base = {
      schoolName: settings.schoolName,
      academicYear,
      headOfSchool: {
        name: settings.headOfSchoolName,
        signature: settings.headSignatureData,
      },
    };

    const teacher = await getTeacherByUserId(user!.id);
    if (!teacher) {
      return Response.json({
        ...base,
        teacher: { id: 0, name: user!.name },
        assignments: [],
        hodChoices: [],
      });
    }

    const pairs = await db
      .select({
        subjectId: teacherSubjectClasses.subjectId,
        subjectName: subjects.name,
        classId: teacherSubjectClasses.classId,
        className: classes.name,
        classSection: classes.section,
      })
      .from(teacherSubjectClasses)
      .innerJoin(classes, eq(teacherSubjectClasses.classId, classes.id))
      .innerJoin(subjects, eq(teacherSubjectClasses.subjectId, subjects.id))
      .where(eq(teacherSubjectClasses.teacherId, teacher.id));

    const label = (name: string, section: string) =>
      section.trim() ? `${name.trim()} ${section.trim()}` : name.trim();

    const assignments = pairs
      .map((p) => ({
        subjectId: p.subjectId,
        classId: p.classId,
        subject: p.subjectName.trim(),
        cls: label(p.className, p.classSection),
      }))
      .sort((a, b) => a.subject.localeCompare(b.subject) || a.cls.localeCompare(b.cls));

    // Every teacher of the school can be chosen as Head of Department.
    const hodChoices = await db
      .select({ id: teachers.id, name: teachers.name })
      .from(teachers)
      .orderBy(asc(teachers.name));

    return Response.json({
      ...base,
      teacher: { id: teacher.id, name: teacher.name },
      assignments,
      hodChoices,
    });
  } catch (e) {
    return dbErrorResponse(e, "load logbook data");
  }
}
