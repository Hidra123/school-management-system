import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classes } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { getTeacherByUserId } from "@/lib/teachers";

export const dynamic = "force-dynamic";

/** Classes the logged-in Class Teacher may fill behaviour for (admin: all classes). */
export async function GET() {
  const user = await getSessionUser();
  const err = requirePermission(user, "behavior.manage");
  if (err) return err;

  try {
    const select = { id: classes.id, name: classes.name, section: classes.section };
    if (user!.role === "admin") {
      return Response.json(await db.select(select).from(classes).orderBy(asc(classes.name)));
    }
    const teacher = await getTeacherByUserId(user!.id);
    if (!teacher) return Response.json([]);
    const rows = await db
      .select(select)
      .from(classes)
      .where(eq(classes.classTeacherId, teacher.id))
      .orderBy(asc(classes.name));
    return Response.json(rows);
  } catch (e) {
    return dbErrorResponse(e, "load your classes");
  }
}
