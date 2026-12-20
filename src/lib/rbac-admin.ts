import "server-only";
import type { Prisma } from "@prisma/client";
import { AuthError, can, getCurrentUser, type SessionUser } from "./auth";
import { db } from "./db";

/**
 * Server-side booking scope. Users with bookings.view see everything; users with only
 * bookings.view_own (doctors / staff) are hard-filtered to bookings assigned to them.
 * EVERY booking list / detail / search / export / calendar query must AND this in.
 */
export function bookingScope(user: SessionUser): Prisma.BookingWhereInput {
  const branch = userBranch(user);
  const base: Prisma.BookingWhereInput = can(user, "bookings.view")
    ? {}
    : can(user, "bookings.view_own")
      ? { practitioner: { is: { userId: user.id } } }
      : (() => {
          throw new AuthError("You do not have permission to view bookings.");
        })();
  return branch ? { ...base, locationId: branch } : base;
}

/**
 * Branch staff only see and manage their own clinic's bookings, payments and reports. Super Admins
 * and Admins run the whole platform. Returns the clinic id, or null for every clinic.
 * A receptionist without a clinic sees nothing (-1) instead of everything.
 */
export function userBranch(user: SessionUser): number | null {
  if (user.isSuperAdmin || user.roleKey === "ADMIN") return null;
  return user.locationId ?? (user.roleKey === "RECEPTIONIST" ? -1 : null);
}

/** Payments visible to the user (branch staff: only their clinic's). */
export function paymentScope(user: SessionUser): Prisma.PaymentWhereInput {
  const branch = userBranch(user);
  return branch ? { booking: { locationId: branch } } : {};
}

/** Throws if branch staff try to use another clinic. */
export function assertBranch(user: SessionUser, locationId: number | null | undefined) {
  const branch = userBranch(user);
  if (branch && locationId && locationId !== branch) throw new AuthError("You can only manage bookings for your own clinic.");
}

export function hasFullBookingAccess(user: SessionUser) {
  return can(user, "bookings.view");
}

export async function requireBookingViewer() {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Not signed in", 401);
  bookingScope(user); // throws if neither permission
  return user;
}

/** Roles the actor is allowed to assign: strictly lower level (Super Admin may assign any). */
export async function assignableRoles(actor: SessionUser) {
  const roles = await db.role.findMany({ orderBy: { level: "desc" } });
  return actor.isSuperAdmin ? roles : roles.filter((r) => r.level < actor.roleLevel && r.key !== "SUPER_ADMIN");
}

/** Actor may only manage users whose role is below their own (Super Admin manages all). */
export function assertCanManage(actor: SessionUser, target: { roleKey: string; roleLevel: number; id?: number }) {
  if (actor.isSuperAdmin) return;
  if (target.roleKey === "SUPER_ADMIN") throw new AuthError("Only a Super Admin can manage Super Admin accounts.");
  if (target.roleLevel >= actor.roleLevel) throw new AuthError("You cannot manage a user at or above your own access level.");
}

export function assertSuperAdmin(actor: SessionUser) {
  if (!actor.isSuperAdmin) throw new AuthError("Only a Super Admin can change permissions.");
}
