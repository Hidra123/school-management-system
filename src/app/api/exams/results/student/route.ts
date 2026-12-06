import { and, asc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { classes, exams, grades, students, subjects } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { loadGradingScale } from "@/lib/gradingScaleServer";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { divisionResult, gradeRemark, scoreToGrade, scoreToPoint } from "@/lib/examGrading";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "exams.results");
  if (err) return err;

  try {
    const url = new URL(req.url);
    const studentId = Number(url.searchParams.get("studentId"));
    const examId = Number(url.searchParams.get("examId"));
    if (!Number.isFinite(studentId) || !Number.isFinite(examId)) {
      return Response.json({ error: "studentId and examId are required." }, { status: 400 });
    }

    const [student] = await db.select().from(students).where(eq(students.id, studentId)).limit(1);
    if (!student) return Response.json({ error: "Student not found." }, { status: 404 });
    const [exam] = await db.select().from(exams).where(eq(exams.id, examId)).limit(1);
    if (!exam) return Response.json({ error: "Examination not found." }, { status: 404 });
    const scale = await loadGradingScale(exam.academicYear);

    let className = "—";
    let section = "";
    if (student.classId) {
      const [cls] = await db.select().from(classes).where(eq(classes.id, student.classId)).limit(1);
      if (cls) {
        className = cls.name;
        section = cls.section;
      }
    }

    const rows = await db
      .select({ subjectId: grades.subjectId, score: grades.score, subjectName: subjects.name, subjectCode: subjects.code })
      .from(grades)
      .innerJoin(subjects, eq(grades.subjectId, subjects.id))
      .where(and(eq(grades.examId, examId), eq(grades.studentId, studentId), isNotNull(grades.score)))
      .orderBy(asc(subjects.name));

    // NULL scores (did not sit) are "no score": left out, never counted as 0.
    const subjectRows = rows.flatMap((r) => (r.score === null ? [] : [{ ...r, score: r.score }])).map((r) => {
      const grade = scoreToGrade(r.score, scale);
      return {
        subjectId: r.subjectId,
        subjectName: r.subjectName,
        subjectCode: r.subjectCode,
        score: r.score,
        grade,
        remark: gradeRemark(grade),
        points: scoreToPoint(r.score, scale),
      };
    });

    const total = subjectRows.reduce((s, r) => s + r.score, 0);
    const average = subjectRows.length > 0 ? total / subjectRows.length : 0;
    // Division and Points use the best N subjects (see divisionResult).
    const { totalPoints, division } = divisionResult(subjectRows.map((r) => r.points), scale);
    const overallGrade = scoreToGrade(average, scale);

    // ----- Position within class for this exam (rank by total points, then total score) -----
    let position = 1;
    let outOf = 1;
    if (student.classId) {
      const classmates = await db.select({ id: students.id }).from(students).where(eq(students.classId, student.classId));
      const classmateIds = classmates.map((c) => c.id);
      const classGrades =
        classmateIds.length === 0
          ? []
          : await db
              .select({ studentId: grades.studentId, score: grades.score })
              .from(grades)
              .where(and(eq(grades.examId, examId), isNotNull(grades.score)));
      const byStudent = new Map<number, { totalScore: number; points: number[] }>();
      for (const cid of classmateIds) byStudent.set(cid, { totalScore: 0, points: [] });
      for (const g of classGrades) {
        const bucket = byStudent.get(g.studentId);
        if (!bucket) continue;
        if (g.score === null) continue;
        bucket.totalScore += g.score;
        bucket.points.push(scoreToPoint(g.score, scale));
      }
      const ranked = Array.from(byStudent.entries())
        .filter(([, v]) => v.points.length > 0)
        .map(([id, v]) => ({ id, totalScore: v.totalScore, rankPoints: divisionResult(v.points, scale).rankPoints }))
        .sort((a, b) => a.rankPoints - b.rankPoints || b.totalScore - a.totalScore);
      outOf = ranked.length;
      const idx = ranked.findIndex((r) => r.id === studentId);
      position = idx >= 0 ? idx + 1 : ranked.length + 1;
    }

    return Response.json({
      student: { id: student.id, name: student.name, gender: student.gender, admissionNo: student.admissionNo },
      className,
      section,
      examName: exam.name,
      examType: exam.examType,
      academicYear: exam.academicYear,
      subjectRows,
      total,
      average: Math.round(average * 100) / 100,
      overallGrade,
      division,
      position,
      outOf,
    });
  } catch (e) {
    return dbErrorResponse(e, "generate the student's report card");
  }
}
