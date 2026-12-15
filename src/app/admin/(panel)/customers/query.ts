import "server-only";
import type { Prisma } from "@prisma/client";
import { caseVariants, normalizeUkMobile } from "@/lib/booking";

export function customerWhere(q: string): Prisma.CustomerWhereInput {
  if (!q) return {};
  const mob = normalizeUkMobile(q);
  return {
    OR: [
      ...caseVariants(q).flatMap((v) => [{ name: { contains: v } }, { email: { contains: v } }]),
      { mobile: { contains: mob ?? q.replace(/\s/g, "") } },
    ],
  };
}
