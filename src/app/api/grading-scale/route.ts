import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { academicYears, divisionBands, gradeBands, gradingScales } from "@/db/schema";
import { getActiveYear } from "@/lib/activeYear";
import { dbErrorResponse } from "@/lib/apiError";
import { getSessionUser, requireAdmin } from "@/lib/auth";
import { loadGradingScale } from "@/lib/gradingScaleServer";

export const dynamic = "force-dynamic";

const GRADES = ["A", "B", "C", "D"] as const;
const DIVISIONS = ["I", "II", "III", "IV"] as const;

/** Admin only: the grading scale of one academic year (defaults to the active year). */
export async function GET(req: Request) {
  const user = await getSessionUser();
  const err = requireAdmin(user);
  if (err) return err;
  try {
    const url = new URL(req.url);
    const year = url.searchParams.get("year")?.trim() || (await getActiveYear());

    const [yearRows, scaleRows] = await Promise.all([
      db.select({ year: academicYears.year }).from(academicYears),
      db.select({ year: gradingScales.academicYear }).from(gradingScales),
    ]);
    const years = Array.from(new Set([...yearRows.map((r) => r.year), ...scaleRows.map((r) => r.year), year])).sort((a, b) =>
      b.localeCompare(a),
    );

    const [own] = await db.select({ id: gradingScales.id }).from(gradingScales).where(eq(gradingScales.academicYear, year)).limit(1);
    // If this year has no scale yet, the values shown are the ones it would inherit.
    const scale = await loadGradingScale(year);

    return Response.json({
      year,
      years,
      exists: !!own,
      scale: {
        gradeMins: scale.gradeMins,
        divisionMax: scale.divisionMax,
        divisionBestSubjects: scale.divisionBestSubjects,
        coreKeywords: scale.coreKeywords.join(", "),
      },
    });
  } catch (e) {
    return dbErrorResponse(e, "load the grading scale");
  }
}

function wholeNumber(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isInteger(n) ? n : null;
}

/** Admin only: save the grading scale of one academic year. */
export async function PUT(req: Request) {
  const user = await getSessionUser();
  const err = requireAdmin(user);
  if (err) return err;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid data." }, { status: 400 });

  const year = typeof body.year === "string" ? body.year.trim() : "";
  if (!year || year.length > 10) return Response.json({ error: "Choose an academic year." }, { status: 400 });

  // ----- Grade boundaries: A > B > C > D > 0 (anything below D is F) -----
  const mins: Record<string, number> = {};
  for (const g of GRADES) {
    const v = wholeNumber(body.gradeMins?.[g]);
    if (v === null || v < 1 || v > 100) {
      return Response.json({ error: `Grade ${g} must be a whole number between 1 and 100.` }, { status: 400 });
    }
    mins[g] = v;
  }
  if (!(mins.A > mins.B && mins.B > mins.C && mins.C > mins.D)) {
    return Response.json({ error: "Grade starts must go down: A higher than B, B higher than C, C higher than D." }, { status: 400 });
  }

  // ----- Best N subjects -----
  const best = wholeNumber(body.divisionBestSubjects);
  if (best === null || best < 1 || best > 15) {
    return Response.json({ error: "Best subjects must be a whole number between 1 and 15." }, { status: 400 });
  }

  // ----- Division limits (points for the best N subjects): I < II < III < IV -----
  const maxes: Record<string, number> = {};
  for (const d of DIVISIONS) {
    const v = wholeNumber(body.divisionMax?.[d]);
    if (v === null || v < best || v > best * 5) {
      return Response.json(
        { error: `Division ${d} limit must be a whole number between ${best} and ${best * 5} (points for ${best} subjects).` },
        { status: 400 },
      );
    }
    maxes[d] = v;
  }
  if (!(maxes.I < maxes.II && maxes.II < maxes.III && maxes.III < maxes.IV)) {
    return Response.json({ error: "Division limits must go up: I lower than II, II lower than III, III lower than IV." }, { status: 400 });
  }

  // ----- Core subject words -----
  const keywords = (typeof body.coreKeywords === "string" ? body.coreKeywords : "")
    .split(",")
    .map((k: string) => k.trim().toLowerCase())
    .filter(Boolean);
  if (keywords.length > 10 || keywords.some((k: string) => k.length > 30)) {
    return Response.json({ error: "Core subjects: at most 10 words, each up to 30 letters." }, { status: 400 });
  }

  try {
    await db.transaction(async (tx) => {
      const values = { coreSubjectKeywords: keywords.join(","), divisionBestSubjects: best, updatedAt: new Date() };
      let [scale] = await tx.select().from(gradingScales).where(eq(gradingScales.academicYear, year)).limit(1);
      if (scale) {
        await tx.update(gradingScales).set(values).where(eq(gradingScales.id, scale.id));
      } else {
        [scale] = await tx.insert(gradingScales).values({ academicYear: year, ...values }).returning();
      }
      for (const g of GRADES) {
        await tx
          .insert(gradeBands)
          .values({ scaleId: scale.id, grade: g, minScore: mins[g] })
          .onConflictDoUpdate({ target: [gradeBands.scaleId, gradeBands.grade], set: { minScore: mins[g] } });
      }
      for (const d of DIVISIONS) {
        await tx
          .insert(divisionBands)
          .values({ scaleId: scale.id, division: d, maxPoints: maxes[d] })
          .onConflictDoUpdate({ target: [divisionBands.scaleId, divisionBands.division], set: { maxPoints: maxes[d] } });
      }
    });
    return Response.json({ ok: true, year });
  } catch (e) {
    return dbErrorResponse(e, "save the grading scale");
  }
}
