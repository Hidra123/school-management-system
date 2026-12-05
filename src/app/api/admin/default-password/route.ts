import { requireAdmin, getSessionUser } from "@/lib/auth";
import { dbErrorResponse } from "@/lib/apiError";
import { getDefaultPassword } from "@/lib/defaultPassword";

export const dynamic = "force-dynamic";

/** Admin only: the default password is shown to Admin in the staff screens, never to other roles. */
export async function GET() {
  const user = await getSessionUser();
  const err = requireAdmin(user);
  if (err) return err;
  try {
    return Response.json({ defaultPassword: await getDefaultPassword() });
  } catch (e) {
    return dbErrorResponse(e, "load the default password");
  }
}
