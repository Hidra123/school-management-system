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

export const DEFAULT_FOOTER_TEXT = "Excellence in Education";

/** Clean the footer slogan printed at the bottom of the card. */
export function sanitizeFooterText(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 80) : DEFAULT_FOOTER_TEXT;
}

/**
 * Give Registration Numbers to students who have none. Every student gets the next free counter for
 * their own "lead" (prefix + year), so MWSSS-2025-001 and MWSSS-2026-001 can both exist.
 * "existing" = every Registration Number already used (all classes).
 */
export function planRegNumbers(
  items: readonly { id: number; year: string }[],
  f: RegFormat,
  existing: readonly string[],
): { id: number; registrationNo: string }[] {
  const taken = new Set(existing);
  const next = new Map<string, number>();
  return items.map((it) => {
    const lead = regLead(f, it.year);
    let n = next.get(lead);
    if (n === undefined) {
      let max = 0;
      for (const e of existing) {
        if (!e.startsWith(lead)) continue;
        const rest = e.slice(lead.length);
        if (/^\d+$/.test(rest)) max = Math.max(max, Number(rest));
      }
      n = Math.max(f.start, max + 1);
    }
    let registrationNo = formatRegNo(f, it.year, n);
    while (taken.has(registrationNo)) {
      n += 1;
      registrationNo = formatRegNo(f, it.year, n);
    }
    taken.add(registrationNo);
    next.set(lead, n + 1);
    return { id: it.id, registrationNo };
  });
}

export type ExpiryConfig = { validityYears: number | null; expiryDate: string | null };

function parseIso(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** YYYY-MM-DD -> DD/MM/YYYY ("" when empty or not a date). */
export function fmtDmy(value: string | null | undefined): string {
  const iso = (value ?? "").slice(0, 10);
  if (!isValidIsoDate(iso)) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * How long a card is valid. An exact expiry date wins; with only years, the card expires that many
 * years after the enrollment date (or after today when the student has no enrollment date).
 */
export function computeExpiry(
  cfg: ExpiryConfig | null,
  enrollmentDate: string | null,
  today: Date,
): { years: number | null; until: string | null } {
  if (!cfg) return { years: null, until: null };
  const start = enrollmentDate && isValidIsoDate(enrollmentDate.slice(0, 10)) ? enrollmentDate.slice(0, 10) : toIso(today);
  if (cfg.expiryDate) {
    const ms = parseIso(cfg.expiryDate).getTime() - parseIso(start).getTime();
    const years = cfg.validityYears ?? Math.max(1, Math.round(ms / (365.25 * 86_400_000)));
    return { years, until: cfg.expiryDate };
  }
  if (cfg.validityYears) {
    const d = parseIso(start);
    d.setUTCFullYear(d.getUTCFullYear() + cfg.validityYears);
    return { years: cfg.validityYears, until: toIso(d) };
  }
  return { years: null, until: null };
}
