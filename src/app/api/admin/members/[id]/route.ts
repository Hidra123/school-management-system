import { eq } from "drizzle-orm";
import { db } from "@/db";
import { teachers, userPermissions, users } from "@/db/schema";
import { createPasswordHash, getSessionUser, requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, ctx: Ctx) {
  const user = await getSessionUser();
  const err = requireAdmin(user);
  if (err) return err;

  const { id } = await ctx.params;
  const num = Number(id);
  if (!Number.isInteger(num)) return Response.json({ error: "Invalid ID." }, { status: 400 });

  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ error: "Invalid request data." }, { status: 400 });

  const values: Partial<typeof users.$inferInsert> = {};
  if (typeof body.name === "string" && body.name.trim()) values.name = body.name.trim();
  if (typeof body.username === "string" && body.username.trim()) values.username = body.username.trim();
  if (typeof body.email === "string") values.email = body.email.trim();
  if (typeof body.password === "string" && body.password.length >= 4) {
    values.password = await createPasswordHash(body.password);
    values.rawPassword = body.password;
    // A password set by Admin is temporary: the person must choose their own at next sign-in.
    values.mustChangePassword = true;
  }
  if (body.role === "admin" || body.role === "member") values.role = body.role;
  if (typeof body.active === "boolean") values.active = body.active;
  if (typeof body.mustChangePassword === "boolean") values.mustChangePassword = body.mustChangePassword;

  if (Object.keys(values).length > 0) {
    const [updated] = await db.update(users).set(values).where(eq(users.id, num)).returning();
    if (!updated) return Response.json({ error: "User not found." }, { status: 404 });
    // Keep the linked teacher profile in sync
    const teacherSync: Partial<typeof teachers.$inferInsert> = {};
    if (values.name) teacherSync.name = values.name;
    if (values.email !== undefined) teacherSync.email = values.email;
    if (Object.keys(teacherSync).length > 0) {
      await db.update(teachers).set(teacherSync).where(eq(teachers.userId, num));
    }
  }

  if (Array.isArray(body.permissions)) {
    await db.delete(userPermissions).where(eq(userPermissions.userId, num));
    if (body.permissions.length > 0) {
      await db.insert(userPermissions).values(
        body.permissions.map((p: string) => ({ userId: num, permission: p })),
      );
    }
  }

  const [u] = await db.select().from(users).where(eq(users.id, num));
  const perms = await db
    .select({ permission: userPermissions.permission })
    .from(userPermissions)
    .where(eq(userPermissions.userId, num));

  return Response.json({
    id: u.id,
    name: u.name,
    username: u.username,
    email: u.email,
    role: u.role,
    active: u.active,
    rawPassword: u.mustChangePassword ? u.rawPassword : "",
    mustChangePassword: u.mustChangePassword,
    permissions: u.role === "admin" ? ["*"] : perms.map((p) => p.permission),
    createdAt: u.createdAt,
  });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const user = await getSessionUser();
  const err = requireAdmin(user);
  if (err) return err;

  const { id } = await ctx.params;
  const num = Number(id);
  if (!Number.isInteger(num)) return Response.json({ error: "Invalid ID." }, { status: 400 });
  if (user!.id === num) return Response.json({ error: "You cannot delete your own account." }, { status: 400 });

  // Remove linked teacher profile first, then the account
  await db.delete(teachers).where(eq(teachers.userId, num));
  await db.delete(users).where(eq(users.id, num));
  return Response.json({ ok: true });
}
