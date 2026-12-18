"use server";

import { invalidateAuthCache } from "@/lib/auth";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { RESERVED } from "@/lib/permissions";
import { assertSuperAdmin } from "@/lib/rbac-admin";

/** Super Admin only. Replaces a role's permission set from checkbox fields `perm` (multi). */
export const saveRolePermissions = guarded("permissions.manage", async (actor, f) => {
  assertSuperAdmin(actor);
  const roleId = fd.int(f, "roleId");
  const role = await db.role.findUniqueOrThrow({ where: { id: roleId }, include: { permissions: { include: { permission: true } } } });
  if (role.key === "SUPER_ADMIN") return { ok: false, error: "Super Admin always has full access." };
  const wanted = new Set(f.getAll("perm").map(String).filter((k) => !RESERVED.has(k)));
  const all = await db.permission.findMany();
  const before = role.permissions.map((p) => p.permission.key).sort();
  const after = all.filter((p) => wanted.has(p.key)).map((p) => p.key).sort();
  await db.$transaction([
    db.rolePermission.deleteMany({ where: { roleId } }),
    db.rolePermission.createMany({ data: all.filter((p) => wanted.has(p.key)).map((p) => ({ roleId, permissionId: p.id })) }),
  ]);
  const added = after.filter((k) => !before.includes(k));
  const removed = before.filter((k) => !after.includes(k));
  await audit(actor, "permission.role_change", "role", roleId, `${role.name}: +${added.length} / -${removed.length} permissions`, { permissions: before, removed }, { permissions: after, added });
  invalidateAuthCache();
  return { ok: true, message: `Permissions for ${role.name} saved (${added.length} added, ${removed.length} removed)` };
});

const roleSchema = z.object({
  name: z.string().trim().min(2).max(120),
  key: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9_]{1,40}$/, "Use letters, numbers and underscores"),
  description: z.string().max(500),
  level: z.coerce.number().int().min(1).max(99),
});

export const saveRole = guarded("permissions.manage", async (actor, f) => {
  assertSuperAdmin(actor);
  const id = fd.optInt(f, "id");
  if (id) {
    const r = await db.role.findUniqueOrThrow({ where: { id } });
    if (r.key === "SUPER_ADMIN") return { ok: false, error: "Super Admin role cannot be changed." };
    const d = roleSchema.omit({ key: true }).parse({ name: fd.str(f, "name"), description: fd.str(f, "description"), level: fd.str(f, "level") });
    await db.role.update({ where: { id }, data: { ...d, description: d.description || null } });
    await db.user.updateMany({ where: { roleId: id }, data: { sessionVersion: { increment: 1 } } });
    await audit(actor, "role.update", "role", id, `Role ${r.name} updated`, r, d);
    invalidateAuthCache();
    return { ok: true, message: "Role saved" };
  }
  const d = roleSchema.parse({ name: fd.str(f, "name"), key: fd.str(f, "key"), description: fd.str(f, "description"), level: fd.str(f, "level") });
  const copyFrom = fd.optInt(f, "copyFrom");
  const role = await db.role.create({ data: { ...d, description: d.description || null, isSystem: false } });
  if (copyFrom) {
    const src = await db.rolePermission.findMany({ where: { roleId: copyFrom }, include: { permission: true } });
    await db.rolePermission.createMany({ data: src.filter((s) => !RESERVED.has(s.permission.key)).map((s) => ({ roleId: role.id, permissionId: s.permissionId })) });
  }
  await audit(actor, "role.create", "role", role.id, `Created role ${role.name}`, null, d);
  invalidateAuthCache();
  return { ok: true, message: "Role created", redirectTo: `/admin/roles/${role.id}/` };
});

export const deleteRole = guarded("permissions.manage", async (actor, f) => {
  assertSuperAdmin(actor);
  const id = fd.int(f, "id");
  const r = await db.role.findUniqueOrThrow({ where: { id }, include: { _count: { select: { users: true } } } });
  if (r.isSystem) return { ok: false, error: "System roles cannot be deleted." };
  if (r._count.users) return { ok: false, error: "Reassign this role's users first." };
  await db.role.delete({ where: { id } });
  await audit(actor, "role.delete", "role", id, `Deleted role ${r.name}`, r, null);
  invalidateAuthCache();
  return { ok: true, message: "Role deleted", redirectTo: "/admin/roles/" };
});

/** Per-user overrides: fields `ov_<permissionKey>` = inherit | allow | deny */
export const saveUserOverrides = guarded("permissions.manage", async (actor, f) => {
  assertSuperAdmin(actor);
  const userId = fd.int(f, "userId");
  const target = await db.user.findUniqueOrThrow({ where: { id: userId }, include: { role: true, permissions: { include: { permission: true } } } });
  if (target.role.key === "SUPER_ADMIN") return { ok: false, error: "Super Admin has full access; overrides do not apply." };
  const all = await db.permission.findMany();
  const rows: { userId: number; permissionId: number; allow: boolean }[] = [];
  for (const p of all) {
    if (RESERVED.has(p.key)) continue;
    const v = fd.str(f, `ov_${p.key}`);
    if (v === "allow" || v === "deny") rows.push({ userId, permissionId: p.id, allow: v === "allow" });
  }
  const before = Object.fromEntries(target.permissions.map((p) => [p.permission.key, p.allow ? "allow" : "deny"]));
  const byId = new Map(all.map((p) => [p.id, p.key]));
  const after = Object.fromEntries(rows.map((r) => [byId.get(r.permissionId)!, r.allow ? "allow" : "deny"]));
  await db.$transaction([db.userPermission.deleteMany({ where: { userId } }), db.userPermission.createMany({ data: rows })]);
  await audit(actor, "permission.user_override", "user", userId, `Overrides for ${target.email}: ${rows.length} set`, before, after);
  invalidateAuthCache();
  return { ok: true, message: "User permission overrides saved" };
});
