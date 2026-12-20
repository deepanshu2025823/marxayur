import "server-only";
import { db } from "./db";
import type { SessionUser } from "./auth";
import { userBranch } from "./rbac-admin";

/** Practitioners that can take bookings (branch staff only see their own clinic's). */
export function getDoctorOptions(user?: SessionUser) {
  const branch = user ? userBranch(user) : null;
  return db.teamMember.findMany({
    where: { isActive: true, isBookable: true, locationId: branch ?? { not: null } },
    select: { id: true, name: true, gender: true, locationId: true },
    orderBy: [{ locationId: "asc" }, { sortOrder: "asc" }, { id: "asc" }],
  });
}
