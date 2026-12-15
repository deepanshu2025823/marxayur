import "server-only";
import { db } from "./db";
import { clientIp, type SessionUser } from "./auth";
import type { Prisma } from "@prisma/client";

export async function audit(
  user: Pick<SessionUser, "id"> | null,
  action: string,
  entity: string,
  entityId?: string | number | null,
  summary?: string,
  before?: unknown,
  after?: unknown,
) {
  try {
    await db.auditLog.create({
      data: {
        userId: user?.id ?? null,
        action,
        entity,
        entityId: entityId != null ? String(entityId) : null,
        summary: summary?.slice(0, 500),
        before: (before ?? undefined) as Prisma.InputJsonValue | undefined,
        after: (after ?? undefined) as Prisma.InputJsonValue | undefined,
        ip: await clientIp(),
      },
    });
  } catch (e) {
    console.error("audit failed", e);
  }
}
