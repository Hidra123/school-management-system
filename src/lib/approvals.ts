import { db } from "@/db";
import { appSettings } from "@/db/schema";

// NOTE: the admission/exam approval workflow was removed (Sehemu 10.3).
// This file now only holds the app-settings helpers; it will be renamed in the Contract phase.

// ---------- System lock (Monitor Dashboards) ----------
export async function ensureAppSettings() {
  const [row] = await db.select().from(appSettings).limit(1);
  if (row) return row;
  const [created] = await db.insert(appSettings).values({}).returning();
  return created;
}

export async function systemLockState(): Promise<{ locked: boolean; message: string }> {
  const row = await ensureAppSettings();
  return { locked: row.allAccountsLocked, message: row.lockMessage };
}
