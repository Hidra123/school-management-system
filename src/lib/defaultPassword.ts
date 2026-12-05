import { ensureAppSettings } from "@/lib/approvals";

/**
 * Default password for new staff accounts and password resets.
 * It is set by Admin in System Settings (database), not in the code.
 */
export async function getDefaultPassword(): Promise<string> {
  const row = await ensureAppSettings();
  return row.defaultPassword;
}
