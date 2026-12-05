import { desc, eq, lte } from "drizzle-orm";
import { db } from "@/db";
import { divisionBands, gradeBands, gradingScales } from "@/db/schema";
import { DEFAULT_GRADING_SCALE, type GradingScale } from "@/lib/examGrading";

/**
 * The grading scale for an academic year (server only).
 * Uses that year's scale; if the year has none, the latest earlier year's scale;
 * if there is none at all (or the tables are not ready), the built-in default.
 */
export async function loadGradingScale(academicYear: string): Promise<GradingScale> {
  try {
    const year = (academicYear || "").trim();
    let [scale] = year
      ? await db.select().from(gradingScales).where(eq(gradingScales.academicYear, year)).limit(1)
      : [];
    if (!scale && year) {
      [scale] = await db
        .select()
        .from(gradingScales)
        .where(lte(gradingScales.academicYear, year))
        .orderBy(desc(gradingScales.academicYear))
        .limit(1);
    }
    if (!scale) {
      [scale] = await db.select().from(gradingScales).orderBy(desc(gradingScales.academicYear)).limit(1);
    }
    if (!scale) return DEFAULT_GRADING_SCALE;

    const [grades, divisions] = await Promise.all([
      db.select().from(gradeBands).where(eq(gradeBands.scaleId, scale.id)),
      db.select().from(divisionBands).where(eq(divisionBands.scaleId, scale.id)),
    ]);
    const g = new Map(grades.map((r) => [r.grade, r.minScore]));
    const d = new Map(divisions.map((r) => [r.division, r.maxPoints]));
    const base = DEFAULT_GRADING_SCALE;
    const keywords = scale.coreSubjectKeywords
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);

    return {
      gradeMins: {
        A: g.get("A") ?? base.gradeMins.A,
        B: g.get("B") ?? base.gradeMins.B,
        C: g.get("C") ?? base.gradeMins.C,
        D: g.get("D") ?? base.gradeMins.D,
      },
      divisionMax: {
        I: d.get("I") ?? base.divisionMax.I,
        II: d.get("II") ?? base.divisionMax.II,
        III: d.get("III") ?? base.divisionMax.III,
        IV: d.get("IV") ?? base.divisionMax.IV,
      },
      divisionBestSubjects: scale.divisionBestSubjects > 0 ? scale.divisionBestSubjects : base.divisionBestSubjects,
      coreKeywords: keywords.length > 0 ? keywords : base.coreKeywords,
    };
  } catch {
    // Tables missing or unreachable: keep results working with the default boundaries.
    return DEFAULT_GRADING_SCALE;
  }
}
