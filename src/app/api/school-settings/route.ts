import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { ensureAppSettings } from "@/lib/approvals";
import { getSessionUser, requireAdmin, requireAuth } from "@/lib/auth";
import { readSchoolLogos, storeSchoolLogos } from "@/lib/schoolLogos";

export const dynamic = "force-dynamic";

type SettingsRow = typeof appSettings.$inferSelect;

/** What the browser receives: school identity + names & signatures used on reports. */
function toPayload(row: SettingsRow) {
  const logos = readSchoolLogos(row.logoData);
  return {
    schoolName: row.schoolName,
    councilName: row.councilName,
    motto: row.motto,
    headOfSchoolName: row.headOfSchoolName,
    academicMasterName: row.academicMasterName,
    headSignatureData: row.headSignatureData,
    academicSignatureData: row.academicSignatureData,
    headerLine1: row.headerLine1,
    headerLine2: row.headerLine2,
    headerLine3: row.headerLine3,
    logoData: logos.left,
    logoLeftData: logos.left,
    logoRightData: logos.right,
    // Safe for everyone logged in (the default password is never sent from here).
    currentTerm: row.currentTerm,
    attendanceGoodPct: row.attendanceGoodPct,
    attendanceRiskPct: row.attendanceRiskPct,
    attendanceCriticalPct: row.attendanceCriticalPct,
  };
}

/** Whole number between 0 and 100, otherwise the fallback. */
function cleanPct(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(0, Math.round(n)));
}

/** A signature must be empty (removed) or a small image data URL. */
function cleanSignature(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  if (value === "") return "";
  if (!value.startsWith("data:image/") || value.length > 700_000) return fallback;
  return value;
}

/** A document header line may be empty (it is then not printed); otherwise trimmed and limited. */
function cleanHeaderLine(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  return value.trim().slice(0, 200);
}

/** School identity used by all printed reports. Anyone logged in may read it. */
export async function GET() {
  const user = await getSessionUser();
  const err = requireAuth(user);
  if (err) return err;

  try {
    const row = await ensureAppSettings();
    return Response.json(toPayload(row));
  } catch (e) {
    return dbErrorResponse(e, "load school settings");
  }
}

/**
 * Admin Settings page saves here. Every field is optional: only the fields that are
 * sent are changed (the identity card and the Names & Signatures card save separately).
 */
export async function PUT(req: Request) {
  const user = await getSessionUser();
  const err = requireAdmin(user);
  if (err) return err;

  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ error: "Invalid request data." }, { status: 400 });

  try {
    const existing = await ensureAppSettings();
    const existingLogos = readSchoolLogos(existing.logoData);
    const logoLeftData =
      typeof body.logoLeftData === "string"
        ? body.logoLeftData
        : typeof body.logoData === "string"
          ? body.logoData
          : existingLogos.left;
    const logoRightData =
      typeof body.logoRightData === "string" ? body.logoRightData : existingLogos.right;
    const shouldStoreLogoPair =
      typeof body.logoLeftData === "string" ||
      typeof body.logoRightData === "string" ||
      (typeof body.logoData === "string" && !!existingLogos.right);
    const logoDataToStore = shouldStoreLogoPair
      ? storeSchoolLogos({ left: logoLeftData, right: logoRightData })
      : typeof body.logoData === "string"
        ? body.logoData
        : existing.logoData;
    // Attendance levels must go high -> low: good > risk > critical.
    const attendanceGoodPct = cleanPct(body.attendanceGoodPct, existing.attendanceGoodPct);
    const attendanceRiskPct = cleanPct(body.attendanceRiskPct, existing.attendanceRiskPct);
    const attendanceCriticalPct = cleanPct(body.attendanceCriticalPct, existing.attendanceCriticalPct);
    if (!(attendanceGoodPct > attendanceRiskPct && attendanceRiskPct > attendanceCriticalPct)) {
      return Response.json(
        { error: "Attendance levels must go down: Good must be higher than At-risk, and At-risk higher than Critical." },
        { status: 400 },
      );
    }
    // Default password for new staff accounts (Admin only; never sent back by this API).
    let defaultPassword = existing.defaultPassword;
    if (typeof body.defaultPassword === "string") {
      const pw = body.defaultPassword.trim();
      if (pw.length < 4 || pw.length > 100) {
        return Response.json({ error: "The default password must be between 4 and 100 characters." }, { status: 400 });
      }
      defaultPassword = pw;
    }
    const [updated] = await db
      .update(appSettings)
      .set({
        schoolName: typeof body.schoolName === "string" && body.schoolName.trim() ? body.schoolName.trim() : existing.schoolName,
        councilName: typeof body.councilName === "string" ? body.councilName.trim() : existing.councilName,
        motto: typeof body.motto === "string" ? body.motto.trim() : existing.motto,
        headOfSchoolName:
          typeof body.headOfSchoolName === "string" ? body.headOfSchoolName.trim().slice(0, 160) : existing.headOfSchoolName,
        academicMasterName:
          typeof body.academicMasterName === "string" ? body.academicMasterName.trim().slice(0, 160) : existing.academicMasterName,
        headSignatureData: cleanSignature(body.headSignatureData, existing.headSignatureData),
        academicSignatureData: cleanSignature(body.academicSignatureData, existing.academicSignatureData),
        headerLine1: cleanHeaderLine(body.headerLine1, existing.headerLine1),
        headerLine2: cleanHeaderLine(body.headerLine2, existing.headerLine2),
        headerLine3: cleanHeaderLine(body.headerLine3, existing.headerLine3),
        logoData: logoDataToStore,
        currentTerm:
          typeof body.currentTerm === "string" && body.currentTerm.trim()
            ? body.currentTerm.trim().slice(0, 60)
            : existing.currentTerm,
        attendanceGoodPct,
        attendanceRiskPct,
        attendanceCriticalPct,
        defaultPassword,
        updatedAt: new Date(),
      })
      .where(eq(appSettings.id, existing.id))
      .returning();
    return Response.json(toPayload(updated));
  } catch (e) {
    return dbErrorResponse(e, "save school settings");
  }
}
