/**
 * Auto-timetable generator (pure logic — no database access).
 *
 * Input : classes + (class, subject, teacher) assignments read from the DB.
 * Output: a complete weekly grid (5 days x 9 periods per class) that
 *   - gives every assigned subject exactly its required weekly periods,
 *   - uses Double (2 consecutive) and Single blocks,
 *   - never splits a Double across BREAK (P4|P5) or LUNCH (P7|P8),
 *   - puts at most one block of a subject on a day,
 *   - never puts a teacher in two classes at the same (day, period),
 *   - never puts two subjects in the same (class, day, period),
 *   - keeps Wed P8-P9 = RELIGIO and Fri P8-P9 = MEWAKA,
 *   - fills every remaining teachable slot with PS (Private Studies).
 */

export const DAY_NUMS = [1, 2, 3, 4, 5] as const;
export const PERIOD_NUMS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/** Periods 8 & 9 are reserved on these days. */
export const BLOCKED_AFTERNOON: Record<number, string> = { 3: "RELIGIO", 5: "MEWAKA" };

/** Valid Double starts: (1,2) (2,3) (3,4) (5,6) (6,7) (8,9). */
export const DOUBLE_STARTS = [1, 2, 3, 5, 6, 8] as const;

export const TEACHABLE_SLOTS_PER_WEEK = 41;

/** Weekly periods per subject code for Form 1, 2, 3, 4 (0 = not taught). */
export const WEEKLY_PERIODS: Record<string, [number, number, number, number]> = {
  MATH: [5, 5, 5, 5],
  ENG: [5, 5, 5, 5],
  KISW: [4, 4, 4, 4],
  "B/STD": [3, 3, 3, 0],
  CSC: [4, 4, 4, 0],
  "HIS/TZ": [3, 3, 3, 0],
  GEO: [2, 2, 3, 3],
  BIO: [4, 4, 4, 4],
  PHY: [3, 3, 4, 4],
  CHEM: [3, 3, 4, 4],
  HIS: [3, 3, 4, 4],
  LIT: [0, 0, 2, 0],
  CIV: [0, 0, 0, 2],
};

/** Form level (1-6) from a class name such as "Form 3", "Form III", "Form Three". */
export function levelOfClass(name: string): number | null {
  const n = name.trim().toLowerCase();
  const digit = n.match(/\b([1-6])\b/);
  if (digit) return Number(digit[1]);
  const roman = n.match(/\b(vi|iv|v|iii|ii|i)\b/);
  if (roman) {
    const map: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
    return map[roman[1]] ?? null;
  }
  const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
  for (const [w, v] of Object.entries(words)) if (new RegExp(`\\b${w}\\b`).test(n)) return v;
  return null;
}

/** Canonical timetable code for a subject (MATH, B/STD, HIS/TZ, ...). */
export function canonicalCode(name: string | null | undefined, code: string | null | undefined): string {
  if (code && code.trim()) {
    const c = code.trim().toUpperCase();
    if (c.startsWith("KISW")) return "KISW";
    if (c.startsWith("MATH")) return "MATH";
    if (c.startsWith("ENG")) return "ENG";
    if (c.startsWith("PHY")) return "PHY";
    if (c.startsWith("CHEM")) return "CHEM";
    if (c.startsWith("BIO")) return "BIO";
    if (c.startsWith("GEO")) return "GEO";
    if (c.startsWith("CIV")) return "CIV";
    if (c.startsWith("LIT")) return "LIT";
    if (c.startsWith("CSC")) return "CSC";
    if (c.startsWith("B/STD") || c.startsWith("BST")) return "B/STD";
    if (c.startsWith("H/TZM") || c.startsWith("HIST/TZ") || c.startsWith("HIS/TZ")) return "HIS/TZ";
    if (c.startsWith("HIS")) return "HIS";
    if (c.startsWith("CAPP")) return "CSC";
    return c;
  }
  if (!name) return "";
  const n = name.trim().toLowerCase();
  if (n.includes("literature")) return "LIT";
  if (n.includes("math")) return "MATH";
  if (n.includes("kisw")) return "KISW";
  if (n.includes("eng")) return "ENG";
  if (n.includes("phys")) return "PHY";
  if (n.includes("chem")) return "CHEM";
  if (n.includes("bio")) return "BIO";
  if (n.includes("geog")) return "GEO";
  if (n.includes("civ")) return "CIV";
  if (n.includes("historia ya tanzania")) return "HIS/TZ";
  if (n.includes("hist")) return "HIS";
  if (n.includes("business")) return "B/STD";
  if (n.includes("computer")) return "CSC";
  return name.slice(0, 5).toUpperCase();
}

