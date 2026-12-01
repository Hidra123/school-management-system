import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { subjectLogbookEntries, subjectLogbooks } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";
import {
  datesInOrder,
  fail,
  getActiveAcademicYear,
  getOrCreateLogbook,
  loadOwnedEntry,
  LOGBOOK_MAX_ENTRIES,
  parseEntryFields,
  positiveInt,
  requireOwnPair,
  requireTeacher,
  toLogbookEntry,
} from "@/lib/logbookServer";

export const dynamic = "force-dynamic";

/** POST /api/logbook/entries  { subjectId, classId, topic, subTopic, concept, dateFrom, dateTo } */
export async function POST(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "logbook.view");
  if (err) return err;

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return fail("Invalid request.");

    const subjectId = positiveInt(body.subjectId);
    const classId = positiveInt(body.classId);
    if (!subjectId || !classId) return fail("Select a subject and class.");

    const parsed = parseEntryFields(body, false);
    if ("error" in parsed) return fail(parsed.error);
    const f = parsed.fields;
    if (!datesInOrder(f.dateFrom, f.dateTo)) return fail("The TO date cannot be before the FROM date.");

    const own = await requireOwnPair(user!, subjectId, classId);
    if ("response" in own) return own.response;

    const academicYear = await getActiveAcademicYear();
    const logbook = await getOrCreateLogbook(own.teacherId, subjectId, classId, academicYear);

    const [stats] = await db
      .select({
        count: sql<number>`count(*)::int`,
        maxOrder: sql<number>`coalesce(max(${subjectLogbookEntries.sortOrder}), 0)::int`,
      })
      .from(subjectLogbookEntries)
      .where(eq(subjectLogbookEntries.logbookId, logbook.id));
    if ((stats?.count ?? 0) >= LOGBOOK_MAX_ENTRIES) return fail("This logbook has reached the maximum number of rows.");

    const [created] = await db
      .insert(subjectLogbookEntries)
      .values({
        logbookId: logbook.id,
        sortOrder: (stats?.maxOrder ?? 0) + 1,
        topic: f.topic ?? "",
        subTopic: f.subTopic ?? "",
        concept: f.concept ?? "",
        dateFrom: f.dateFrom ?? null,
        dateTo: f.dateTo ?? null,
      })
      .returning();

    await db
      .update(subjectLogbooks)
      .set({ updatedAt: new Date() })
      .where(eq(subjectLogbooks.id, logbook.id));

    return Response.json({ logbookId: logbook.id, entry: toLogbookEntry(created) }, { status: 201 });
  } catch (e) {
    return dbErrorResponse(e, "add logbook row");
  }
}

/** PATCH /api/logbook/entries  { id, ...any of topic, subTopic, concept, dateFrom, dateTo } */
export async function PATCH(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "logbook.view");
  if (err) return err;

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return fail("Invalid request.");

    const id = positiveInt(body.id);
    if (!id) return fail("Unknown row.");

    const teacher = await requireTeacher(user!);
    if ("response" in teacher) return teacher.response;

    const existing = await loadOwnedEntry(teacher.teacherId, id);
    if (!existing) return fail("Row not found.", 404);

    const parsed = parseEntryFields(body, true);
    if ("error" in parsed) return fail(parsed.error);
    const f = parsed.fields;
    if (Object.keys(f).length === 0) return fail("Nothing to change.");

    const nextFrom = f.dateFrom !== undefined ? f.dateFrom : existing.dateFrom;
    const nextTo = f.dateTo !== undefined ? f.dateTo : existing.dateTo;
    if (!datesInOrder(nextFrom, nextTo)) return fail("The TO date cannot be before the FROM date.");

    const [updated] = await db
      .update(subjectLogbookEntries)
      .set(f)
      .where(eq(subjectLogbookEntries.id, id))
      .returning();

    return Response.json({ entry: toLogbookEntry(updated) });
  } catch (e) {
    return dbErrorResponse(e, "update logbook row");
  }
}

/** DELETE /api/logbook/entries?id=123 */
export async function DELETE(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "logbook.view");
  if (err) return err;

  try {
    const id = positiveInt(new URL(req.url).searchParams.get("id"));
    if (!id) return fail("Unknown row.");

    const teacher = await requireTeacher(user!);
    if ("response" in teacher) return teacher.response;

    const existing = await loadOwnedEntry(teacher.teacherId, id);
    if (!existing) return fail("Row not found.", 404);

    await db.delete(subjectLogbookEntries).where(eq(subjectLogbookEntries.id, id));
    return Response.json({ ok: true });
  } catch (e) {
    return dbErrorResponse(e, "delete logbook row");
  }
}
