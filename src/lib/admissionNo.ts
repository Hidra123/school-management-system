import { sql } from "drizzle-orm";
import { db } from "@/db";
import { students } from "@/db/schema";
import { ensureAppSettings } from "@/lib/approvals";

/** How admission numbers are written, e.g. prefix "S6790", separator "-", 4 digits -> S6790-0001. */
export type AdmissionFormat = { prefix: string; separator: string; digits: number; start: number };

export const ADMISSION_SEPARATORS = ["-", "/", "_", ""] as const;

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** Clean whatever the browser sent into a safe format (letters/digits prefix, known separator, sane numbers). */
export function sanitizeFormat(input: { prefix?: unknown; separator?: unknown; digits?: unknown; start?: unknown }): AdmissionFormat {
  const prefix = typeof input.prefix === "string" ? input.prefix.trim().replace(/[^A-Za-z0-9]/g, "").slice(0, 20) : "";
  const separator =
    typeof input.separator === "string" && (ADMISSION_SEPARATORS as readonly string[]).includes(input.separator) ? input.separator : "-";
  return { prefix, separator, digits: clampInt(input.digits, 1, 8, 4), start: clampInt(input.start, 1, 99_999_999, 1) };
}

export function formatAdmissionNo(f: AdmissionFormat, n: number): string {
  const num = String(n).padStart(f.digits, "0");
  return f.prefix ? `${f.prefix}${f.separator}${num}` : num;
}

export function exampleAdmissionNumbers(f: AdmissionFormat, count = 3): string[] {
  return Array.from({ length: count }, (_, i) => formatAdmissionNo(f, f.start + i));
}

/** The format saved in Admin/Academic settings (falls back to ADM-0001 style). */
export async function getAdmissionFormat(): Promise<AdmissionFormat> {
  const s = await ensureAppSettings();
  return sanitizeFormat({
    prefix: s.admissionPrefix,
    separator: s.admissionSeparator,
    digits: s.admissionDigits,
    start: s.admissionStart,
  });
}

/**
 * The next `count` free admission numbers. Numbering continues from the highest existing number
 * that follows the current format, and never goes below "Start from number".
 */
export async function nextAdmissionNumbers(count: number): Promise<string[]> {
  const f = await getAdmissionFormat();
  const lead = f.prefix ? `${f.prefix}${f.separator}` : "";
  const rows = lead
    ? await db.select({ no: students.admissionNo }).from(students).where(sql`starts_with(${students.admissionNo}, ${lead})`)
    : await db.select({ no: students.admissionNo }).from(students).where(sql`${students.admissionNo} ~ '^[0-9]+$'`);
  const escaped = lead.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const re = new RegExp(`^${escaped}(\\d+)$`);
  let max = 0;
  for (const r of rows) {
    const m = re.exec(r.no);
    if (m) max = Math.max(max, Number(m[1]));
  }
  const first = Math.max(f.start, max + 1);
  return Array.from({ length: Math.max(0, count) }, (_, i) => formatAdmissionNo(f, first + i));
}
