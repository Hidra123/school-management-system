import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, examNumbers, students, subjects } from "@/db/schema";
import { sittingPlanRooms, sittingPlanSeats, sittingPlans } from "@/db/sittingPlanSchema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";
import {
  DEFAULT_AISLE_EVERY,
  DOOR_POSITIONS,
  MAX_PER_ROOM,
  TABLE_POSITIONS,
  assignSeats,
  isSittingPlanClass,
  roomRows,
  roomStudents,
  sortByExamNumber,
  splitColumns,
  validateRooms,
  type DoorPosition,
  type RoomConfig,
  type TablePosition,
} from "@/lib/sittingPlan";

export const dynamic = "force-dynamic";

/**
 * Sitting Plan (Exam Logistics). Permission: examlogistics.manage. Form 2 and Form 4 only; each class has its own plan.
 *   GET /api/exam-logistics/sitting-plan             -> { maxPerRoom, classes: [{ id, name, section, studentCount, numberedCount, hasPlan }], subjects: [{ id, name, code }] }
 *   GET /api/exam-logistics/sitting-plan?classId=5   -> same, plus { students: [{ id, name, gender, examNumber|null }],
 *                                                        saved: { updatedAt, examTitle, examBoard, examName, district, centreNo,
 *                                                                 rooms: [{ roomNo, studentCount, colCounts, aisleEvery, door, table, seats: [{ row, col, studentId }] }] } | null }
 *   PUT { classId, examTitle?, examBoard?, examName?, district?, centreNo?, rooms: [{ colCounts: [7,8,8,8,9], aisleEvery, door, table }] }
 *       -> checks the rooms, seats the students (examination number order, snaking through the columns) and replaces the class's saved plan
 */

function toRoomConfig(raw: unknown): RoomConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const door = String(r.door);
  const table = String(r.table);
  if (!(DOOR_POSITIONS as readonly string[]).includes(door) || !(TABLE_POSITIONS as readonly string[]).includes(table)) return null;
  if (!Array.isArray(r.colCounts)) return null;
  return {
    colCounts: r.colCounts.map((n) => Number(n)),
    aisleEvery: r.aisleEvery === undefined ? DEFAULT_AISLE_EVERY : Number(r.aisleEvery),
    door: door as DoorPosition,
    table: table as TablePosition,
  };
}

/** "7,8,8,8,9" -> [7,8,8,8,9]; plans saved before columns had their own seats fall back to an even split. */
function savedColCounts(text: string, studentCount: number, cols: number): number[] {
  const parsed = text
    .split(",")
    .map((n) => Number(n))
    .filter((n) => Number.isInteger(n) && n > 0);
  return parsed.length > 0 ? parsed : splitColumns(studentCount, cols);
}

export async function GET(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "examlogistics.manage");
  if (err) return err;

  const classIdParam = new URL(req.url).searchParams.get("classId");
  const classId = classIdParam === null ? null : Number(classIdParam);
  if (classId !== null && (!Number.isInteger(classId) || classId <= 0)) {
    return Response.json({ error: "Invalid class." }, { status: 400 });
  }

  try {
    const allClasses = await db
      .select({
        id: classes.id,
        name: classes.name,
        section: classes.section,
        studentCount: sql<number>`count(${students.id})::int`,
        numberedCount: sql<number>`count(${examNumbers.id})::int`,
      })
      .from(classes)
      .leftJoin(students, and(eq(students.classId, classes.id), eq(students.admissionStatus, "approved")))
      .leftJoin(examNumbers, eq(examNumbers.studentId, students.id))
      .groupBy(classes.id, classes.name, classes.section)
      .orderBy(asc(classes.name), asc(classes.section));
    const eligible = allClasses.filter((c) => isSittingPlanClass(c.name));

    const planRows = await db.select({ classId: sittingPlans.classId }).from(sittingPlans);
    const withPlan = new Set(planRows.map((p) => p.classId));
    const classList = eligible.map((c) => ({ ...c, hasPlan: withPlan.has(c.id) }));
    const subjectList = await db.select({ id: subjects.id, name: subjects.name, code: subjects.code }).from(subjects).orderBy(asc(subjects.name));

    if (classId === null) return Response.json({ maxPerRoom: MAX_PER_ROOM, classes: classList, subjects: subjectList });

    if (!eligible.some((c) => c.id === classId)) {
      return Response.json({ error: "Sitting plans are only for Form 2 and Form 4." }, { status: 404 });
    }

    const roster = await db
      .select({ id: students.id, name: students.name, gender: students.gender, examNumber: examNumbers.examNumber })
      .from(students)
      .leftJoin(examNumbers, eq(examNumbers.studentId, students.id))
      .where(and(eq(students.classId, classId), eq(students.admissionStatus, "approved")))
      .orderBy(asc(students.name));

    let saved: {
      updatedAt: Date;
      examTitle: string;
      examBoard: string;
      examName: string;
      district: string;
      centreNo: string;
      rooms: { roomNo: number; studentCount: number; colCounts: number[]; aisleEvery: number; door: string; table: string; seats: { row: number; col: number; studentId: number }[] }[];
    } | null = null;

    const [plan] = await db.select().from(sittingPlans).where(eq(sittingPlans.classId, classId)).limit(1);
    if (plan) {
      const roomRows = await db.select().from(sittingPlanRooms).where(eq(sittingPlanRooms.planId, plan.id)).orderBy(asc(sittingPlanRooms.roomNo));
      const seatRows =
        roomRows.length > 0
          ? await db.select().from(sittingPlanSeats).where(inArray(sittingPlanSeats.roomId, roomRows.map((r) => r.id)))
          : [];
      saved = {
        updatedAt: plan.updatedAt,
        examTitle: plan.examTitle,
        examBoard: plan.examBoard,
        examName: plan.examName,
        district: plan.district,
        centreNo: plan.centreNo,
        rooms: roomRows.map((r) => ({
          roomNo: r.roomNo,
          studentCount: r.studentCount,
          colCounts: savedColCounts(r.colCounts, r.studentCount, r.colsCount),
          aisleEvery: r.aisleEvery,
          door: r.doorPosition,
          table: r.tablePosition,
          seats: seatRows.filter((s) => s.roomId === r.id).map((s) => ({ row: s.rowNo, col: s.colNo, studentId: s.studentId })),
        })),
      };
    }

    return Response.json({ maxPerRoom: MAX_PER_ROOM, classes: classList, subjects: subjectList, students: roster, saved });
  } catch (e) {
    return dbErrorResponse(e, "load sitting plan");
  }
}

