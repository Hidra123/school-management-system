import { db } from "@/db";
import { eq } from "drizzle-orm";
import { examNumbers, students } from "@/db/schema";
import { ensureAppSettings } from "@/lib/approvals";
import { sanitizeFormat, type AdmissionFormat } from "@/lib/admissionNo";

/**
 * Examination numbers: one per student, the same for every examination (like a registration number).
 * Every class is numbered on its own and starts again at the start number, so two classes can share a number.
 * Written like admission numbers, e.g. prefix "S6790", separator "-", 4 digits -> S6790-0001.
 * Order of numbering: all girls first (by name), then all boys (by name).
 */
export type ExamNoFormat = AdmissionFormat;

export function sanitizeExamNoFormat(input: { prefix?: unknown; separator?: unknown; digits?: unknown; start?: unknown }): ExamNoFormat {
  return sanitizeFormat(input);
}

export function formatExamNo(f: ExamNoFormat, n: number): string {
  const num = String(n).padStart(f.digits, "0");
  return f.prefix ? `${f.prefix}${f.separator}${num}` : num;
}

export function exampleExamNumbers(f: ExamNoFormat, count = 3): string[] {
  return Array.from({ length: count }, (_, i) => formatExamNo(f, f.start + i));
}

/** The format saved in settings. */
export async function getExamNoFormat(): Promise<ExamNoFormat> {
  const s = await ensureAppSettings();
  return sanitizeExamNoFormat({
    prefix: s.examNoPrefix,
    separator: s.examNoSeparator,
    digits: s.examNoDigits,
    start: s.examNoStart,
  });
}

export type NumberableStudent = { id: number; name: string; gender: "male" | "female" };

/** Girls first, then boys. Inside each group: by name (A to Z, ignoring capital letters). */
export function sortForExamNumbers<T extends NumberableStudent>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => {
    if (a.gender !== b.gender) return a.gender === "female" ? -1 : 1;
    const byName = a.name.trim().localeCompare(b.name.trim(), "en", { sensitivity: "base" });
    return byName !== 0 ? byName : a.id - b.id;
  });
}

/** Every examination number already saved for the students who are in this class now. */
export async function loadExistingExamNumbers(classId: number): Promise<string[]> {
  const rows = await db
    .select({ no: examNumbers.examNumber })
    .from(examNumbers)
    .innerJoin(students, eq(students.id, examNumbers.studentId))
    .where(eq(students.classId, classId));
  return rows.map((r) => r.no);
}

/**
 * Gives a new number to each student of ONE class, in the given order. "existing" must hold only
 * the numbers already used in that same class: every class starts again at "Start from number"
 * (e.g. 0001). Numbering continues after the highest number of that class (never below the start),
 * and a number already taken in the class is skipped, so it is never given twice inside a class.
 */
export function planExamNumbers(
  ordered: readonly NumberableStudent[],
  format: ExamNoFormat,
  existing: readonly string[],
): { studentId: number; examNumber: string }[] {
  const lead = format.prefix ? `${format.prefix}${format.separator}` : "";
  const escaped = lead.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const re = new RegExp(`^${escaped}(\\d+)$`);
  let max = 0;
  for (const no of existing) {
    const m = re.exec(no);
    if (m) max = Math.max(max, Number(m[1]));
  }
  const taken = new Set(existing);
  let n = Math.max(format.start, max + 1);
  return ordered.map((s) => {
    while (taken.has(formatExamNo(format, n))) n += 1;
    const examNumber = formatExamNo(format, n);
    taken.add(examNumber);
    n += 1;
    return { studentId: s.id, examNumber };
  });
}
