import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { exampleAdmissionNumbers, getAdmissionFormat, sanitizeFormat } from "@/lib/admissionNo";
import { dbErrorResponse } from "@/lib/apiError";
import { ensureAppSettings } from "@/lib/approvals";
import { getSessionUser, requirePermission } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Admission number format. Same people who admit students (students.create) may read and change it. */
export async function GET() {
  const user = await getSessionUser();
  const err = requirePermission(user, "students.create");
  if (err) return err;

  try {
    const format = await getAdmissionFormat();
    return Response.json({ ...format, examples: exampleAdmissionNumbers(format) });
  } catch (e) {
    return dbErrorResponse(e, "load admission number settings");
  }
}

export async function PUT(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "students.create");
  if (err) return err;

  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ error: "Invalid request data." }, { status: 400 });

  try {
    const format = sanitizeFormat(body);
    const existing = await ensureAppSettings();
    await db
      .update(appSettings)
      .set({
        admissionPrefix: format.prefix,
        admissionSeparator: format.separator,
        admissionDigits: format.digits,
        admissionStart: format.start,
        updatedAt: new Date(),
      })
      .where(eq(appSettings.id, existing.id));
    return Response.json({ ...format, examples: exampleAdmissionNumbers(format) });
  } catch (e) {
    return dbErrorResponse(e, "save admission number settings");
  }
}
