/**
 * Document header lines (top of official documents such as Report Cards and Class Results).
 * The three lines are edited by Admin in Settings -> Document Header.
 * A line that is empty is not printed. A line that is missing (undefined) uses the default.
 */

export type DocumentHeaderSource = {
  headerLine1?: string | null;
  headerLine2?: string | null;
  headerLine3?: string | null;
};

export const DEFAULT_HEADER_LINES: readonly [string, string, string] = [
  "THE UNITED REPUBLIC OF TANZANIA",
  "PRIME MINISTER'S OFFICE",
  "REGIONAL ADMINISTRATION AND LOCAL GOVERNMENT",
];

/** Returns the lines to print, in order, without empty ones. */
export function documentHeaderLines(source?: DocumentHeaderSource | null): string[] {
  const raw = [source?.headerLine1, source?.headerLine2, source?.headerLine3];
  const lines: string[] = [];
  raw.forEach((value, i) => {
    const text = value === undefined || value === null ? DEFAULT_HEADER_LINES[i] : value;
    const clean = text.trim();
    if (clean) lines.push(clean);
  });
  return lines;
}