/** 2→[2]  3→[2,1]  4→[2,2]  5→[2,2,1]  (1→[1]). */
export function blockSizes(periods: number): number[] {
  if (periods <= 0) return [];
  if (periods === 1) return [1];
  const doubles = Math.floor(periods / 2);
  const out = Array<number>(doubles).fill(2);
  if (periods % 2 === 1) out.push(1);
  return out;
}

export type GenClass = { id: number; name: string; section?: string | null };
export type GenAssignment = {
  classId: number;
  subjectId: number;
  subjectName: string;
  subjectCode: string | null;
  teacherId: number;
  teacherName: string;
};
export type GenSlot = {
  dayOfWeek: number;
  period: number;
  classId: number;
  subjectId: number | null;
  teacherId: number | null;
  customLabel: string | null;
};
export type GenSummary = {
  attempts: number;
  classes: number;
  subjectPeriods: number;
  psPeriods: number;
  perClass: { classId: number; className: string; lessons: number; ps: number }[];
};
export type GenResult =
  | { ok: true; slots: GenSlot[]; summary: GenSummary; warnings: string[] }
  | { ok: false; error: string; details: string[] };

type Task = {
  classId: number;
  className: string;
  subjectId: number;
  label: string; // "MATH (Form 1)"
  teacherId: number;
  teacherName: string;
  required: number;
};
type Block = {
  task: Task;
  size: number;
  workload: number;
  key: string; // classId-subjectId (one block per day)
};

const idx = (day: number, period: number) => day * 10 + period;

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isBlocked(day: number, period: number): boolean {
  return (period === 8 || period === 9) && BLOCKED_AFTERNOON[day] !== undefined;
}

