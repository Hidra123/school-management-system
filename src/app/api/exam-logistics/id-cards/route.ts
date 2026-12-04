import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { academicYears, classes, students } from "@/db/schema";
import { idCardClassExpiry } from "@/db/idCardSchema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { planRegNumbers } from "@/lib/idCardRules";
import { loadIdCardSettings } from "@/lib/idCardSettings";
import { sortForExamNumbers } from "@/lib/examNumber";

export const dynamic = "force-dynamic";

/**
 * Data for the Student ID Cards tab (Exam Logistics).
 *   GET /api/exam-logistics/id-cards            -> { academicYear, classes: [{ id, name, section, studentCount }] }
 *   GET /api/exam-logistics/id-cards?classId=5  -> same, plus { footerText, expiry: { validityYears, expiryDate } | null,
 *                                                    students: [{ id, name, gender, admissionNo, registrationNo, dateOfBirth, enrollmentDate, className, photoData }] }
 * Students without a Registration Number get one here (girls first, then boys, A to Z); it never changes afterwards.
 * Photos are sent only when a class is chosen, so the class list stays small.
 * School name, logos and header lines come from /api/school-settings (the tab loads them itself).
 * Permission: examlogistics.manage (Admin + Academic).
 */
type RosterRow = {
  id: number;
  name: string;
  gender: "male" | "female";
  admissionNo: string;
  registrationNo: string;
  dateOfBirth: string | null;
  enrollmentDate: string | null;
  photoData: string;
};

/** Gives a Registration Number to every student in the roster who has none. Returns the roster with numbers filled in. */
async function ensureRegistrationNumbers(roster: RosterRow[]): Promise<RosterRow[]> {
  const missing = roster.filter((s) => !s.registrationNo);
  if (missing.length === 0) return roster;

  const { format } = await loadIdCardSettings();
  const fallbackYear = String(new Date().getFullYear());
  const given = new Map<number, string>();

  await db.transaction(async (tx) => {
    // One at a time: two people opening the tab together must not get the same numbers.
    await tx.execute(sql`select pg_advisory_xact_lock(7102)`);
    const fresh = await tx
      .select({ id: students.id, registrationNo: students.registrationNo })
      .from(students)
      .where(inArray(students.id, missing.map((m) => m.id)));
    const stillMissing = new Set(fresh.filter((f) => !f.registrationNo).map((f) => f.id));
    const todo = sortForExamNumbers(missing.filter((m) => stillMissing.has(m.id)));
    if (todo.length > 0) {
      const used = await tx.select({ no: students.registrationNo }).from(students).where(sql`${students.registrationNo} <> ''`);
      const plan = planRegNumbers(
        todo.map((s) => ({ id: s.id, year: (s.enrollmentDate ?? "").slice(0, 4) || fallbackYear })),
        format,
        used.map((u) => u.no),
      );
      for (const p of plan) {
        await tx.update(students).set({ registrationNo: p.registrationNo }).where(and(eq(students.id, p.id), eq(students.registrationNo, "")));
        given.set(p.id, p.registrationNo);
      }
    }
    // Numbers given by someone else a moment ago.
    for (const f of fresh) if (f.registrationNo) given.set(f.id, f.registrationNo);
  });

  return roster.map((s) => (s.registrationNo ? s : { ...s, registrationNo: given.get(s.id) ?? "" }));
}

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
        registrationNo: students.registrationNo,
        dateOfBirth: students.dateOfBirth,
        enrollmentDate: students.enrollmentDate,
        photoData: students.photoData,
      })
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.admissionStatus, "approved")))
      .orderBy(asc(students.name));

    const withNumbers = await ensureRegistrationNumbers(roster);
    const { footerText } = await loadIdCardSettings();
    const [expiry] = await db
      .select({ validityYears: idCardClassExpiry.validityYears, expiryDate: idCardClassExpiry.expiryDate })
      .from(idCardClassExpiry)
      .where(eq(idCardClassExpiry.classId, classId))
      .limit(1);

    return Response.json({
      academicYear,
      classes: classRows,
      footerText,
      expiry: expiry ?? null,
      students: withNumbers.map((s) => ({ ...s, className })),
    });
  } catch (e) {
    return dbErrorResponse(e, "load ID card data");
  }
}
