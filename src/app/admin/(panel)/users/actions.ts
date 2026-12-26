"use server";

import { invalidateAuthCache } from "@/lib/auth";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { can, hashPassword } from "@/lib/auth";
import { assertCanManage, assignableRoles } from "@/lib/rbac-admin";

const base = z.object({
  name: z.string().trim().min(2, "Name is required").max(160),
  email: z.string().trim().toLowerCase().email("Valid email required"),
  phone: z.string().max(40),
});
const pw = z.string().min(8, "Password must be at least 8 characters").max(200);

export const saveUser = guarded(["users.create", "users.edit"], async (actor, f): Promise<ActionState> => {
  const id = fd.optInt(f, "id");
  if (!can(actor, id ? "users.edit" : "users.create")) return { ok: false, error: "Permission denied" };
  const d = base.parse({ name: fd.str(f, "name"), email: fd.str(f, "email"), phone: fd.str(f, "phone") });
  const roleId = fd.int(f, "roleId");
  let locationId = fd.optInt(f, "locationId");
  const isActive = fd.bool(f, "isActive");
  const teamMemberId = fd.optInt(f, "teamMemberId");
  const allowed = await assignableRoles(actor);
  const newRole = await db.role.findUnique({ where: { id: roleId } });
  if (!newRole) return { ok: false, error: "Choose a role", fieldErrors: { roleId: "Required" } };
  if (newRole.key === "RECEPTIONIST" && !locationId) return { ok: false, error: "Choose the receptionist's clinic: they only manage that branch.", fieldErrors: { locationId: "Required" } };
  if (newRole.key === "ADMIN" || newRole.key === "SUPER_ADMIN") locationId = null; // they manage every branch

  if (!id) {
    if (!allowed.some((r) => r.id === roleId)) return { ok: false, error: "You cannot assign a role at or above your own level." };
    const password = pw.parse(fd.str(f, "password"));
    const u = await db.user.create({ data: { ...d, phone: d.phone || null, roleId, locationId, isActive, passwordHash: await hashPassword(password) } });
    if (teamMemberId) await db.teamMember.update({ where: { id: teamMemberId }, data: { userId: u.id } });
    await audit(actor, "user.create", "user", u.id, `Created ${u.email} as ${newRole.name}`, null, { ...d, role: newRole.key, locationId, isActive });
    invalidateAuthCache();
    return { ok: true, message: "User created", redirectTo: `/admin/users/${u.id}/` };
  }

  const target = await db.user.findUnique({ where: { id }, include: { role: true } });
  if (!target) return { ok: false, error: "User not found" };
  const self = target.id === actor.id;
  if (!self) assertCanManage(actor, { roleKey: target.role.key, roleLevel: target.role.level });
  const roleChanged = !self && roleId !== target.roleId;
  if (roleChanged && !allowed.some((r) => r.id === roleId)) return { ok: false, error: "You cannot assign a role at or above your own level." };
  const deactivating = !self && target.isActive && !isActive;
  const newPassword = fd.str(f, "password");
  const data = {
    ...d,
    phone: d.phone || null,
    locationId,
    ...(self ? {} : { isActive, roleId }),
    ...(newPassword ? { passwordHash: await hashPassword(pw.parse(newPassword)) } : {}),
    ...(roleChanged || deactivating || newPassword ? { sessionVersion: { increment: 1 } } : {}),
  };
  await db.user.update({ where: { id }, data });
  // Team member link
  await db.teamMember.updateMany({ where: { userId: id, NOT: teamMemberId ? { id: teamMemberId } : undefined }, data: { userId: null } });
  if (teamMemberId) await db.teamMember.update({ where: { id: teamMemberId }, data: { userId: id } });
  await audit(
    actor,
    roleChanged ? "user.role_change" : "user.update",
    "user",
    id,
    `Updated ${d.email}${roleChanged ? ` role ${target.role.key} → ${newRole.key}` : ""}${deactivating ? " (deactivated)" : ""}${newPassword ? " (password reset)" : ""}`,
    { name: target.name, email: target.email, role: target.role.key, isActive: target.isActive, locationId: target.locationId },
    { ...d, role: self ? target.role.key : newRole.key, isActive: self ? target.isActive : isActive, locationId },
  );
  invalidateAuthCache();
  return { ok: true, message: "User saved" };
});

export const toggleUserActive = guarded("users.edit", async (actor, f) => {
  const id = fd.int(f, "id");
  if (id === actor.id) return { ok: false, error: "You cannot deactivate your own account." };
  const t = await db.user.findUniqueOrThrow({ where: { id }, include: { role: true } });
  assertCanManage(actor, { roleKey: t.role.key, roleLevel: t.role.level });
  await db.user.update({ where: { id }, data: { isActive: !t.isActive, sessionVersion: { increment: 1 } } });
  await audit(actor, "user.access", "user", id, `${t.email} ${t.isActive ? "deactivated" : "activated"}`, { isActive: t.isActive }, { isActive: !t.isActive });
  invalidateAuthCache();
  return { ok: true, message: t.isActive ? "User deactivated" : "User activated" };
});

export const forceLogout = guarded("users.edit", async (actor, f) => {
  const id = fd.int(f, "id");
  const t = await db.user.findUniqueOrThrow({ where: { id }, include: { role: true } });
  if (id !== actor.id) assertCanManage(actor, { roleKey: t.role.key, roleLevel: t.role.level });
  await db.user.update({ where: { id }, data: { sessionVersion: { increment: 1 } } });
  await audit(actor, "user.force_logout", "user", id, `Signed out all sessions of ${t.email}`);
  invalidateAuthCache();
  return { ok: true, message: "All sessions signed out" };
});

/** For a lost or new phone: the person sets up two-factor again on their next sign-in. */
export const resetTwoFactor = guarded("users.edit", async (actor, f) => {
  const id = fd.int(f, "id");
  const t = await db.user.findUniqueOrThrow({ where: { id }, include: { role: true } });
  if (id !== actor.id) assertCanManage(actor, { roleKey: t.role.key, roleLevel: t.role.level });
  await db.user.update({ where: { id }, data: { totpSecret: null, totpEnabledAt: null, sessionVersion: { increment: 1 } } });
  await audit(actor, "user.2fa_reset", "user", id, `Reset two-factor sign-in for ${t.email}`);
  invalidateAuthCache();
  return { ok: true, message: "Two-factor reset. They will set it up again at their next sign-in." };
});

export const deleteUser = guarded("users.delete", async (actor, f) => {
  const id = fd.int(f, "id");
  if (id === actor.id) return { ok: false, error: "You cannot delete your own account." };
  const t = await db.user.findUniqueOrThrow({ where: { id }, include: { role: true } });
  assertCanManage(actor, { roleKey: t.role.key, roleLevel: t.role.level });
  if (t.role.key === "SUPER_ADMIN" && (await db.user.count({ where: { role: { key: "SUPER_ADMIN" }, isActive: true } })) <= 1) return { ok: false, error: "Cannot delete the last Super Admin." };
  await db.teamMember.updateMany({ where: { userId: id }, data: { userId: null } });
  await db.user.delete({ where: { id } });
  await audit(actor, "user.delete", "user", id, `Deleted ${t.email}`, { email: t.email, role: t.role.key }, null);
  invalidateAuthCache();
  return { ok: true, message: "User deleted", redirectTo: "/admin/users/" };
});