export function generateTimetable(
  classes: GenClass[],
  assignments: GenAssignment[],
  opts: { maxAttempts?: number; timeBudgetMs?: number; nodeLimit?: number } = {},
): GenResult {
  const maxAttempts = opts.maxAttempts ?? 1000;
  const timeBudgetMs = opts.timeBudgetMs ?? 15000;
  const nodeLimit = opts.nodeLimit ?? 4000;
  const warnings: string[] = [];

  // ---------- 1. Build tasks from the DB assignments ----------
  const classById = new Map(classes.map((c) => [c.id, c]));
  const tasks: Task[] = [];
  const seen = new Set<string>();
  for (const a of assignments) {
    const cls = classById.get(a.classId);
    if (!cls) continue;
    const key = `${a.classId}-${a.subjectId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const level = levelOfClass(cls.name);
    const code = canonicalCode(a.subjectName, a.subjectCode);
    const label = `${code || a.subjectName} (${cls.name})`;
    if (!level || level > 4) {
      warnings.push(`${label}: darasa halijulikani kama Form 1–4, somo limerukwa.`);
      continue;
    }
    const row = WEEKLY_PERIODS[code];
    if (!row) {
      warnings.push(`${a.subjectName} (${cls.name}): hakuna idadi ya vipindi kwa somo hili (${code || "?"}), limerukwa.`);
      continue;
    }
    const required = row[level - 1];
    if (required <= 0) {
      warnings.push(`${code} haifundishwi Form ${level} (vipindi 0), limerukwa ingawa lina mwalimu.`);
      continue;
    }
    tasks.push({
      classId: a.classId,
      className: cls.name,
      subjectId: a.subjectId,
      label,
      teacherId: a.teacherId,
      teacherName: a.teacherName,
      required,
    });
  }

  // ---------- 2. Capacity checks (clear errors instead of silent drops) ----------
  const problems: string[] = [];
  const classLoad = new Map<number, number>();
  const teacherLoad = new Map<number, number>();
  for (const t of tasks) {
    classLoad.set(t.classId, (classLoad.get(t.classId) ?? 0) + t.required);
    teacherLoad.set(t.teacherId, (teacherLoad.get(t.teacherId) ?? 0) + t.required);
  }
  for (const [classId, load] of classLoad) {
    if (load > TEACHABLE_SLOTS_PER_WEEK) {
      const cls = classById.get(classId)!;
      const parts = tasks
        .filter((t) => t.classId === classId)
        .map((t) => `${t.label.replace(/ \(.*\)$/, "")} ${t.required}`)
        .join(", ");
      problems.push(
        `${cls.name}: masomo yaliyogawiwa yanahitaji vipindi ${load} kwa wiki, lakini nafasi ni ${TEACHABLE_SLOTS_PER_WEEK} tu (${parts}). ` +
          `Ondoa angalau somo moja kwenye Assign Subjects au punguza idadi ya vipindi.`,
      );
    }
  }
  for (const [teacherId, load] of teacherLoad) {
    if (load > TEACHABLE_SLOTS_PER_WEEK) {
      const name = tasks.find((t) => t.teacherId === teacherId)?.teacherName ?? `#${teacherId}`;
      problems.push(`${name}: amegawiwa vipindi ${load} kwa wiki (zaidi ya ${TEACHABLE_SLOTS_PER_WEEK}), haiwezekani.`);
    }
  }
  if (problems.length > 0) {
    return { ok: false, error: "Ratiba haiwezi kutengenezwa kwa mgawanyo wa sasa.", details: problems };
  }

  // ---------- 3. Decompose into blocks ----------
  const blocksBase: Block[] = [];
  for (const t of tasks) {
    for (const size of blockSizes(t.required)) {
      blocksBase.push({
        task: t,
        size,
        workload: teacherLoad.get(t.teacherId) ?? 0,
        key: `${t.classId}-${t.subjectId}`,
      });
    }
  }

  // ---------- 4. Backtracking with restarts ----------
  const started = Date.now();
  let attempts = 0;
  let bestDepth = -1;
  let bestFail = null as { block: Block } | null;
  let solution: { block: Block; day: number; period: number }[] | null = null;

  for (attempts = 1; attempts <= maxAttempts; attempts++) {
    if (Date.now() - started > timeBudgetMs) break;

    // Doubles first (heaviest teachers first), then singles. Random tie-breaks / jitter.
    const jitter = attempts === 1 ? 0 : Math.min(attempts / 4, 10);
    const keyOf = (b: Block) => b.workload + Math.random() * jitter;
    const doubles = blocksBase.filter((b) => b.size === 2).sort((a, b) => keyOf(b) - keyOf(a));
    const singles = blocksBase.filter((b) => b.size === 1).sort((a, b) => keyOf(b) - keyOf(a));
    const blocks = [...doubles, ...singles];

    const classOcc = new Map<number, Uint8Array>();
    const teacherOcc = new Map<number, Uint8Array>();
    const usedDays = new Map<string, Set<number>>();
    for (const c of classes) classOcc.set(c.id, new Uint8Array(60));
    for (const t of tasks) if (!teacherOcc.has(t.teacherId)) teacherOcc.set(t.teacherId, new Uint8Array(60));
    for (const b of blocks) if (!usedDays.has(b.key)) usedDays.set(b.key, new Set());

    const placed: { block: Block; day: number; period: number }[] = [];
    let nodes = 0;
    let aborted = false;

    const solve = (i: number): boolean => {
      if (i === blocks.length) return true;
      if (++nodes > nodeLimit) {
        aborted = true;
        return false;
      }
      if (i > bestDepth) {
        bestDepth = i;
        bestFail = { block: blocks[i] };
      }
      const b = blocks[i];
      const cOcc = classOcc.get(b.task.classId)!;
      const tOcc = teacherOcc.get(b.task.teacherId)!;
      const days = usedDays.get(b.key)!;

      const cands: [number, number][] = [];
      for (const day of DAY_NUMS) {
        if (days.has(day)) continue;
        const starts = b.size === 2 ? DOUBLE_STARTS : PERIOD_NUMS;
        for (const p of starts) {
          let ok = true;
          for (let k = 0; k < b.size; k++) {
            const pp = p + k;
            if (isBlocked(day, pp) || cOcc[idx(day, pp)] || tOcc[idx(day, pp)]) {
              ok = false;
              break;
            }
          }
          if (ok) cands.push([day, p]);
        }
      }
      shuffle(cands);

      for (const [day, p] of cands) {
        for (let k = 0; k < b.size; k++) {
          cOcc[idx(day, p + k)] = 1;
          tOcc[idx(day, p + k)] = 1;
        }
        days.add(day);
        placed.push({ block: b, day, period: p });
        if (solve(i + 1)) return true;
        placed.pop();
        days.delete(day);
        for (let k = 0; k < b.size; k++) {
          cOcc[idx(day, p + k)] = 0;
          tOcc[idx(day, p + k)] = 0;
        }
        if (aborted) return false;
      }
      return false;
    };

    if (solve(0)) {
      solution = placed.slice();
      break;
    }
  }

  if (!solution) {
    const details: string[] = [];
    if (bestFail) {
      const { block } = bestFail;
      const t = block.task;
      details.push(
        `Kikwazo kikuu: ${t.label} — mwalimu ${t.teacherName} (jumla ya vipindi ${teacherLoad.get(t.teacherId)} kwa wiki, ` +
          `${block.size === 2 ? "kipindi cha mara mbili" : "kipindi kimoja"}) hakikupata nafasi ambayo mwalimu na darasa wote wako huru.`,
      );
    }
    const heavy = [...teacherLoad.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    for (const [id, load] of heavy) {
      const name = tasks.find((t) => t.teacherId === id)?.teacherName ?? `#${id}`;
      details.push(`Mzigo wa mwalimu ${name}: vipindi ${load} kwa wiki.`);
    }
    details.push("Jaribu kugawa upya masomo ya mwalimu mwenye mzigo mkubwa kwa mwalimu mwingine, kisha bonyeza Generate tena.");
    return {
      ok: false,
      error: `Imeshindwa kupanga vipindi vyote baada ya majaribio ${attempts - 1}. Hakuna kilichohifadhiwa.`,
      details,
    };
  }

  // ---------- 5. Build the full grid ----------
  const grid = new Map<string, GenSlot>(); // `${classId}-${day}-${period}`
  for (const { block, day, period } of solution) {
    for (let k = 0; k < block.size; k++) {
      grid.set(`${block.task.classId}-${day}-${period + k}`, {
        dayOfWeek: day,
        period: period + k,
        classId: block.task.classId,
        subjectId: block.task.subjectId,
        teacherId: block.task.teacherId,
        customLabel: null,
      });
    }
  }

  const slots: GenSlot[] = [];
  const perClass: GenSummary["perClass"] = [];
  let totalLessons = 0;
  let totalPs = 0;
  for (const c of classes) {
    let lessons = 0;
    let ps = 0;
    for (const day of DAY_NUMS) {
      for (const period of PERIOD_NUMS) {
        const existing = grid.get(`${c.id}-${day}-${period}`);
        if (existing) {
          slots.push(existing);
          lessons++;
        } else if (isBlocked(day, period)) {
          slots.push({ dayOfWeek: day, period, classId: c.id, subjectId: null, teacherId: null, customLabel: BLOCKED_AFTERNOON[day] });
        } else {
          slots.push({ dayOfWeek: day, period, classId: c.id, subjectId: null, teacherId: null, customLabel: "PS" });
          ps++;
        }
      }
    }
    totalLessons += lessons;
    totalPs += ps;
    perClass.push({ classId: c.id, className: c.name, lessons, ps });
  }

  // ---------- 6. Post-generation verification ----------
  const errors = verifyTimetable(classes, tasks, slots);
  if (errors.length > 0) {
    return { ok: false, error: "Ukaguzi wa mwisho umegundua makosa, hakuna kilichohifadhiwa.", details: errors };
  }

  return {
    ok: true,
    slots,
    warnings,
    summary: { attempts, classes: classes.length, subjectPeriods: totalLessons, psPeriods: totalPs, perClass },
  };
}

