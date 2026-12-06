import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  academicYears,
  classes,
  examClasses,
  exams,
  grades,
  students,
  subjects,
  teacherSubjectClasses,
} from "@/db/schema";
import { getActiveYear } from "@/lib/activeYear";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { scoreToGrade, type Grade } from "@/lib/examGrading";
import { loadGradingScale } from "@/lib/gradingScaleServer";
import { getTeacherByUserId } from "@/lib/teachers";

export const dynamic = "force-dynamic";

type Dist = Record<Grade, number>;

/**
 * "My Submission Report": a personal progress report for the logged-in teacher.
 * Only the subject + class pairs assigned to THIS teacher are included, so a
 * teacher never sees another teacher's results. No student names are returned.
 * (grades has no teacher column, so "mine" = my assigned subject + class.)
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "grades.report");
  if (err) return err;

  try {
    const activeYear = await getActiveYear();
    const yearParam = new URL(req.url).searchParams.get("year")?.trim();
    const year = yearParam || activeYear;

    const yearRows = await db.select({ year: academicYears.year }).from(academicYears).orderBy(desc(academicYears.year));
    const years = yearRows.map((y) => y.year);
    if (!years.includes(year)) years.unshift(year);

    const empty = { year, years, teacherName: user!.name, exams: [], rows: [] };

    const teacher = await getTeacherByUserId(user!.id);
    if (!teacher) return Response.json(empty);

    // ---- My assignments (subject + class) ----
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
    if (pairs.length === 0) return Response.json(empty);

    // ---- Exams visible to teachers for the year ----
    const examRows = await db
      .select({ id: exams.id, name: exams.name, examType: exams.examType })
      .from(exams)
      .where(and(eq(exams.academicYear, year), eq(exams.status, "active"), eq(exams.approvalStatus, "approved")))
      .orderBy(asc(exams.startDate), asc(exams.id));
    if (examRows.length === 0) return Response.json(empty);
    const examIds = examRows.map((e) => e.id);

    const links = await db.select().from(examClasses).where(inArray(examClasses.examId, examIds));
    const examClassMap = new Map<number, Set<number>>();
    for (const l of links) {
      if (!examClassMap.has(l.examId)) examClassMap.set(l.examId, new Set());
      examClassMap.get(l.examId)!.add(l.classId);
    }

    // ---- Student counts per class (approved only) ----
    const classIds = [...new Set(pairs.map((p) => p.classId))];
    const subjectIds = [...new Set(pairs.map((p) => p.subjectId))];
    const stuCounts = await db
      .select({ classId: students.classId, n: sql<number>`count(*)::int` })
      .from(students)
      .where(and(inArray(students.classId, classIds), eq(students.admissionStatus, "approved")))
      .groupBy(students.classId);
    const studentsByClass = new Map<number, number>();
    for (const s of stuCounts) if (s.classId !== null) studentsByClass.set(s.classId, s.n);

    // ---- Scores for my subjects + classes (grouped in memory) ----
    const scoreRows = await db
      .select({
        examId: grades.examId,
        subjectId: grades.subjectId,
        classId: students.classId,
        studentId: grades.studentId,
        score: grades.score,
      })
      .from(grades)
      .innerJoin(students, eq(grades.studentId, students.id))
      .where(
        and(
          inArray(grades.examId, examIds),
          inArray(grades.subjectId, subjectIds),
          inArray(students.classId, classIds),
          eq(students.admissionStatus, "approved"),
        ),
      );
    const key = (examId: number, classId: number, subjectId: number) => `${examId}|${classId}|${subjectId}`;
    const scoreMap = new Map<string, Map<number, number>>(); // key -> studentId -> score
    for (const r of scoreRows) {
      if (r.examId === null || r.classId === null) continue;
      const k = key(r.examId, r.classId, r.subjectId);
      if (!scoreMap.has(k)) scoreMap.set(k, new Map());
      scoreMap.get(k)!.set(r.studentId, r.score);
    }

    const scale = await loadGradingScale(year);
    const label = (name: string, section: string) => (section.trim() ? `${name.trim()} ${section.trim()}` : name.trim());

    type Row = {
      examId: number; examName: string; examType: string;
      classId: number; className: string; subjectId: number; subjectName: string;
      students: number; submitted: number; state: "done" | "partial" | "pending";
      average: number | null; passRate: number | null; dist: Dist;
      prevAverage: number | null; change: number | null;
    };
    const rows: Row[] = [];
    const lastAvg = new Map<string, number>(); // "class|subject" -> average of the previous exam with scores

    for (const exam of examRows) {
      const only = examClassMap.get(exam.id);
      for (const p of pairs) {
        if (only && only.size > 0 && !only.has(p.classId)) continue;
        const total = studentsByClass.get(p.classId) ?? 0;
        const scores = [...(scoreMap.get(key(exam.id, p.classId, p.subjectId))?.values() ?? [])];
        const submitted = scores.length;
        const dist: Dist = { A: 0, B: 0, C: 0, D: 0, F: 0 };
        let average: number | null = null;
        let passRate: number | null = null;
        if (submitted > 0) {
          for (const sc of scores) dist[scoreToGrade(sc, scale)]++;
          average = Math.round((scores.reduce((a, b) => a + b, 0) / submitted) * 10) / 10;
          passRate = Math.round(((submitted - dist.F) / submitted) * 100);
        }
        const pk = `${p.classId}|${p.subjectId}`;
        const prevAverage = lastAvg.get(pk) ?? null;
        const change = average !== null && prevAverage !== null ? Math.round((average - prevAverage) * 10) / 10 : null;
        if (average !== null) lastAvg.set(pk, average);

        rows.push({
          examId: exam.id, examName: exam.name, examType: exam.examType,
          classId: p.classId, className: label(p.className, p.classSection),
          subjectId: p.subjectId, subjectName: p.subjectName.trim(),
          students: total, submitted,
          state: submitted === 0 ? "pending" : submitted < total ? "partial" : "done",
          average, passRate, dist, prevAverage, change,
        });
      }
    }

    rows.sort(
      (a, b) =>
        a.examId - b.examId || a.subjectName.localeCompare(b.subjectName) || a.className.localeCompare(b.className),
    );
    return Response.json({ year, years, teacherName: teacher.name, exams: examRows, rows });
  } catch (e) {
    return dbErrorResponse(e, "load my submission report");
  }
}
