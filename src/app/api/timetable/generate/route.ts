import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classes, subjects, teacherSubjectClasses, teachers, timetableSlots } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { getActiveYear } from "@/lib/activeYear";
import { getSessionUser, requireAuth } from "@/lib/auth";
import { generateTimetable } from "@/lib/timetableGenerator";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * POST /api/timetable/generate
 * Academic Master only. Rebuilds the WHOLE timetable of the active academic year
 * from the teacher x subject x class assignments (teacher_subject_classes).
 * Nothing is saved unless every assigned subject got 100% of its weekly periods.
 * Manual editing of single slots keeps working afterwards.
 */
export async function POST() {
  const user = await getSessionUser();
  const authErr = requireAuth(user);
  if (authErr || !user) return authErr ?? Response.json({ error: "Not authenticated" }, { status: 401 });

  if (user.staffRole !== "academic_master") {
    return Response.json({ error: "Ni Academic Master tu anayeweza kutengeneza ratiba otomatiki." }, { status: 403 });
  }

  try {
    const academicYear = await getActiveYear();

    const classRows = await db
      .select({ id: classes.id, name: classes.name, section: classes.section })
      .from(classes)
      .orderBy(asc(classes.id));

    const assignmentRows = await db
      .select({
        classId: teacherSubjectClasses.classId,
        subjectId: teacherSubjectClasses.subjectId,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        teacherId: teacherSubjectClasses.teacherId,
        teacherName: teachers.name,
      })
      .from(teacherSubjectClasses)
      .innerJoin(subjects, eq(teacherSubjectClasses.subjectId, subjects.id))
      .innerJoin(teachers, eq(teacherSubjectClasses.teacherId, teachers.id));

    if (classRows.length === 0) {
      return Response.json({ error: "Hakuna madarasa kwenye mfumo." }, { status: 422 });
    }
    if (assignmentRows.length === 0) {
      return Response.json(
        { error: "Hakuna walimu waliogawiwa masomo na madarasa. Gawa kwanza kwenye Admin → Assignments." },
        { status: 422 },
      );
    }

    const result = generateTimetable(classRows, assignmentRows);
    if (!result.ok) {
      return Response.json({ error: `${result.error}\n${result.details.join("\n")}` }, { status: 422 });
    }

    // Replace the whole year atomically: either everything is saved or nothing.
    await db.transaction(async (tx) => {
      await tx.delete(timetableSlots).where(eq(timetableSlots.academicYear, academicYear));
      const rows = result.slots.map((s) => ({ ...s, academicYear }));
      for (let i = 0; i < rows.length; i += 200) {
        await tx.insert(timetableSlots).values(rows.slice(i, i + 200));
      }
    });

    return Response.json({
      ok: true,
      academicYear,
      attempts: result.summary.attempts,
      subjectPeriods: result.summary.subjectPeriods,
      psPeriods: result.summary.psPeriods,
      perClass: result.summary.perClass,
      warnings: result.warnings,
    });
  } catch (e) {
    return dbErrorResponse(e, "generate timetable");
  }
}