export async function PUT(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "examlogistics.manage");
  if (err) return err;

  const body = (await req.json().catch(() => null)) as { classId?: unknown; rooms?: unknown; examTitle?: unknown; examBoard?: unknown; examName?: unknown; district?: unknown; centreNo?: unknown } | null;
  const classId = Number(body?.classId);
  if (!body || !Number.isInteger(classId) || classId <= 0 || !Array.isArray(body.rooms)) {
    return Response.json({ error: "Invalid request data." }, { status: 400 });
  }
  const rooms: RoomConfig[] = [];
  for (const raw of body.rooms) {
    const r = toRoomConfig(raw);
    if (!r) return Response.json({ error: "Invalid room settings." }, { status: 400 });
    rooms.push(r);
  }

  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const examTitle = text(body.examTitle, 150);
  const examBoard = text(body.examBoard, 60);
  const examName = text(body.examName, 150);
  const district = text(body.district, 100);
  const centreNo = text(body.centreNo, 30);

  try {
    const [cls] = await db.select({ id: classes.id, name: classes.name }).from(classes).where(eq(classes.id, classId)).limit(1);
    if (!cls) return Response.json({ error: "Class not found." }, { status: 404 });
    if (!isSittingPlanClass(cls.name)) return Response.json({ error: "Sitting plans are only for Form 2 and Form 4." }, { status: 400 });

    const roster = await db
      .select({ id: students.id, examNumber: examNumbers.examNumber })
      .from(students)
      .leftJoin(examNumbers, eq(examNumbers.studentId, students.id))
      .where(and(eq(students.classId, classId), eq(students.admissionStatus, "approved")));
    if (roster.length === 0) return Response.json({ error: "This class has no students." }, { status: 400 });

    const withNumbers = roster.filter((s): s is { id: number; examNumber: string } => !!s.examNumber);
    if (withNumbers.length < roster.length) {
      return Response.json({ error: `${roster.length - withNumbers.length} students have no examination number. Generate the numbers first.` }, { status: 409 });
    }

    const problem = validateRooms(rooms, roster.length);
    if (problem) return Response.json({ error: problem }, { status: 400 });

    const seatsByRoom = assignSeats(sortByExamNumber(withNumbers), rooms);

    await db.transaction(async (tx) => {
      await tx.delete(sittingPlans).where(eq(sittingPlans.classId, classId)); // rooms and seats go with it
      await tx.delete(sittingPlanSeats).where(inArray(sittingPlanSeats.studentId, roster.map((s) => s.id)));
      const [plan] = await tx.insert(sittingPlans).values({ classId, examTitle, examBoard, examName, district, centreNo }).returning({ id: sittingPlans.id });
      for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        const [room] = await tx
          .insert(sittingPlanRooms)
          .values({ planId: plan.id, roomNo: i + 1, studentCount: roomStudents(r), rowsCount: roomRows(r), colsCount: r.colCounts.length, colCounts: r.colCounts.join(","), aisleEvery: r.aisleEvery, doorPosition: r.door, tablePosition: r.table })
          .returning({ id: sittingPlanRooms.id });
        if (seatsByRoom[i].length > 0) {
          await tx.insert(sittingPlanSeats).values(seatsByRoom[i].map((s) => ({ roomId: room.id, studentId: s.studentId, rowNo: s.row, colNo: s.col })));
        }
      }
    });

    return Response.json({ ok: true, rooms: rooms.length });
  } catch (e) {
    return dbErrorResponse(e, "save sitting plan");
  }
}
