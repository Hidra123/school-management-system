import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

// ---------- Enums ----------
export const genderEnum = pgEnum("gender", ["male", "female"]);
export const attendanceStatusEnum = pgEnum("attendance_status", [
  "present",
  "absent",
  "late",
  "excused",
]);
/**
 * Exam types for grades (Submit Scores).
 * "SE" and "CA" are the two CURRENT types — see src/lib/examTypes.ts:
 *   SE = School Examination, CA = Continuously Assessment.
 * The old values are kept only so existing rows and older clients keep
 * working; the UI never offers them and Neon SQL migrates old rows to SE/CA.
 */
export const examTypeEnum = pgEnum("exam_type", [
  "SE",
  "CA",
  "assignment",
  "quiz",
  "midterm",
  "final",
  "project",
]);
export const userRoleEnum = pgEnum("user_role", ["admin", "member"]);
export const attendanceSessionEnum = pgEnum("attendance_session", ["morning", "afternoon"]);
export const examStatusEnum = pgEnum("exam_status", ["active", "inactive"]);

// ---------- Auth Tables ----------
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  username: varchar("username", { length: 60 }).notNull().unique(),
  email: varchar("email", { length: 120 }).notNull().default(""),
  password: text("password").notNull(),
  rawPassword: varchar("raw_password", { length: 120 }).notNull().default(""),
  role: userRoleEnum("role").notNull().default("member"),
  active: boolean("active").notNull().default(true),
  mustChangePassword: boolean("must_change_password").notNull().default(true),
  // Human-readable staff role key (e.g. "class_teacher", "teacher", "academic_master",
  // "accountant", "sports", "lab", "librarian") used to show a role badge in the UI.
  staffRole: varchar("staff_role", { length: 40 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userPermissions = pgTable(
  "user_permissions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    permission: varchar("permission", { length: 60 }).notNull(),
  },
  (t) => [uniqueIndex("user_perm_idx").on(t.userId, t.permission)],
);

// ---------- School Tables ----------
export const classes = pgTable("classes", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 60 }).notNull(),
  section: varchar("section", { length: 40 }).notNull().default(""),
  capacity: integer("capacity").notNull().default(40),
    // The class teacher (homeroom) who fills student behaviour for this class.
  classTeacherId: integer("class_teacher_id").references(() => teachers.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const teachers = pgTable("teachers", {
  id: serial("id").primaryKey(),
  // Link to the login account in `users` (created automatically by admin)
  userId: integer("user_id")
    .unique()
    .references(() => users.id, { onDelete: "set null" }),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 120 }).notNull().default(""),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  subject: varchar("subject", { length: 100 }).notNull().default(""),
  qualification: varchar("qualification", { length: 150 }).notNull().default(""),
  hireDate: date("hire_date", { mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const subjects = pgTable("subjects", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  code: varchar("code", { length: 20 }).notNull().default(""),
  teacherId: integer("teacher_id").references(() => teachers.id, {
    onDelete: "set null",
  }),
  isOptional: boolean("is_optional").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Which classes a teacher is assigned to (many-to-many).
// A teacher only sees students/attendance/grades for their assigned classes,
// and only the subjects assigned to them (subjects.teacherId).
export const teacherClasses = pgTable(
  "teacher_classes",
  {
    id: serial("id").primaryKey(),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => teachers.id, { onDelete: "cascade" }),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("teacher_class_idx").on(t.teacherId, t.classId)],
);

export const students = pgTable(
  "students",
  {
    id: serial("id").primaryKey(),
    // Admission numbers are only unique WITHIN a class (many schools restart
    // numbering per class, e.g. every class has its own S6790-001, S6790-002...),
    // so there is intentionally NO global unique() on this column — see the
    // composite index below instead.
    admissionNo: varchar("admission_no", { length: 30 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    gender: genderEnum("gender").notNull().default("male"),
    classId: integer("class_id").references(() => classes.id, {
      onDelete: "set null",
    }),
    dateOfBirth: date("date_of_birth", { mode: "string" }),
    guardianName: varchar("guardian_name", { length: 120 }).notNull().default(""),
    guardianPhone: varchar("guardian_phone", { length: 40 }).notNull().default(""),
    guardianAddress: varchar("guardian_address", { length: 200 }).notNull().default(""),
    enrollmentDate: date("enrollment_date", { mode: "string" }),
    // Student photo for ID cards: small JPEG (about 300px) as a data URL, resized in the browser. '' = no photo.
    photoData: text("photo_data").notNull().default(""),
    registrationNo: varchar("registration_no", { length: 40 }).notNull().default(""),
  // Members (e.g. Academic Master) can admit students, but the admin approves them.
  admissionStatus: varchar("admission_status", { length: 12 }).notNull().default("approved"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // Admission number must be unique per class (not school-wide). Students
  // with no class assigned (classId IS NULL) are exempt from this check,
  // since NULL values are never considered equal in a Postgres unique index.
  (t) => [uniqueIndex("students_class_admission_no_idx").on(t.classId, t.admissionNo)],
);

export const attendance = pgTable(
  "attendance",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    // Attendance is taken twice a day: morning and afternoon.
    session: attendanceSessionEnum("session").notNull().default("morning"),
    status: attendanceStatusEnum("status").notNull().default("present"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("attendance_class_date_idx").on(t.classId, t.date),
    uniqueIndex("attendance_student_date_session_idx").on(t.studentId, t.date, t.session),
  ],
);

// ---------- Examinations (NECTA-style) ----------
export const exams = pgTable("exams", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  // ONLY two values are allowed: "SE" (School Examination) or
  // "CA" (Continuously Assessment) — validated in the API and enforced in the
  // UI dropdown. See src/lib/examTypes.ts.
  examType: varchar("exam_type", { length: 20 }).notNull().default("SE"),
  academicYear: varchar("academic_year", { length: 10 }).notNull().default(""),
  startDate: date("start_date", { mode: "string" }),
  endDate: date("end_date", { mode: "string" }),
  remarks: varchar("remarks", { length: 300 }).notNull().default(""),
  // Inactive exams are hidden from teachers (cannot submit scores against them).
  status: examStatusEnum("status").notNull().default("active"),
  // Exams created by the Academic Master wait for admin approval before teachers may use them.
  approvalStatus: varchar("approval_status", { length: 12 }).notNull().default("approved"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Which classes an exam applies to. No rows for an exam = applies to ALL classes
// (matches the "Leave blank for all classes" hint in the Create Examination form).
export const examClasses = pgTable(
  "exam_classes",
  {
    id: serial("id").primaryKey(),
    examId: integer("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("exam_class_idx").on(t.examId, t.classId)],
);

// Single global window during which teachers may submit exam scores.
// Stored as one row (id=1) rather than a generic key/value table for simplicity.
export const examSettings = pgTable("exam_settings", {
  id: serial("id").primaryKey(),
  submissionOpensAt: timestamp("submission_opens_at", { withTimezone: true }),
  submissionClosesAt: timestamp("submission_closes_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Behavioural ratings + comments shown on an individual student's report card.
// One row per (student, exam).
export const studentExamRemarks = pgTable(
  "student_exam_remarks",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    examId: integer("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    // JSON map of criteria label -> rating letter (A-F), e.g.
    // {"Communication Skills":"B","Team Work & Collaboration":"A"}
    behaviorRatings: text("behavior_ratings").notNull().default("{}"),
    academicComment: varchar("academic_comment", { length: 300 }).notNull().default(""),
    principalComment: varchar("principal_comment", { length: 300 }).notNull().default(""),
    academicMasterName: varchar("academic_master_name", { length: 120 }).notNull().default(""),
    headmasterName: varchar("headmaster_name", { length: 120 }).notNull().default(""),
  // Class Teacher behavioural assessments wait for admin approval before printing.
  approvalStatus: varchar("approval_status", { length: 12 }).notNull().default("approved"),
  // Same flag as a boolean for the report card and admin admissiions checks.
  isApproved: boolean("is_approved").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("student_exam_remarks_idx").on(t.studentId, t.examId)],
);

// Student behaviour (Class Teacher) printed on the report card. One row per (student, exam).
// ratings = JSON map of criterion -> level. Only status "submitted" shows on the report.
export const studentBehaviors = pgTable(
  "student_behaviors",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    examId: integer("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    ratings: text("ratings").notNull().default("{}"),
    status: varchar("status", { length: 12 }).notNull().default("draft"),
    submittedByName: varchar("submitted_by_name", { length: 120 }).notNull().default(""),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("student_behaviors_student_exam_idx").on(t.studentId, t.examId)],
);
export const grades = pgTable(
  "grades",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    // "SE" (School Examination) or "CA" (Continuously Assessment).
    examType: examTypeEnum("exam_type").notNull().default("SE"),
    term: varchar("term", { length: 60 }).notNull().default("Term 1"),
    // NULL = the student did not sit the exam (no score). 0 = sat and scored zero.
    // Never coerce one into the other. Existing rows keep their values.
    score: doublePrecision("score"),
    // Links a score entry to a specific named Examination (Manage Examinations
    // module). Nullable for backward compatibility with older ad-hoc scores
    // entered before this module existed (assignment/quiz/project entries
    // typically won't have an exam attached).
    examId: integer("exam_id").references(() => exams.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("grades_student_subject_idx").on(t.studentId, t.subjectId),
    index("grades_exam_idx").on(t.examId),
  ],
);

export const fees = pgTable("fees", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id")
    .notNull()
    .references(() => students.id, { onDelete: "cascade" }),
  description: varchar("description", { length: 160 }).notNull().default("School fee"),
  amount: doublePrecision("amount").notNull().default(0),
  paidAmount: doublePrecision("paid_amount").notNull().default(0),
  dueDate: date("due_date", { mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Timetable Tables ----------
export const timetableSettings = pgTable("timetable_settings", {
  id: serial("id").primaryKey(),
  councilName: varchar("council_name", { length: 150 })
    .notNull()
    .default("ROMBO DISTRICT COUNCIL"),
  schoolName: varchar("school_name", { length: 150 })
    .notNull()
    .default("MANGI WINGIA SECONDARY SCHOOL"),
  academicYear: varchar("academic_year", { length: 20 })
    .notNull()
    .default("2026"),
  title: varchar("title", { length: 150 })
    .notNull()
    .default("GENERAL TEACHING TIME TABLE: 2026"),
  breakTime: varchar("break_time", { length: 50 })
    .notNull()
    .default("10:40 - 11:00"),
  lunchTime: varchar("lunch_time", { length: 50 })
    .notNull()
    .default("13:00 - 13:30"),
  assemblyTime: varchar("assembly_time", { length: 50 })
    .notNull()
    .default("14:50 - 15:00"),
  extraCurriculumTime: varchar("extra_curriculum_time", { length: 50 })
    .notNull()
    .default("15:00 - 16:30"),
  mondayExtra: varchar("monday_extra", { length: 100 })
    .notNull()
    .default("Sport & Game"),
  tuesdayExtra: varchar("tuesday_extra", { length: 100 })
    .notNull()
    .default("Subject Clubs"),
  wednesdayExtra: varchar("wednesday_extra", { length: 100 })
    .notNull()
    .default("Debate"),
  thursdayExtra: varchar("thursday_extra", { length: 100 })
    .notNull()
    .default("Self Study"),
  fridayExtra: varchar("friday_extra", { length: 100 })
    .notNull()
    .default("General Cleanliness"),
  notes: text("notes")
    .notNull()
    .default(
      "Note: HIS/TZ – Historia ya Tanzania na Maadili, CIV – Civics, HIS – History, GEO – Geography, KISW – Kiswahili, ENG – English, PHY – Physics, CHEM – Chemistry, BIO – Biology, MATH – Mathematics, B/STD – Business Studies, CSC – Computer Science, PS – Private Studies.",
    ),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const timetableSlots = pgTable(
  "timetable_slots",
  {
    id: serial("id").primaryKey(),
    dayOfWeek: integer("day_of_week").notNull(), // 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri
    period: integer("period").notNull(), // 1 to 9
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id, {
      onDelete: "set null",
    }),
    teacherId: integer("teacher_id").references(() => teachers.id, {
      onDelete: "set null",
    }),
    customLabel: varchar("custom_label", { length: 50 }),
    room: varchar("room", { length: 50 }),
    academicYear: varchar("academic_year", { length: 20 })
      .notNull()
      .default("2026"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("timetable_slot_unique_idx").on(
      t.dayOfWeek,
      t.period,
      t.classId,
      t.academicYear,
    ),
    index("timetable_slot_class_idx").on(t.classId),
    index("timetable_slot_teacher_idx").on(t.teacherId),
  ],
);


// ---------- Teaching Assignments (subject x class per teacher) ----------
// The authoritative "who teaches WHAT subject in WHICH class" matrix. Small
// schools share subjects across teachers per class (e.g. Teacher X has
// Kiswahili in Form 3 & 4 while Teacher Y has the SAME subject in Form 1 & 2)
// - a single subjects.teacherId cannot express that, so assignments live here.
// One teacher per (subject, class) cell - enforced by the unique index below.
export const teacherSubjectClasses = pgTable(
  "teacher_subject_classes",
  {
    id: serial("id").primaryKey(),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => teachers.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("teacher_subject_class_idx").on(t.subjectId, t.classId)],
);


// ---------- Subject Logbook (Sehemu 10.4) ----------
// One logbook per teacher + subject + class + academic year. The teacher picks the topic parts
// from the TIE list (LessonPlanData.ts); the text is COPIED into the entry so later edits of that
// data file never change old logbooks. hodTeacherId = the Head of Department chosen by the teacher.
export const subjectLogbooks = pgTable(
  "subject_logbooks",
  {
    id: serial("id").primaryKey(),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => teachers.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    academicYear: varchar("academic_year", { length: 20 }).notNull().default(""),
    hodTeacherId: integer("hod_teacher_id").references(() => teachers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("subject_logbooks_unique").on(t.teacherId, t.subjectId, t.classId, t.academicYear)],
);

export const subjectLogbookEntries = pgTable(
  "subject_logbook_entries",
  {
    id: serial("id").primaryKey(),
    logbookId: integer("logbook_id")
      .notNull()
      .references(() => subjectLogbooks.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
    topic: varchar("topic", { length: 300 }).notNull().default(""),
    subTopic: varchar("sub_topic", { length: 300 }).notNull().default(""),
    concept: text("concept").notNull().default(""),
    dateFrom: date("date_from", { mode: "string" }),
    dateTo: date("date_to", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("subject_logbook_entries_logbook_idx").on(t.logbookId, t.sortOrder)],
);

// ---------- Admin Approvals & System Lock ----------
// One queue for every action the admin must approve (Approve Admissions page).
// New sensitive work submitted by members lands here as "pending"; the admin
// approves or rejects it, and the linked entity flips its own status column.
export const approvals = pgTable(
  "approvals",
  {
    id: serial("id").primaryKey(),
    // "student_admission" | "exam" | "behavior_remark" (extensible later: fees, publishing...)
    type: varchar("type", { length: 30 }).notNull(),
    // id of the entity (students.id / exams.id / student_exam_remarks.id)
    refId: integer("ref_id").notNull(),
    status: varchar("status", { length: 12 }).notNull().default("pending"), // pending | approved | rejected
    // Human-readable one-liner shown in the queue.
    summary: varchar("summary", { length: 300 }).notNull().default(""),
    submittedById: integer("submitted_by_id"),
    submittedByName: varchar("submitted_by_name", { length: 120 }).notNull().default(""),
    note: varchar("note", { length: 300 }).notNull().default(""),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("approvals_status_idx").on(t.status, t.type)],
);

// Single-row global switches (id = 1) — used by Monitor Dashboards to lock or
// unlock EVERY member account at once, or single accounts via users.active.
export const appSettings = pgTable("app_settings", {
  id: serial("id").primaryKey(),
  schoolName: varchar("school_name", { length: 200 })
    .notNull()
    .default("MANGI WINGIA SECONDARY SCHOOL"),
  councilName: varchar("council_name", { length: 200 })
    .notNull()
    .default("ROMBO DISTRICT COUNCIL"),
  motto: varchar("motto", { length: 300 })
    .notNull()
    .default("MANGI WINGIA SECONDARY SCHOOL: Honor All Build Together"),
  headOfSchoolName: varchar("head_of_school_name", { length: 160 })
    .notNull()
    .default("Saidi Rashid Mpambika"),
  logoData: text("logo_data").notNull().default(""),
  allAccountsLocked: boolean("all_accounts_locked").notNull().default(false),
  lockMessage: varchar("lock_message", { length: 200 }).notNull().default(""),
  // Phase 1b: values that used to be hardcoded in the code.
  currentTerm: varchar("current_term", { length: 60 }).notNull().default("Term 1"),
  defaultPassword: varchar("default_password", { length: 100 }).notNull().default("shulehub2025"),
  // Attendance %: >= good = green, >= risk = on track, >= critical = warning, below critical = red.
  // "At risk" means below attendanceRiskPct.
  attendanceGoodPct: integer("attendance_good_pct").notNull().default(90),
  attendanceRiskPct: integer("attendance_risk_pct").notNull().default(75),
  attendanceCriticalPct: integer("attendance_critical_pct").notNull().default(60),
  // Names & signatures printed on student report cards (Admin Settings).
  academicMasterName: varchar("academic_master_name", { length: 160 }).notNull().default(""),
  headSignatureData: text("head_signature_data").notNull().default(""),
  academicSignatureData: text("academic_signature_data").notNull().default(""),
  // Admission number format (Students -> Admission No Setting).
  admissionPrefix: varchar("admission_prefix", { length: 20 }).notNull().default("ADM"),
  admissionSeparator: varchar("admission_separator", { length: 1 }).notNull().default("-"),
  admissionDigits: integer("admission_digits").notNull().default(4),
  admissionStart: integer("admission_start").notNull().default(1),
  // Examination number format (Exam Logistics -> Examination Numbers), e.g. S6790-0001.
  examNoPrefix: varchar("exam_no_prefix", { length: 20 }).notNull().default(""),
  examNoSeparator: varchar("exam_no_separator", { length: 1 }).notNull().default("-"),
  examNoDigits: integer("exam_no_digits").notNull().default(4),
  examNoStart: integer("exam_no_start").notNull().default(1),
  // Document header lines printed at the top of official documents (Admin Settings).
  headerLine1: text("header_line_1").notNull().default("THE UNITED REPUBLIC OF TANZANIA"),
  headerLine2: text("header_line_2").notNull().default("PRIME MINISTER'S OFFICE"),
  headerLine3: text("header_line_3").notNull().default("REGIONAL ADMINISTRATION AND LOCAL GOVERNMENT"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Examination Numbers ----------
// One examination (registration) number per student, the same for every examination.
// Numbers are unique. A student who leaves keeps a gap; new students continue after the highest number in use.
export const examNumbers = pgTable("exam_numbers", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id")
    .notNull()
    .unique()
    .references(() => students.id, { onDelete: "cascade" }),
  examNumber: varchar("exam_number", { length: 40 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Student–Subject Mapping (Optional Subjects) ----------
// Enrolls specific students into optional/elective subjects in their class.
// Used by Academic Master (Map Students) and respected by Submit Scores.
export const studentSubjectMap = pgTable(
  "student_subject_map",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("student_subject_map_idx").on(t.studentId, t.subjectId)],
);

// ---------- Academic Year & Promotion ----------
export const academicYears = pgTable("academic_years", {
  id: serial("id").primaryKey(),
  year: varchar("year", { length: 10 }).notNull().unique(),
  isActive: boolean("is_active").notNull().default(false),
  studentsArchived: integer("students_archived").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Permanent archive of graduated students (Form 4 -> Alumni)
export const alumni = pgTable("alumni", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull(),
  admissionNo: varchar("admission_no", { length: 30 }).notNull().default(""),
  name: varchar("name", { length: 120 }).notNull(),
  gender: genderEnum("gender").notNull().default("male"),
  previousClassId: integer("previous_class_id"),
  previousClassName: varchar("previous_class_name", { length: 60 }).notNull().default(""),
  graduatedYear: varchar("graduated_year", { length: 10 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Teacher On Duty (T.O.D.) Reports ----------
export const todReports = pgTable(
  "tod_reports",
  {
    id: serial("id").primaryKey(),
    date: date("date", { mode: "string" }).notNull(),
    teacherId: integer("teacher_id").references(() => teachers.id, { onDelete: "set null" }),
    teacherName: varchar("teacher_name", { length: 120 }).notNull(),
    answers: text("answers").notNull().default("{}"),
    attendanceRows: text("attendance_rows").notNull().default("[]"),
    todComment: varchar("tod_comment", { length: 600 }).notNull().default(""),
    headComment: varchar("head_comment", { length: 600 }).notNull().default(""),
    headAcknowledged: boolean("head_acknowledged").notNull().default(false),
    councilName: varchar("council_name", { length: 150 })
      .notNull()
      .default("ROMBO DISTRICT COUNCIL"),
    schoolName: varchar("school_name", { length: 150 })
      .notNull()
      .default("MANGI WINGIA SECONDARY SCHOOL"),
    headmasterName: varchar("headmaster_name", { length: 120 })
      .notNull()
      .default("Saidi Rashid Mpambika"),
    motto: varchar("motto", { length: 200 })
      .notNull()
      .default("NAMBAWALA SECONDARY SCHOOL: Honor All Build Together"),
    todSignature: varchar("tod_signature", { length: 100 }).notNull().default(""),
    headSignature: varchar("head_signature", { length: 100 }).notNull().default(""),
    attendanceRate: doublePrecision("attendance_rate").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tod_teacher_date_idx").on(t.date, t.teacherName)],
);

// ---------- Types ----------
export type UserRow = typeof users.$inferSelect;
export type UserPermRow = typeof userPermissions.$inferSelect;
export type ClassRow = typeof classes.$inferSelect;
export type TeacherRow = typeof teachers.$inferSelect;
export type SubjectRow = typeof subjects.$inferSelect;
export type TeacherClassRow = typeof teacherClasses.$inferSelect;
export type StudentRow = typeof students.$inferSelect;
export type AttendanceRow = typeof attendance.$inferSelect;
export type GradeRow = typeof grades.$inferSelect;
export type FeeRow = typeof fees.$inferSelect;
export type ExamRow = typeof exams.$inferSelect;
export type ExamClassRow = typeof examClasses.$inferSelect;
export type ExamSettingsRow = typeof examSettings.$inferSelect;
export type StudentExamRemarksRow = typeof studentExamRemarks.$inferSelect;
export type TimetableSettingsRow = typeof timetableSettings.$inferSelect;
export type TimetableSlotRow = typeof timetableSlots.$inferSelect;
export type TeacherSubjectClassRow = typeof teacherSubjectClasses.$inferSelect;
export type SubjectLogbookRow = typeof subjectLogbooks.$inferSelect;
export type SubjectLogbookEntryRow = typeof subjectLogbookEntries.$inferSelect;
export type ApprovalRow = typeof approvals.$inferSelect;
export type AppSettingsRow = typeof appSettings.$inferSelect;
export type StudentSubjectMapRow = typeof studentSubjectMap.$inferSelect;
export type AcademicYearRow = typeof academicYears.$inferSelect;
export type AlumniRow = typeof alumni.$inferSelect;
export type TodReportRow = typeof todReports.$inferSelect;

// ---------- Tables that already exist in Neon (added to schema.ts in Phase 1a) ----------
// These were created by hand in Neon, so they were missing from this file.
// They are declared here ONLY so `drizzle-kit push` never proposes to drop them.
// Foreign keys and extra indexes in Neon are intentionally not declared (not verified).

// Security audit trail (read by /api/admin/audit via raw SQL).
export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  actorUserId: integer("actor_user_id"),
  action: varchar("action").notNull(),
  targetUserId: integer("target_user_id"),
  details: jsonb("details"),
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Active login sessions (read by /api/admin/sessions via raw SQL).
export const userSessions = pgTable("user_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  tokenHash: varchar("token_hash").notNull(),
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

// Messages module (page is still a placeholder; tables are empty and unused by code).
export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  senderId: integer("sender_id").notNull(),
  subject: varchar("subject").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const messageRecipients = pgTable("message_recipients", {
  id: serial("id").primaryKey(),
  messageId: integer("message_id").notNull(),
  recipientId: integer("recipient_id").notNull(),
  readAt: timestamp("read_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AuditLogRow = typeof auditLogs.$inferSelect;
export type UserSessionRow = typeof userSessions.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
export type MessageRecipientRow = typeof messageRecipients.$inferSelect;


// ---------------------------------------------------------------------------
// Grading & Division settings (one scale per academic year).
// Letters A–F, points 1–5 and the division names are fixed (NECTA);
// only the score boundaries below are editable by Admin in System Settings.
// ---------------------------------------------------------------------------
export const gradingScales = pgTable("grading_scales", {
  id: serial("id").primaryKey(),
  academicYear: varchar("academic_year", { length: 10 }).notNull().unique(),
  // Comma-separated, lower-case words; a subject whose name contains one is a "core" subject.
  coreSubjectKeywords: varchar("core_subject_keywords", { length: 300 }).notNull().default("kiswahili,historia"),
  // Division and Points are worked out from the student's best N subjects (NECTA uses 7).
  divisionBestSubjects: integer("division_best_subjects").notNull().default(7),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Lowest score (0-100) that earns each letter grade: A, B, C, D, F.
export const gradeBands = pgTable(
  "grade_bands",
  {
    id: serial("id").primaryKey(),
    scaleId: integer("scale_id")
      .notNull()
      .references(() => gradingScales.id, { onDelete: "cascade" }),
    grade: varchar("grade", { length: 1 }).notNull(),
    minScore: integer("min_score").notNull(),
  },
  (t) => [unique("grade_bands_scale_grade_uq").on(t.scaleId, t.grade)],
);

// Highest points (scaled to a 7-subject equivalent) allowed for Division I, II, III, IV.
// Anything above the Division IV limit is Division 0.
export const divisionBands = pgTable(
  "division_bands",
  {
    id: serial("id").primaryKey(),
    scaleId: integer("scale_id")
      .notNull()
      .references(() => gradingScales.id, { onDelete: "cascade" }),
    division: varchar("division", { length: 3 }).notNull(),
    maxPoints: integer("max_points").notNull(),
  },
  (t) => [unique("division_bands_scale_division_uq").on(t.scaleId, t.division)],
);
