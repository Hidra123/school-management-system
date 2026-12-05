import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { academicYears } from "@/db/schema";

/**
 * The current academic year, read from the database (academic_years.is_active).
 * If none is marked active it uses the latest year on record; if there are no
 * years at all it uses the current calendar year.
 */
export async function getActiveYear(): Promise<string> {
  try {
    const [active] = await db.select({ year: academicYears.year }).from(academicYears).where(eq(academicYears.isActive, true)).limit(1);
    if (active) return active.year;
    const [latest] = await db.select({ year: academicYears.year }).from(academicYears).orderBy(desc(academicYears.year)).limit(1);
    if (latest) return latest.year;
  } catch {
    // The route's own database calls will report the real error.
  }
  return String(new Date().getFullYear());
}
