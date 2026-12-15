import "server-only";
import type { PaymentStatus, Prisma } from "@prisma/client";
import { addDays, isDateStr, PAYMENT_STATUSES, toDbDate } from "@/lib/booking";

export function paymentWhere(sp: Record<string, string | undefined>): Prisma.PaymentWhereInput {
  const and: Prisma.PaymentWhereInput[] = [];
  if (sp.status && (PAYMENT_STATUSES as readonly string[]).includes(sp.status)) and.push({ status: sp.status as PaymentStatus });
  if (sp.method) and.push({ method: sp.method });
  if (sp.from && isDateStr(sp.from)) and.push({ paidAt: { gte: toDbDate(sp.from) } });
  if (sp.to && isDateStr(sp.to)) and.push({ paidAt: { lt: toDbDate(addDays(sp.to, 1)) } });
  if (sp.q) and.push({ OR: [{ booking: { reference: { contains: sp.q.toUpperCase() } } }, { transactionId: { contains: sp.q } }] });
  return { AND: and };
}
