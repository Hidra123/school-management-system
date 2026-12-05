import { db } from "@/db";
import { appSettings } from "@/db/schema";

export const dynamic = "force-dynamic";

/**
 * Public and tiny: only the school name and motto, for the login page and the sidebar.
 * (No logos, signatures, passwords or settings values.)
 */
export async function GET() {
  try {
    const [row] = await db.select({ schoolName: appSettings.schoolName, motto: appSettings.motto }).from(appSettings).limit(1);
    return Response.json(
      { schoolName: row?.schoolName ?? "", motto: row?.motto ?? "" },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
    );
  } catch {
    return Response.json({ schoolName: "", motto: "" });
  }
}
