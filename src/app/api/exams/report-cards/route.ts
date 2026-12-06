import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { classes, exams, grades, studentBehaviors, students, subjects, teachers } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { loadGradingScale } from "@/lib/gradingScaleServer";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { BEHAVIOR_CRITERIA, BEHAVIOR_LEVELS, mapToList, parseRatingsMap } from "@/lib/behavior";
import { divisionResult, gradeRemark, scoreToGrade, scoreToPoint } from "@/lib/examGrading";

export const dynamic = "force-dynamic";

/**
 * Report cards for a whole class and one exam, in a single request.
 * Behaviour is included only when the Class Teacher has SUBMITTED it (no admin approval needed).
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "exams.results");
  if (err) return err;

  const url = new URL(req.url);
  const classId = Number(url.searchParams.get("classId"));
  const examId = Number(url.searchParams.get("examId"));
  if (!Number.isInteger(classId) || !Number.isInteger(examId)) {
    return Response.json({ error: "classId and examId are required." }, { status: 400 });
  }

  try {
    const [cls] = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
    if (!cls) return Response.json({ error: "Class not found." }, { status: 404 });
    const [exam] = await db.select().from(exams).where(eq(exams.id, examId)).limit(1);
    if (!exam) return Response.json({ error: "Examination not found." }, { status: 404 });
    const scale = await loadGradingScale(exam.academicYear);

    let classTeacherName = "";
    if (cls.classTeacherId !== null) {
      const [t] = await db.select({ name: teachers.name }).from(teachers).where(eq(teachers.id, cls.classTeacherId)).limit(1);
      classTeacherName = t?.name ?? "";
    }

    const roster = await db
      .select({ id: students.id, name: students.name, gender: students.gender, admissionNo: students.admissionNo })
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.admissionStatus, "approved")))
      .orderBy(asc(students.name));
    const ids = roster.map((s) => s.id);

    const scoreRows = ids.length
      ? await db
          .select({ studentId: grades.studentId, subjectId: grades.subjectId, score: grades.score, subjectName: subjects.name })
          .from(grades)
          .innerJoin(subjects, eq(grades.subjectId, subjects.id))
          .where(and(eq(grades.examId, examId), inArray(grades.studentId, ids), isNotNull(grades.score)))
          .orderBy(asc(subjects.name))
      : [];

    const behaviorRows = ids.length
      ? await db
          .select()
          .from(studentBehaviors)
          .where(and(eq(studentBehaviors.examId, examId), eq(studentBehaviors.status, "submitted"), inArray(studentBehaviors.studentId, ids)))
      : [];
    const behaviorByStudent = new Map(behaviorRows.map((b) => [b.studentId, mapToList(parseRatingsMap(b.ratings))]));

    const built = roster
      .map((s) => {
        const subjectRows = scoreRows
          .flatMap((r) => (r.studentId === s.id && r.score !== null ? [{ ...r, score: r.score }] : []))
          .map((r) => {
            const grade = scoreToGrade(r.score, scale);
            return { subjectId: r.subjectId, subjectName: r.subjectName, score: r.score, grade, remark: gradeRemark(grade), points: scoreToPoint(r.score, scale) };
          });
        const total = subjectRows.reduce((sum, r) => sum + r.score, 0);
        // Division and Points use the best N subjects (see divisionResult).
        const { totalPoints, rankPoints, division } = divisionResult(subjectRows.map((r) => r.points), scale);
        const average = subjectRows.length > 0 ? total / subjectRows.length : 0;
        const overallGrade = scoreToGrade(average, scale);
        return {
          student: { id: s.id, name: s.name, gender: s.gender, admissionNo: s.admissionNo },
          className: cls.name,
          section: cls.section,
          examName: exam.name,
          academicYear: exam.academicYear,
          classTeacherName,
          subjectRows,
          total,
          totalPoints,
          rankPoints,
          average: Math.round(average * 100) / 100,
          overallGrade,
          overallRemark: gradeRemark(overallGrade),
          division,
          position: 0,
          outOf: 0,
          behavior: behaviorByStudent.get(s.id) ?? null,
        };
      })
      .filter((c) => c.subjectRows.length > 0);

    // Position in class: fewer points first, then higher total score (same rule as the single report).
    const ranked = [...built].sort((a, b) => a.rankPoints - b.rankPoints || b.total - a.total);
    ranked.forEach((c, i) => {
      c.position = i + 1;
      c.outOf = ranked.length;
    });

    return Response.json({
      className: cls.name,
      section: cls.section,
      examName: exam.name,
      academicYear: exam.academicYear,
      classTeacherName,
      criteria: BEHAVIOR_CRITERIA,
      levels: BEHAVIOR_LEVELS,
      withoutScores: roster.length - built.length,
      behaviorSubmitted: built.filter((c) => c.behavior !== null).length,
      cards: built,
    });
  } catch (e) {
    return dbErrorResponse(e, "generate report cards");
  }
}
