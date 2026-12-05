import { ensureAppSettings } from "@/lib/approvals";
import type { AttendanceLevels } from "@/lib/attendanceHelpers";

/** Reads the attendance levels Admin saved in System Settings (server only). */
export async function loadAttendanceLevels(): Promise<AttendanceLevels> {
  const row = await ensureAppSettings();
  return {
    goodPct: row.attendanceGoodPct,
    riskPct: row.attendanceRiskPct,
    criticalPct: row.attendanceCriticalPct,
  };
}
