// NECTA (Tanzania) O-Level style exam grading helpers — shared between the
// class-wide "Publish Results" report and the individual student report card.

export type Grade = "A" | "B" | "C" | "D" | "F";

/**
 * Editable boundaries (set by Admin in System Settings, one set per academic year).
 * Letters A–F, points 1–5 and the division names stay fixed (NECTA).
 */
export type GradingScale = {
  /** Lowest score for A, B, C and D. Any score below D is F. */
  gradeMins: { A: number; B: number; C: number; D: number };
  /** Highest points (scaled to 7 subjects) allowed for Division I, II, III and IV. */
  divisionMax: { I: number; II: number; III: number; IV: number };
  /** How many of the student's best subjects count for Division and Points (NECTA: 7). */
  divisionBestSubjects: number;
  /** Lower-case words; a subject whose name contains one of them is a core subject. */
  coreKeywords: string[];
};

/** Used when no scale has been saved yet (the long-standing O-Level boundaries). */
export const DEFAULT_GRADING_SCALE: GradingScale = {
  gradeMins: { A: 75, B: 65, C: 45, D: 30 },
  divisionMax: { I: 17, II: 21, III: 25, IV: 33 },
  divisionBestSubjects: 7,
  coreKeywords: ["kiswahili", "historia"],
};

/** Score (0-100) → letter grade. */
export function scoreToGrade(score: number, scale: GradingScale = DEFAULT_GRADING_SCALE): Grade {
  const m = scale.gradeMins;
  if (score >= m.A) return "A";
  if (score >= m.B) return "B";
  if (score >= m.C) return "C";
  if (score >= m.D) return "D";
  return "F";
}

/** Letter grade → NECTA grade point (lower is better; used for Division calc). */
export function gradeToPoint(grade: Grade): number {
  return { A: 1, B: 2, C: 3, D: 4, F: 5 }[grade];
}

export function scoreToPoint(score: number, scale: GradingScale = DEFAULT_GRADING_SCALE): number {
  return gradeToPoint(scoreToGrade(score, scale));
}

/** Human remark for a single subject score. */
export function gradeRemark(grade: Grade): string {
  return { A: "EXCELLENT", B: "VERY GOOD", C: "SATISFACTORY", D: "SATISFACTORY", F: "FAIL" }[grade];
}

export type Division = "I" | "II" | "III" | "IV" | "0";

export type DivisionResult = {
  /** Points shown on the report: the sum of the best N subjects (all subjects if fewer than N). */
  totalPoints: number;
  /** The figure used to compare students: totalPoints, scaled up to N subjects if fewer were taken. */
  rankPoints: number;
  division: Division;
};

/**
 * NECTA rule: Division and Points come from the student's BEST N subjects
 * (N = 7 by default), i.e. the N lowest point values added together.
 * Division 0 means the student failed outright.
 *
 * If a student has fewer than N subjects, their average points per subject is
 * scaled up to N subjects, so a student who failed all of only 4 subjects still
 * lands in Division 0 and is not given a better position for sitting fewer papers.
 */
export function divisionResult(points: number[], scale: GradingScale = DEFAULT_GRADING_SCALE): DivisionResult {
  const count = points.length;
  if (count === 0) return { totalPoints: 0, rankPoints: 0, division: "0" };
  const n = Math.max(1, Math.round(scale.divisionBestSubjects) || 7);
  const best = [...points].sort((a, b) => a - b).slice(0, n);
  const totalPoints = best.reduce((sum, p) => sum + p, 0);
  const rankPoints = count >= n ? totalPoints : (totalPoints / count) * n;
  const d = scale.divisionMax;
  const division: Division =
    rankPoints <= d.I ? "I" : rankPoints <= d.II ? "II" : rankPoints <= d.III ? "III" : rankPoints <= d.IV ? "IV" : "0";
  return { totalPoints, rankPoints, division };
}

/** Rounds a subject-level (class-wide) GPA to the nearest letter grade + label, used for the "Competency" column. */
export function gpaToCompetency(gpa: number): { grade: Grade; label: string } {
  const rounded = Math.min(5, Math.max(1, Math.round(gpa)));
  const map: Record<number, { grade: Grade; label: string }> = {
    1: { grade: "A", label: "Excellent" },
    2: { grade: "B", label: "Very Good" },
    3: { grade: "C", label: "Good" },
    4: { grade: "D", label: "Satisfactory" },
    5: { grade: "F", label: "Fail" },
  };
  return map[rounded];
}

/**
 * Subjects Tanzanian secondary schools mandate as "core" — students who fail
 * these are flagged for mandatory academic intervention regardless of their
 * overall division. Matched case-insensitively against the subject name.
 */
export const CORE_SUBJECT_KEYWORDS = DEFAULT_GRADING_SCALE.coreKeywords;

export function isCoreSubject(subjectName: string, scale: GradingScale = DEFAULT_GRADING_SCALE): boolean {
  const n = subjectName.toLowerCase();
  return scale.coreKeywords.some((k) => k && n.includes(k));
}

export function behaviorScaleLabel(letter: string): string {
  return (
    { A: "EXCELLENT", B: "VERY GOOD", C: "GOOD", D: "NEEDS IMPROVEMENT", F: "FAIL" }[letter] ?? letter
  );
}

export const DEFAULT_BEHAVIOR_CRITERIA = [
  "Communication Skills",
  "Teamwork & Collaboration",
  "Problem Solving Skills",
  "Adaptability & Flexibility",
  "Time Management",
  "Leadership Skills",
  "Emotional Intelligence",
  "Work Ethic",
  "Cultural Competence",
];
