import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  classes,
  subjects,
  teacherSubjectClasses,
  teachers,
  timetableSettings,
  timetableSlots,
} from "@/db/schema";
import { dbErrorResponse } from "@/lib/apiError";
import { getActiveYear } from "@/lib/activeYear";
import { ensureAppSettings } from "@/lib/approvals";
import { getSessionUser, hasPermission, requireAuth } from "@/lib/auth";
import { getAssignedClassIds, getTeacherByUserId } from "@/lib/teachers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getSessionUser();
  const authErr = requireAuth(user);
  if (authErr || !user) return authErr ?? Response.json({ error: "Not authenticated" }, { status: 401 });

  try {
    const teacher = await getTeacherByUserId(user.id);
    const canView =
      user.role === "admin" ||
      user.staffRole === "academic_master" ||
      hasPermission(user, "timetable.view") ||
      !!teacher;

    if (!canView) {
      return Response.json(
        { error: "You do not have permission for this action." },
        { status: 403 },
      );
    }
    const url = new URL(req.url);
    const activeYear = await getActiveYear();
    let academicYear = url.searchParams.get("academicYear")?.trim() || activeYear;

    // Safety net: if the active academic year has NO timetable slots (e.g. the active
    // year was switched but the timetable was built for the previous one), show the
    // most recent year that does have slots instead of an empty timetable.
    if (!url.searchParams.get("academicYear")) {
      const [hasActive] = await db
        .select({ id: timetableSlots.id })
        .from(timetableSlots)
        .where(eq(timetableSlots.academicYear, academicYear))
        .limit(1);
      if (!hasActive) {
        const [latest] = await db
          .select({ year: timetableSlots.academicYear })
          .from(timetableSlots)
          .orderBy(desc(timetableSlots.academicYear))
          .limit(1);
        if (latest) academicYear = latest.year;
      }
    }

    const isManager =
      user.role === "admin" ||
      user.staffRole === "academic_master" ||
      hasPermission(user, "timetable.manage");

    let assignedClassIds: number[] = [];
    if (teacher) {
      assignedClassIds = await getAssignedClassIds(teacher.id);
    }

    // 1. Settings (fallback defaults if table is empty)
    const settingsList = await db.select().from(timetableSettings).limit(1);
    const school = await ensureAppSettings();
    const settings = settingsList[0] ?? {
      id: 1,
      councilName: school.councilName,
      schoolName: school.schoolName,
      academicYear: activeYear,
      title: `GENERAL TEACHING TIME TABLE: ${activeYear}`,
      breakTime: "10:40 - 11:00",
      lunchTime: "13:00 - 13:30",
      assemblyTime: "14:50 - 15:00",
      extraCurriculumTime: "15:00 - 16:30",
      mondayExtra: "Sport & Game",
      tuesdayExtra: "Subject Clubs",
      wednesdayExtra: "Debate",
      thursdayExtra: "Self Study",
      fridayExtra: "General Cleanliness",
      notes:
        "Note: HIS/TZ – Historia ya Tanzania na Maadili, CIV – Civics, HIS – History, GEO – Geography, KISW – Kiswahili, ENG – English, PHY – Physics, CHEM – Chemistry, BIO – Biology, MATH – Mathematics, B/STD – Business Studies, CSC – Computer Science, PS – Private Studies.",
      updatedAt: new Date().toISOString(),
    };

    // 2. Classes
    const allClasses = await db
      .select({
        id: classes.id,
        name: classes.name,
        section: classes.section,
        capacity: classes.capacity,
      })
      .from(classes)
      .orderBy(asc(classes.id));

    // 3. Subjects
    const allSubjects = await db
      .select({
        id: subjects.id,
        name: subjects.name,
        code: subjects.code,
        teacherId: subjects.teacherId,
      })
      .from(subjects)
      .orderBy(asc(subjects.name));

    // 4. Teachers
    const allTeachers = await db
      .select({
        id: teachers.id,
        name: teachers.name,
        subject: teachers.subject,
        phone: teachers.phone,
        email: teachers.email,
        qualification: teachers.qualification,
      })
      .from(teachers)
      .orderBy(asc(teachers.name));

    // 5. Look up real teacher assignments from teacher_subject_classes
    // (This guarantees that when Admin assigns/reassigns teachers in Manage Teachers,
    // the timetable immediately displays the correct teacher for each class and subject).
    const tscList = await db
      .select({
        subjectId: teacherSubjectClasses.subjectId,
        classId: teacherSubjectClasses.classId,
        teacherId: teacherSubjectClasses.teacherId,
        teacherName: teachers.name,
      })
      .from(teacherSubjectClasses)
      .innerJoin(teachers, eq(teacherSubjectClasses.teacherId, teachers.id));

    const tscMap = new Map<string, { teacherId: number; teacherName: string }>();
    for (const tsc of tscList) {
      tscMap.set(`${tsc.subjectId}-${tsc.classId}`, {
        teacherId: tsc.teacherId,
        teacherName: tsc.teacherName,
      });
    }

    // 6. Timetable slots with joined info
    const rawSlots = await db
      .select({
        id: timetableSlots.id,
        dayOfWeek: timetableSlots.dayOfWeek,
        period: timetableSlots.period,
        classId: timetableSlots.classId,
        subjectId: timetableSlots.subjectId,
        teacherId: timetableSlots.teacherId,
        customLabel: timetableSlots.customLabel,
        room: timetableSlots.room,
        academicYear: timetableSlots.academicYear,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        teacherName: teachers.name,
        className: classes.name,
        classSection: classes.section,
      })
      .from(timetableSlots)
      .leftJoin(subjects, eq(timetableSlots.subjectId, subjects.id))
      .leftJoin(teachers, eq(timetableSlots.teacherId, teachers.id))
      .leftJoin(classes, eq(timetableSlots.classId, classes.id))
      .where(eq(timetableSlots.academicYear, academicYear))
      .orderBy(
        asc(timetableSlots.dayOfWeek),
        asc(timetableSlots.classId),
        asc(timetableSlots.period),
      );

    // Resolve effective teacher: if subjectId & classId are assigned in teacher_subject_classes,
    // that assigned teacher ALWAYS takes precedence over old static slot values.
    const teacherNameById = new Map(allTeachers.map((t) => [t.id, t.name]));
    const subjectTeacherById = new Map(allSubjects.map((sb) => [sb.id, sb.teacherId]));
    const resolvedSlots = rawSlots.map((s) => {
      if (s.subjectId && s.classId) {
        const assigned = tscMap.get(`${s.subjectId}-${s.classId}`);
        if (assigned) {
          return {
            ...s,
            teacherId: assigned.teacherId,
            teacherName: assigned.teacherName,
          };
        }
        // Fallback 1: teacher stored on the slot itself (already joined above).
        if (s.teacherId) return s;
        // Fallback 2: legacy subjects.teacherId so the slot never loses its teacher.
        const legacyId = subjectTeacherById.get(s.subjectId);
        if (legacyId) {
          return { ...s, teacherId: legacyId, teacherName: teacherNameById.get(legacyId) ?? null };
        }
      }
      return s;
    });

    return Response.json({
      settings: { ...settings, academicYear },
      slots: resolvedSlots,
      classes: allClasses,
      subjects: allSubjects,
      teachers: allTeachers,
      isManager,
      teacherId: teacher?.id ?? null,
      teacherName: teacher?.name ?? null,
      assignedClassIds,
    });
  } catch (e) {
    return dbErrorResponse(e, "load timetable");
  }
}
