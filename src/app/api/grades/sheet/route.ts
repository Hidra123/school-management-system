import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  classes,
  examClasses,
  exams,
  grades,
  students,
  subjects,
  teacherSubjectClasses,
  teachers,
} from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { gradeRemark, gradeToPoint, scoreToGrade, type Grade } from "@/lib/examGrading";
import { loadGradingScale } from "@/lib/gradingScaleServer";
import { getTeacherByUserId } from "@/lib/teachers";

export const dynamic = "force-dynamic";

const label = (name: string, section: string) => (section.trim() ? `${name.trim()} ${section.trim()}` : name.trim());
const GRADES: Grade[] = ["A", "B", "C", "D", "F"];

/**
 * Submission Report.
 *  - GET (no params)            → the selectors: my classes + the active exams.
 *  - GET ?classId=&examId=      → the class score sheet for that exam.
 * Scope: EVERY teacher (Subject Teacher or Class Teacher) sees ONLY the subjects
 * assigned to him in that class — the report is for self-assessment, not for watching
 * other teachers. The Class Teacher still sees his own class in the list.
 * Admin sees everything. The Academic Master keeps the previous behaviour (unchanged).
 * Nobody sees a class they have no link to.
 * Scores: 0 is a real score; NULL (no score) is shown as missing. Every registered
 * student of the class is counted either way.
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "grades.report");
  if (err) return err;

  try {
    const url = new URL(req.url);
    const classId = Number(url.searchParams.get("classId"));
    const examId = Number(url.searchParams.get("examId"));
    const isAdmin = user!.role === "admin";
    const teacher = isAdmin ? null : await getTeacherByUserId(user!.id);

    // ---- my pairs + the classes I lead ----
    const myPairs = teacher
      ? await db
          .select({ classId: teacherSubjectClasses.classId, subjectId: teacherSubjectClasses.subjectId })
          .from(teacherSubjectClasses)
          .where(eq(teacherSubjectClasses.teacherId, teacher.id))
      : [];
    const led = teacher
      ? await db.select({ id: classes.id }).from(classes).where(eq(classes.classTeacherId, teacher.id))
      : [];
    const ledIds = new Set(led.map((c) => c.id));
    const myClassIds = new Set([...myPairs.map((p) => p.classId), ...ledIds]);

    // ================= selectors =================
    if (!Number.isFinite(classId) || !Number.isFinite(examId) || !classId || !examId) {
      const classRows = await db.select().from(classes).orderBy(asc(classes.name), asc(classes.section));
      const visible = classRows.filter((c) => isAdmin || myClassIds.has(c.id));
      const examRows = await db
        .select({ id: exams.id, name: exams.name, examType: exams.examType, academicYear: exams.academicYear })
        .from(exams)
        .where(and(eq(exams.status, "active"), eq(exams.approvalStatus, "approved")))
        .orderBy(asc(exams.startDate), asc(exams.id));
      const links = examRows.length
        ? await db.select().from(examClasses).where(inArray(examClasses.examId, examRows.map((e) => e.id)))
        : [];
      const appliesTo = new Map<number, number[]>();
      for (const l of links) appliesTo.set(l.examId, [...(appliesTo.get(l.examId) ?? []), l.classId]);
      return Response.json({
        classes: visible.map((c) => ({ id: c.id, name: label(c.name, c.section), isClassTeacher: ledIds.has(c.id) })),
        exams: examRows.map((e) => ({ ...e, classIds: appliesTo.get(e.id) ?? [] })),
      });
    }

    // ================= sheet =================
    if (!isAdmin && !myClassIds.has(classId)) {
      return Response.json({ error: "You are not assigned to this class." }, { status: 403 });
    }
    const [cls] = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
    const [exam] = await db.select().from(exams).where(eq(exams.id, examId)).limit(1);
    if (!cls || !exam) return Response.json({ error: "Class or examination not found." }, { status: 404 });

    // Only Admin and the Academic Master (unchanged behaviour) see every subject of a class.
    // A Class Teacher is restricted to his own assigned subjects, exactly like a Subject Teacher.
    const seesWholeClass = isAdmin || user!.staffRole === "academic_master";
    const classPairs = await db
      .select({ subjectId: teacherSubjectClasses.subjectId })
      .from(teacherSubjectClasses)
      .where(eq(teacherSubjectClasses.classId, classId));

    const roster = await db
      .select({ id: students.id, name: students.name, gender: students.gender })
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.admissionStatus, "approved")))
      .orderBy(asc(students.name));

    // Never read other teachers' scores: restrict the query itself, not just the display.
    const mySubjectIds = myPairs.filter((p) => p.classId === classId).map((p) => p.subjectId);
    const gradeRows =
      roster.length && (seesWholeClass || mySubjectIds.length)
        ? await db
            .select({ studentId: grades.studentId, subjectId: grades.subjectId, score: grades.score })
            .from(grades)
            .where(
              and(
                eq(grades.examId, examId),
                inArray(grades.studentId, roster.map((s) => s.id)),
                ...(seesWholeClass ? [] : [inArray(grades.subjectId, mySubjectIds)]),
              ),
            )
        : [];

    // Which subjects this person may see (decided here, on the server).
    const wanted = new Set<number>();
    if (seesWholeClass) {
      for (const p of classPairs) wanted.add(p.subjectId);
      for (const g of gradeRows) wanted.add(g.subjectId);
    } else {
      for (const p of myPairs) if (p.classId === classId) wanted.add(p.subjectId);
    }
    const subjectRows = wanted.size
      ? await db
          .select({ id: subjects.id, name: subjects.name, code: subjects.code })
          .from(subjects)
          .where(inArray(subjects.id, [...wanted]))
          .orderBy(asc(subjects.name))
      : [];

    const scale = await loadGradingScale(exam.academicYear);
    // NULL score rows are "no score": they are NOT put in the map, so they stay missing (never 0).
    const scoreOf = new Map<string, number>();
    for (const g of gradeRows) {
      if (wanted.has(g.subjectId) && g.score !== null) scoreOf.set(`${g.studentId}|${g.subjectId}`, g.score);
    }

    // ---- per student ----
    const students_ = roster.map((s) => {
      const scores: Record<number, number | null> = {};
      const sgrades: Record<number, Grade | null> = {};
      let sum = 0;
      let n = 0;
      for (const sub of subjectRows) {
        const v = scoreOf.get(`${s.id}|${sub.id}`);
        if (v === undefined) {
          scores[sub.id] = null;
          sgrades[sub.id] = null;
        } else {
          scores[sub.id] = v;
          sgrades[sub.id] = scoreToGrade(v, scale);
          sum += v;
          n++;
        }
      }
      const average = n ? Math.round((sum / n) * 100) / 100 : null;
      const grade = average === null ? null : scoreToGrade(average, scale);
      return {
        id: s.id, name: s.name, sex: s.gender === "female" ? "F" : "M",
        scores, grades: sgrades, sum: Math.round(sum * 10) / 10, count: n,
        average, grade, remarks: grade ? gradeRemark(grade) : "", position: 0,
      };
    });

    // Position: students with scores, by average (ties share a position).
    const ranked = students_.filter((s) => s.average !== null).sort((a, b) => (b.average ?? 0) - (a.average ?? 0));
    let pos = 0;
    ranked.forEach((s, i) => {
      if (i === 0 || s.average !== ranked[i - 1].average) pos = i + 1;
      s.position = pos;
    });
    const rows = [...ranked, ...students_.filter((s) => s.average === null)];

    // ---- class summary ----
    // Every registered student is counted (total), whether or not a score was submitted.
    const passes = ranked.filter((s) => s.grade !== "F").length;
    const gpa = ranked.length ? ranked.reduce((a, s) => a + gradeToPoint(s.grade as Grade), 0) / ranked.length : null;
    const classGrade: Grade | null =
      gpa === null ? null : gpa <= 1.5 ? "A" : gpa <= 2.5 ? "B" : gpa <= 3.5 ? "C" : gpa <= 4.5 ? "D" : "F";
    // zeroScores = number of real 0 scores (sat the exam, scored zero); NOT the same as missing.
    const zeroScores = students_.reduce(
      (a, s) => a + subjectRows.filter((sub) => s.scores[sub.id] === 0).length,
      0,
    );

    // ---- per subject analysis ----
    const analysis = subjectRows.map((sub) => {
      const dist: Record<Grade, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
      let submitted = 0; // has a score, INCLUDING zero
      let zero = 0; // scored exactly 0
      let total = 0;
      for (const s of students_) {
        const g = s.grades[sub.id];
        if (g) {
          dist[g]++;
          submitted++;
          if (s.scores[sub.id] === 0) zero++;
          total += s.scores[sub.id] ?? 0;
        }
      }
      const passRate = submitted ? Math.round(((submitted - dist.F) / submitted) * 1000) / 10 : null;
      return {
        subjectId: sub.id, dist, submitted, zero,
        missing: roster.length - submitted, // NULL / not submitted
        classSize: roster.length, passRate,
        average: submitted ? Math.round((total / submitted) * 10) / 10 : null,
      };
    });

    // Coordinator = the class teacher of the class (falls back to me).
    let coordinator = teacher?.name ?? user!.name;
    if (cls.classTeacherId) {
      const [ct] = await db.select({ name: teachers.name }).from(teachers).where(eq(teachers.id, cls.classTeacherId)).limit(1);
      if (ct) coordinator = ct.name;
    }

    return Response.json({
      className: label(cls.name, cls.section),
      exam: { id: exam.id, name: exam.name, examType: exam.examType, academicYear: exam.academicYear },
      coordinator,
      scope: seesWholeClass ? "class" : "mine",
      subjects: subjectRows,
      students: rows,
      summary: {
        total: roster.length,
        scored: ranked.length,
        unscored: roster.length - ranked.length,
        zeroScores,
        passes,
        fails: ranked.length - passes,
        gpa,
        classGrade,
      },
      analysis,
      grades: GRADES,
    });
  } catch (e) {
    return dbErrorResponse(e, "load the submission report");
  }
}
