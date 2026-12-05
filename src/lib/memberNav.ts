// Sidebar layouts for the two teaching roles ONLY: Class Teacher and Subject Teacher.
// Admin and Academic have their own navigation (ADMIN_SIDEBAR / academicNav.ts).
// Every item is still filtered by the user's permissions; `perm: null` = always shown.

export type MemberNavItem = {
  href: string;
  label: string;
  icon: string;
  perm: string | null;
  group: string;
};

const dashboard: MemberNavItem = { href: "/", label: "Dashboard", icon: "📊", perm: "dashboard", group: "HOME BASE" };
const assignments = (group: string): MemberNavItem => ({ href: "/assignments", label: "Assignments", icon: "📄", perm: "assignments.view", group });
const students = (group: string): MemberNavItem => ({ href: "/students", label: "Students", icon: "👨‍🎓", perm: "students.view", group });
const classes = (group: string): MemberNavItem => ({ href: "/classes", label: "Classes", icon: "🏫", perm: "classes.view", group });
const subjects = (group: string): MemberNavItem => ({ href: "/subjects", label: "Subjects", icon: "📚", perm: "subjects.view", group });
const submitScores = (group: string): MemberNavItem => ({ href: "/grades", label: "Submit Scores", icon: "📝", perm: "grades.view", group });
const scoreTracking = (group: string): MemberNavItem => ({ href: "/grades/tracking", label: "Score Tracking", icon: "📊", perm: "grades.track", group });
const timetable: MemberNavItem = { href: "/timetable", label: "Timetable", icon: "📅", perm: "timetable.view", group: "DAILY ROUTINE" };

const dutiesAndAccount: MemberNavItem[] = [
  { href: "/lesson-plans", label: "Lesson Plans", icon: "📖", perm: "lessonplan.view", group: "TEACHING & DUTIES" },
  { href: "/logbook", label: "Subject Log Book", icon: "📓", perm: "logbook.view", group: "TEACHING & DUTIES" },
  { href: "/tod", label: "Teacher On Duty", icon: "🔰", perm: "tod.view", group: "TEACHING & DUTIES" },
  { href: "/grades/report", label: "Submission Report", icon: "📈", perm: "grades.report", group: "TEACHING & DUTIES" },
  { href: "/messages", label: "Messages", icon: "💬", perm: "messages.view", group: "ACCOUNT" },
  { href: "/profile", label: "Change Password", icon: "🔑", perm: null, group: "ACCOUNT" },
];

const CLASS_TEACHER_NAV: MemberNavItem[] = [
  dashboard,
  assignments("MY CLASSROOM"),
  students("MY CLASSROOM"),
  classes("MY CLASSROOM"),
  subjects("MY CLASSROOM"),
  { href: "/behavior", label: "Student Behaviour", icon: "🌟", perm: "behavior.manage", group: "MY CLASSROOM" },
  submitScores("MY CLASSROOM"),
  scoreTracking("MY CLASSROOM"),
  { href: "/attendance", label: "Attendance", icon: "✅", perm: "attendance.view", group: "DAILY ROUTINE" },
  timetable,
  ...dutiesAndAccount,
];

const SUBJECT_TEACHER_NAV: MemberNavItem[] = [
  dashboard,
  assignments("MY TEACHING"),
  students("MY TEACHING"),
  classes("MY TEACHING"),
  subjects("MY TEACHING"),
  submitScores("MY TEACHING"),
  scoreTracking("MY TEACHING"),
  timetable,
  ...dutiesAndAccount,
];

/** Returns the layout for a teaching role, or null for any other role (old sidebar is used). */
export function memberNavFor(staffRole: string | null | undefined): MemberNavItem[] | null {
  if (staffRole === "class_teacher") return CLASS_TEACHER_NAV;
  if (staffRole === "teacher") return SUBJECT_TEACHER_NAV;
  return null;
}
