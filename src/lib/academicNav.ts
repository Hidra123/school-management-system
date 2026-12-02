// Navigation structure for the Academic (academic_master) role ONLY.
export type AcademicTab = { href: string; label: string; icon: string; tag?: string };
export type AcademicSection = {
  key: string;
  label: string;
  icon: string;
  defaultHref: string;
  tabs: AcademicTab[];
};

export const ACADEMIC_SECTIONS: AcademicSection[] = [
  {
    key: "setup",
    label: "School Setup",
    icon: "🏫",
    defaultHref: "/students",
    tabs: [
      { href: "/students", label: "Student Admissions", icon: "👨‍🎓" },
      { href: "/classes", label: "Manage Classes", icon: "🏫" },
      { href: "/subjects", label: "Manage Subjects", icon: "📚" },
      { href: "/map-students", label: "Map Students", icon: "👥" },
    ],
  },
  {
    key: "grades",
    label: "Grade Management",
    icon: "📊",
    defaultHref: "/grades",
    tabs: [
      { href: "/grades", label: "Submit Scores", icon: "📝" },
      { href: "/grades/tracking", label: "Tracking Scores", icon: "📊" },
      { href: "/exams", label: "Examination Center", icon: "📋" },
    ],
  },
  {
    key: "logistics",
    label: "Exam Logistics",
    icon: "🗂️",
    defaultHref: "/exam-logistics",
    tabs: [{ href: "/exam-logistics", label: "Exam Logistics & Cards", icon: "🗂️" }],
  },
  {
    key: "operations",
    label: "School Operations",
    icon: "📅",
    defaultHref: "/attendance-tracking",
    tabs: [
      { href: "/attendance-tracking", label: "Attendance Tracking", icon: "🗓️" },
      { href: "/year-progression", label: "Year Progression", icon: "➔" },
      { href: "/timetable", label: "Manage Timetable", icon: "📅" },
    ],
  },
  {
    key: "teaching",
    label: "Teaching & Learning",
    icon: "📚",
    defaultHref: "/lesson-plans",
    tabs: [
      { href: "/lesson-plans", label: "Lesson Plans", icon: "📖", tag: "TIE" },
      { href: "/logbook", label: "Subject Log Book", icon: "📓", tag: "TIE" },
      { href: "/tod", label: "TOD Report", icon: "🔰" },
    ],
  },
];

export const ACADEMIC_MESSAGES = { href: "/messages", label: "Messages", icon: "💬" };
export const ACADEMIC_PROFILE = { href: "/profile", label: "My Profile", icon: "👤" };

// Extra URL aliases that still belong to a section (keeps the tab bar on related pages).
const ALIASES: Record<string, string[]> = {
  setup: ["/academic/map-students"],
  operations: ["/academic/year-progression"],
};

function matches(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

export function findAcademicSection(pathname: string): AcademicSection | null {
  for (const s of ACADEMIC_SECTIONS) {
    if (s.tabs.some((t) => matches(pathname, t.href))) return s;
    if ((ALIASES[s.key] ?? []).some((a) => matches(pathname, a))) return s;
  }
  // /grades/report etc. still belong to Grade Management
  if (matches(pathname, "/grades")) return ACADEMIC_SECTIONS[1];
  return null;
}

/** Longest-prefix match so /grades does not stay active on /grades/tracking. */
export function activeAcademicTab(section: AcademicSection, pathname: string): string | null {
  let best: string | null = null;
  for (const t of section.tabs) {
    if (matches(pathname, t.href) && (!best || t.href.length > best.length)) best = t.href;
  }
  return best;
}
