import { asc, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { teachers } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Teachers (with a login account) that can be chosen as Class Teacher in Manage Classes. */
export async function GET() {
  const user = await getSessionUser();
  const err = requirePermission(user, "classes.manage");
  if (err) return err;

  try {
    const rows = await db
      .select({ id: teachers.id, name: teachers.name })
      .from(teachers)
      .where(isNotNull(teachers.userId))
      .orderBy(asc(teachers.name));
    return Response.json(rows);
  } catch (e) {
    return dbErrorResponse(e, "load teachers");
  }
}
