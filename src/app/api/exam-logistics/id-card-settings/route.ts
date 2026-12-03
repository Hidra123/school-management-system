import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classes } from "@/db/schema";
import { idCardClassExpiry, idCardSettings } from "@/db/idCardSchema";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requirePermission } from "@/lib/auth";
import { DEFAULT_REG_FORMAT, isValidIsoDate, sanitizeRegFormat, type RegFormat } from "@/lib/idCardRules";

export const dynamic = "force-dynamic";

/**
 * Student ID Card settings (Exam Logistics). Permission: examlogistics.manage.
 *   GET -> { format, classes: [{ id, name, section, validityYears, expiryDate }] }
 *   PUT { format: { prefix, separator, includeYear, digits, start } }          -> saves the Registration Number format
 *   PUT { expiry: { classId, validityYears|null, expiryDate|null } }           -> saves one class's validity (both empty = remove)
 */

async function loadFormat(): Promise<RegFormat> {
  const [row] = await db.select().from(idCardSettings).where(eq(idCardSettings.id, 1)).limit(1);
  if (!row) return DEFAULT_REG_FORMAT;
  return sanitizeRegFormat({
    prefix: row.regPrefix,
    separator: row.regSeparator,
    includeYear: row.regIncludeYear,
    digits: row.regDigits,
    start: row.regStart,
  });
}

export async function GET() {
  const user = await getSessionUser();
  const err = requirePermission(user, "examlogistics.manage");
  if (err) return err;

  try {
    const format = await loadFormat();
    const classRows = await db
      .select({
        id: classes.id,
        name: classes.name,
        section: classes.section,
        validityYears: idCardClassExpiry.validityYears,
        expiryDate: idCardClassExpiry.expiryDate,
      })
      .from(classes)
      .leftJoin(idCardClassExpiry, eq(idCardClassExpiry.classId, classes.id))
      .orderBy(asc(classes.name), asc(classes.section));
    return Response.json({ format, classes: classRows });
  } catch (e) {
    return dbErrorResponse(e, "load ID card settings");
  }
}

export async function PUT(req: Request) {
  const user = await getSessionUser();
  const err = requirePermission(user, "examlogistics.manage");
  if (err) return err;

  const body = (await req.json().catch(() => null)) as { format?: unknown; expiry?: unknown } | null;
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid request data." }, { status: 400 });

  try {
    if (body.format && typeof body.format === "object") {
      const f = sanitizeRegFormat(body.format as Record<string, unknown>);
      const values = {
        regPrefix: f.prefix,
        regSeparator: f.separator,
        regIncludeYear: f.includeYear,
        regDigits: f.digits,
        regStart: f.start,
      };
      await db
        .insert(idCardSettings)
        .values({ id: 1, ...values })
        .onConflictDoUpdate({ target: idCardSettings.id, set: { ...values, updatedAt: new Date() } });
    }

    if (body.expiry && typeof body.expiry === "object") {
      const e = body.expiry as { classId?: unknown; validityYears?: unknown; expiryDate?: unknown };
      const classId = Number(e.classId);
      if (!Number.isInteger(classId) || classId <= 0) return Response.json({ error: "Invalid class." }, { status: 400 });

      let validityYears: number | null = null;
      if (e.validityYears !== null && e.validityYears !== undefined && e.validityYears !== "") {
        const y = Number(e.validityYears);
        if (!Number.isInteger(y) || y < 1 || y > 10) {
          return Response.json({ error: "Validity must be a whole number of years from 1 to 10." }, { status: 400 });
        }
        validityYears = y;
      }

      let expiryDate: string | null = null;
      if (typeof e.expiryDate === "string" && e.expiryDate !== "") {
        if (!isValidIsoDate(e.expiryDate)) return Response.json({ error: "Invalid expiry date." }, { status: 400 });
        expiryDate = e.expiryDate;
      }

      const [cls] = await db.select({ id: classes.id }).from(classes).where(eq(classes.id, classId)).limit(1);
      if (!cls) return Response.json({ error: "Class not found." }, { status: 404 });

      if (validityYears === null && expiryDate === null) {
        await db.delete(idCardClassExpiry).where(eq(idCardClassExpiry.classId, classId));
      } else {
        await db
          .insert(idCardClassExpiry)
          .values({ classId, validityYears, expiryDate })
          .onConflictDoUpdate({
            target: idCardClassExpiry.classId,
            set: { validityYears, expiryDate, updatedAt: new Date() },
          });
      }
    }

    return Response.json({ ok: true });
  } catch (e) {
    return dbErrorResponse(e, "save ID card settings");
  }
}
