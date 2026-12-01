export const ACADEMIC_SECTIONS = [
  {
    href: "/students",
    label: "School Setup",
    icon: "🏫",
    items: [
      { href: "/students", label: "Student Admissions", icon: "👨‍🎓" },
      { href: "/classes", label: "Manage Classes", icon: "🏫" },
      { href: "/subjects", label: "Manage Subjects", icon: "📚" },
      { href: "/map-students", label: "Map Students", icon: "👥" },
    ],
  },
  {
    href: "/grades",
    label: "Grade Management",
    icon: "📊",
    items: [
      { href: "/grades", label: "Submit Scores", icon: "📝" },
      { href: "/grades/tracking", label: "Tracking Scores", icon: "📊" },
    ],
  },
  {
    href: "/attendance-tracking",
    label: "School Operations",
    icon: "📅",
    items: [
      { href: "/attendance-tracking", label: "Attendance Tracking", icon: "🗓️" },
      { href: "/year-progression", label: "Year Progression", icon: "➔" },
      { href: "/timetable", label: "Manage Timetable", icon: "📅" },
    ],
  },
  {
    href: "/lesson-plans",
    label: "Teaching & Learning",
    icon: "📚",
    items: [
      { href: "/lesson-plans", label: "Lesson Plans", icon: "📖", tag: "TIE" },
      { href: "/logbook", label: "Subject Log Book", icon: "📓", tag: "TIE" },
      { href: "/tod", label: "TOD Report", icon: "🔰" },
    ],
  },
] as const;

export const ACADEMIC_DIRECT_LINKS = [
  { href: "/messages", label: "Messages", icon: "💬" },
  { href: "/profile", label: "My Profile", icon: "👤" },
] as const;
