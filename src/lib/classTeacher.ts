import { eq } from "drizzle-orm";
import { db } from "@/db";
import { teachers } from "@/db/schema";

/**
 * Validates the "class teacher" sent from Manage Classes.
 * Empty / null means "no class teacher". Otherwise it must be an existing teacher.
 */
export async function resolveClassTeacherId(
  value: unknown,
): Promise<{ ok: true; id: number | null } | { ok: false; error: string }> {
  if (value === null || value === "") return { ok: true, id: null };
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Invalid class teacher." };
  const [row] = await db.select({ id: teachers.id }).from(teachers).where(eq(teachers.id, id)).limit(1);
  if (!row) return { ok: false, error: "Class teacher not found." };
  return { ok: true, id };
}