/** Independent check: scheduled_periods === required_periods and zero collisions. */
function verifyTimetable(classes: GenClass[], tasks: Task[], slots: GenSlot[]): string[] {
  const errors: string[] = [];
  const classCell = new Set<string>();
  const teacherCell = new Set<string>();
  const counts = new Map<string, number>();
  const perDay = new Map<string, number[]>();

  for (const s of slots) {
    const ck = `${s.classId}-${s.dayOfWeek}-${s.period}`;
    if (classCell.has(ck)) errors.push(`Mgongano wa darasa: ${ck}`);
    classCell.add(ck);
    if (s.subjectId === null && !s.customLabel) errors.push(`Kipindi tupu: ${ck}`);
    if (s.teacherId !== null) {
      const tk = `${s.teacherId}-${s.dayOfWeek}-${s.period}`;
      if (teacherCell.has(tk)) errors.push(`Mgongano wa mwalimu: ${tk}`);
      teacherCell.add(tk);
    }
    if (s.subjectId !== null) {
      if (isBlocked(s.dayOfWeek, s.period)) errors.push(`Somo limeandikwa juu ya RELIGIO/MEWAKA: ${ck}`);
      const k = `${s.classId}-${s.subjectId}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
      const dk = `${k}-${s.dayOfWeek}`;
      perDay.set(dk, [...(perDay.get(dk) ?? []), s.period].sort((a, b) => a - b));
    }
  }
  for (const [dk, periods] of perDay) {
    if (periods.length > 2) errors.push(`Vipindi zaidi ya viwili kwa siku moja: ${dk}`);
    if (periods.length === 2) {
      const ok = (DOUBLE_STARTS as readonly number[]).includes(periods[0]) && periods[1] === periods[0] + 1;
      if (!ok) errors.push(`Double isiyo halali (inavuka Break/Lunch): ${dk} P${periods.join(",")}`);
    }
  }
  for (const t of tasks) {
    const got = counts.get(`${t.classId}-${t.subjectId}`) ?? 0;
    if (got !== t.required) errors.push(`${t.label}: yamewekwa ${got}, yanahitajika ${t.required}.`);
  }
  for (const c of classes) {
    let n = 0;
    for (const s of slots) if (s.classId === c.id) n++;
    if (n !== 45) errors.push(`${c.name}: vipindi ${n} badala ya 45.`);
  }
  return errors;
}
