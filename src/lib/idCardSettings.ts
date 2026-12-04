import { eq } from "drizzle-orm";
import { db } from "@/db";
import { idCardSettings } from "@/db/idCardSchema";
import { DEFAULT_FOOTER_TEXT, DEFAULT_REG_FORMAT, sanitizeFooterText, sanitizeRegFormat, type RegFormat } from "@/lib/idCardRules";

/** The Registration Number format and footer slogan saved in ID Card Settings (defaults if never saved). */
export async function loadIdCardSettings(): Promise<{ format: RegFormat; footerText: string }> {
  const [row] = await db.select().from(idCardSettings).where(eq(idCardSettings.id, 1)).limit(1);
  if (!row) return { format: DEFAULT_REG_FORMAT, footerText: DEFAULT_FOOTER_TEXT };
  return {
    format: sanitizeRegFormat({
      prefix: row.regPrefix,
      separator: row.regSeparator,
      includeYear: row.regIncludeYear,
      digits: row.regDigits,
      start: row.regStart,
    }),
    footerText: sanitizeFooterText(row.footerText),
  };
}
