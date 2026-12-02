import { eq } from "drizzle-orm";
import { db } from "@/db";
import { students } from "@/db/schema";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { classAllowed, getTeacherScope } from "@/lib/teachers";
import { cleanStudentPhoto } from "@/lib/studentPhoto";

export const dynamic = "force-dynamic";

/**
 * Save or remove one student's photo (used by the camera button on the Students page).
 *   PUT    { studentId, photoData }  -> save (photoData = small JPEG data URL; "" removes it)
 *   DELETE { studentId }             -> remove
 * Permission: students.edit. A teacher limited to some classes can only change students of those classes.
 */

async function checkAccess(studentId: number) {
  const user = await getSessionUser();
  const err = requirePermission(user, "students.edit");
  if (err) return { error: err };

  const [existing] = await db
    .select({ id: students.id, classId: students.classId })
    .from(students)
    .where(eq(students.id, studentId))
    .limit(1);
  if (!existing) return { error: Response.json({ error: "Student not found." }, { status: 404 }) };

  const scope = await getTeacherScope(user);
  if (scope.scoped && !classAllowed(scope, existing.classId)) {
    return { error: Response.json({ error: "Student not found." }, { status: 404 }) };
  }
  return { error: null };
}

function readStudentId(body: unknown): number | null {
  const raw = (body as { studentId?: unknown } | null)?.studentId;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function PUT(req: Request) {
  const body = await req.json().catch(() => null);
  const studentId = readStudentId(body);
  if (!studentId) return Response.json({ error: "Invalid student." }, { status: 400 });

  const access = await checkAccess(studentId);
  if (access.error) return access.error;

  const photo = cleanStudentPhoto((body as { photoData?: unknown }).photoData);
  if (!photo.ok) return Response.json({ error: photo.error }, { status: 400 });

  try {
    await db.update(students).set({ photoData: photo.value }).where(eq(students.id, studentId));
    return Response.json({ ok: true, hasPhoto: photo.value !== "" });
  } catch {
    return Response.json({ error: "Could not save the photo. Please try again." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const body = await req.json().catch(() => null);
  const studentId = readStudentId(body);
  if (!studentId) return Response.json({ error: "Invalid student." }, { status: 400 });

  const access = await checkAccess(studentId);
  if (access.error) return access.error;

  try {
    await db.update(students).set({ photoData: "" }).where(eq(students.id, studentId));
    return Response.json({ ok: true, hasPhoto: false });
  } catch {
    return Response.json({ error: "Could not remove the photo. Please try again." }, { status: 500 });
  }
}
