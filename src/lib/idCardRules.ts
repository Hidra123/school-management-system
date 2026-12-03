/**
 * Student ID Card rules that do not need the database (safe to use in the browser and on the server).
 * Registration Number looks like MWSSS-2025-001: prefix, optional year, then a counter.
 */
export type RegFormat = {
  prefix: string;
  separator: string;
  includeYear: boolean;
  digits: number;
  start: number;
};

export const REG_SEPARATORS = ["-", "/", "_", ""] as const;

export const DEFAULT_REG_FORMAT: RegFormat = { prefix: "MWSSS", separator: "-", includeYear: true, digits: 3, start: 1 };

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** Clean whatever the browser sent into a safe format. */
export function sanitizeRegFormat(input: {
  prefix?: unknown;
  separator?: unknown;
  includeYear?: unknown;
  digits?: unknown;
  start?: unknown;
}): RegFormat {
  const prefix = typeof input.prefix === "string" ? input.prefix.trim().replace(/[^A-Za-z0-9]/g, "").slice(0, 20) : "";
  const separator =
    typeof input.separator === "string" && (REG_SEPARATORS as readonly string[]).includes(input.separator) ? input.separator : "-";
  const includeYear = !(input.includeYear === false || input.includeYear === "false");
  return {
    prefix,
    separator,
    includeYear,
    digits: clampInt(input.digits, 1, 8, 3),
    start: clampInt(input.start, 1, 99_999_999, 1),
  };
}

/** Everything before the counter, e.g. "MWSSS-2025-" (empty when there is no prefix and no year). */
export function regLead(f: RegFormat, year: number | string): string {
  const parts = [f.prefix, f.includeYear ? String(year) : ""].filter(Boolean);
  return parts.length > 0 ? parts.join(f.separator) + f.separator : "";
}

export function formatRegNo(f: RegFormat, year: number | string, n: number): string {
  return `${regLead(f, year)}${String(n).padStart(f.digits, "0")}`;
}

export function exampleRegNos(f: RegFormat, year: number | string, count = 3): string[] {
  return Array.from({ length: count }, (_, i) => formatRegNo(f, year, f.start + i));
}

/** True for a real calendar date written YYYY-MM-DD. */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
