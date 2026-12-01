import { count } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, classes, students, subjects, teachers } from "@/db/schema";
import { readSchoolLogos } from "@/lib/schoolLogos";

export const dynamic = "force-dynamic";

/**
 * Public, read-only data for the Welcome page (/welcome).
 * It returns ONLY totals and the public school identity.
 * No names, no contacts, no passwords, no settings values.
 */
export async function GET() {
  try {
    const [studentRow] = await db.select({ n: count() }).from(students);
    const [teacherRow] = await db.select({ n: count() }).from(teachers);
    const [classRow] = await db.select({ n: count() }).from(classes);
    const [subjectRow] = await db.select({ n: count() }).from(subjects);
    const [settings] = await db.select().from(appSettings).limit(1);

    let logo = "";
    if (settings) {
      try {
        logo = readSchoolLogos(settings.logoData).left;
      } catch {
        logo = "";
      }
    }

    return Response.json(
      {
        schoolName: settings?.schoolName ?? "",
        councilName: settings?.councilName ?? "",
        motto: settings?.motto ?? "",
        logo,
        counts: {
          students: studentRow?.n ?? 0,
          teachers: teacherRow?.n ?? 0,
          classes: classRow?.n ?? 0,
          subjects: subjectRow?.n ?? 0,
        },
      },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
    );
  } catch {
    return Response.json({ error: "Unavailable" }, { status: 500 });
  }
}
