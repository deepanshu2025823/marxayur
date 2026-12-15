import "server-only";
import type { Prisma } from "@prisma/client";
import { addDays, isDateStr, toDbDate } from "@/lib/booking";

export function auditWhere(sp: Record<string, string>): Prisma.AuditLogWhereInput {
  const and: Prisma.AuditLogWhereInput[] = [];
  if (sp.q) and.push({ OR: [{ summary: { contains: sp.q } }, { entityId: sp.q }] });
  if (sp.action) and.push({ action: { startsWith: sp.action } });
  if (sp.entity) and.push({ entity: sp.entity });
  if (+sp.user) and.push({ userId: +sp.user });
  if (isDateStr(sp.from)) and.push({ createdAt: { gte: toDbDate(sp.from) } });
  if (isDateStr(sp.to)) and.push({ createdAt: { lt: toDbDate(addDays(sp.to, 1)) } });
  return { AND: and };
}
