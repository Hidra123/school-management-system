// Helpers for the Subject Logbook (Sehemu 10.4).
// No server-only imports here: used by the API routes, the print template and the page.

import { LESSON_PARTS, resolveLessonSubject } from "@/data/LessonPlanData";

// ---------- Shared types ----------

export type LogbookEntry = {
  id: number;
  topic: string;
  subTopic: string;
  concept: string;
  dateFrom: string | null; // YYYY-MM-DD
  dateTo: string | null; // YYYY-MM-DD
};

/** Topic -> sub-topics -> concepts, taken from the TIE list (LessonPlanData.ts). */
export type LogbookTopicTree = {
  topic: string;
  subtopics: { subtopic: string; concepts: string[] }[];
}[];

// ---------- Limits (used by the API to validate and by the form to cap input) ----------

export const LOGBOOK_TOPIC_MAX = 300;
export const LOGBOOK_SUBTOPIC_MAX = 300;
export const LOGBOOK_CONCEPT_MAX = 2000;

/**
 * Row slots on one printed A4 landscape page. Each slot is 10.5 mm tall (the row height of the paper
 * format), so 12 slots + title, school block and table header fit on one page.
 */
export const LOGBOOK_ROWS_PER_PAGE = 12;

// ---------- Class name -> form number ----------

/** "Form 1 A", "F2", "Form IV" ... -> 1..4. Returns null when the class is not a Form. */
export function formFromClassName(className: string): 1 | 2 | 3 | 4 | null {
  const name = className.trim().toUpperCase();
  const match = name.match(/^(?:FORM\s*|F\s*)(IV|III|II|I|[1-4]|ONE|TWO|THREE|FOUR)(?=$|[\sA-Z])/);
  if (!match) return null;
  const value = match[1];
  if (value === "I" || value === "1" || value === "ONE") return 1;
  if (value === "II" || value === "2" || value === "TWO") return 2;
  if (value === "III" || value === "3" || value === "THREE") return 3;
  if (value === "IV" || value === "4" || value === "FOUR") return 4;
  return null;
}

// ---------- TIE topic list for a subject + class ----------

/**
 * Topics, sub-topics and concepts for the chosen subject and class, in the order of the TIE list.
 * Returns an empty list when the subject (or the form) is not in LessonPlanData.ts:
 * the page then lets the teacher type Topic / Sub-topic / Concept by hand.
 */
export function buildTopicTree(subjectName: string, className: string): LogbookTopicTree {
  const subject = resolveLessonSubject(subjectName);
  const form = formFromClassName(className);
  if (!subject || !form) return [];

  const tree: LogbookTopicTree = [];
  for (const part of LESSON_PARTS) {
    if (part.subject !== subject || part.form !== form) continue;

    let topic = tree.find((t) => t.topic === part.topic);
    if (!topic) {
      topic = { topic: part.topic, subtopics: [] };
      tree.push(topic);
    }
    let sub = topic.subtopics.find((s) => s.subtopic === part.subtopic);
    if (!sub) {
      sub = { subtopic: part.subtopic, concepts: [] };
      topic.subtopics.push(sub);
    }
    if (!sub.concepts.includes(part.part)) sub.concepts.push(part.part);
  }
  return tree;
}

// ---------- Signature text made from a name ----------

const TITLE_WORDS = new Set([
  "mr", "mrs", "ms", "miss", "dr", "prof", "sir", "madam", "mwl", "mwalimu", "bw", "bi", "ndg",
]);

function tidyWord(word: string): string {
  // "OMARI" or "omari" -> "Omari"; mixed case such as "McDonald" is kept as typed.
  if (word === word.toUpperCase() || word === word.toLowerCase()) {
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }
  return word;
}

/**
 * "Hidra Ramadhani Omari" -> "H.R.Omari"; "Hidra Omari" -> "H.Omari"; "Hidra" -> "Hidra".
 * Titles such as Mr, Mrs, Dr, Mwl are ignored.
 */
export function signatureFromName(fullName: string): string {
  const words = fullName
    .replace(/[.,]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0 && !TITLE_WORDS.has(w.toLowerCase()));

  if (words.length === 0) return fullName.trim();
  if (words.length === 1) return tidyWord(words[0]);

  const last = tidyWord(words[words.length - 1]);
  const initials = words.slice(0, -1).map((w) => w.charAt(0).toUpperCase());
  return `${initials.join(".")}.${last}`;
}

// ---------- Dates ----------

export function isValidDateString(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** "2026-11-30" -> "30/11/2026". Empty text for a missing date. */
export function formatDMY(value: string | null | undefined): string {
  if (!value) return "";
  const [y, m, d] = value.split("-");
  return y && m && d ? `${d}/${m}/${y}` : value;
}
