import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { subjectLogbookEntries, subjectLogbooks, teachers } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";
import {
  fail,
  findLogbook,
  getActiveAcademicYear,
  getOrCreateLogbook,
  positiveInt,
  requireOwnPair,
  toLogbookEntry,
} from "@/lib/logbookServer";

export const dynamic = "force-dynamic";

/**
 * GET /api/logbook?subjectId=&classId=
 * The logged-in teacher's logbook for one subject + class (active academic year).
 * Nothing is created here: the logbook row is created on the first write.
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "logbook.view");
  if (err) return err;

  try {
    const url = new URL(req.url);
    const subjectId = positiveInt(url.searchParams.get("subjectId"));
    const classId = positiveInt(url.searchParams.get("classId"));
    if (!subjectId || !classId) return fail("Select a subject and class.");

    const own = await requireOwnPair(user!, subjectId, classId);
    if ("response" in own) return own.response;

    const academicYear = await getActiveAcademicYear();
    const logbook = await findLogbook(own.teacherId, subjectId, classId, academicYear);
    if (!logbook) {
      return Response.json({ logbookId: null, academicYear, hodTeacherId: null, entries: [] });
    }

    const rows = await db
      .select()
      .from(subjectLogbookEntries)
      .where(eq(subjectLogbookEntries.logbookId, logbook.id))
      .orderBy(asc(subjectLogbookEntries.sortOrder), asc(subjectLogbookEntries.id));

    return Response.json({
      logbookId: logbook.id,
      academicYear,
      hodTeacherId: logbook.hodTeacherId,
      entries: rows.map(toLogbookEntry),
    });
  } catch (e) {
    return dbErrorResponse(e, "load logbook");
  }
}

/**
 * PUT /api/logbook  { subjectId, classId, hodTeacherId: number | null }
 * Saves the Head of Department chosen for this logbook.
 */
export async function PUT(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "logbook.view");
  if (err) return err;

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return fail("Invalid request.");

    const subjectId = positiveInt(body.subjectId);
    const classId = positiveInt(body.classId);
    if (!subjectId || !classId) return fail("Select a subject and class.");

    let hodTeacherId: number | null = null;
    if (body.hodTeacherId !== null && body.hodTeacherId !== undefined && body.hodTeacherId !== "") {
      hodTeacherId = positiveInt(body.hodTeacherId);
      if (!hodTeacherId) return fail("Head of Department is not valid.");
      const [hod] = await db
        .select({ id: teachers.id })
        .from(teachers)
        .where(eq(teachers.id, hodTeacherId))
        .limit(1);
      if (!hod) return fail("The selected teacher does not exist.");
    }

    const own = await requireOwnPair(user!, subjectId, classId);
    if ("response" in own) return own.response;

    const academicYear = await getActiveAcademicYear();
    const logbook = await getOrCreateLogbook(own.teacherId, subjectId, classId, academicYear);

    await db
      .update(subjectLogbooks)
      .set({ hodTeacherId, updatedAt: new Date() })
      .where(eq(subjectLogbooks.id, logbook.id));

    return Response.json({ logbookId: logbook.id, hodTeacherId });
  } catch (e) {
    return dbErrorResponse(e, "save head of department");
  }
}
