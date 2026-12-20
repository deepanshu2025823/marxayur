import "server-only";
import type { BookingStatus, PaymentStatus, Prisma } from "@prisma/client";
import type { SessionUser } from "@/lib/auth";
import { bookingScope } from "@/lib/rbac-admin";
import { BOOKING_STATUSES, caseVariants, isDateStr, normalizeUkMobile, PAYMENT_STATUSES, toDbDate } from "@/lib/booking";

export type SP = Record<string, string | string[] | undefined>;
const one = (sp: SP, k: string) => {
  const v = sp[k];
  return ((Array.isArray(v) ? v[0] : v) ?? "").trim();
};

export function bookingFilters(sp: SP) {
  return {
    q: one(sp, "q"),
    from: one(sp, "from"),
    to: one(sp, "to"),
    status: one(sp, "status"),
    pay: one(sp, "pay"),
    service: one(sp, "service"),
    location: one(sp, "location"),
    doctor: one(sp, "doctor"),
    customer: one(sp, "customer"),
  };
}

export function bookingWhere(user: SessionUser, sp: SP): Prisma.BookingWhereInput {
  const f = bookingFilters(sp);
  const and: Prisma.BookingWhereInput[] = [bookingScope(user)];
  if (f.q) {
    const mob = normalizeUkMobile(f.q);
    and.push({
      OR: [
        { reference: { contains: f.q.toUpperCase() } },
        ...caseVariants(f.q).map((v) => ({ customer: { name: { contains: v } } })),
        { customer: { mobile: { contains: mob ?? f.q.replace(/\s/g, "") } } },
        ...caseVariants(f.q).map((v) => ({ customer: { email: { contains: v } } })),
      ],
    });
  }
  if (isDateStr(f.from)) and.push({ date: { gte: toDbDate(f.from) } });
  if (isDateStr(f.to)) and.push({ date: { lte: toDbDate(f.to) } });
  if ((BOOKING_STATUSES as string[]).includes(f.status)) and.push({ status: f.status as BookingStatus });
  if ((PAYMENT_STATUSES as readonly string[]).includes(f.pay)) and.push({ paymentStatus: f.pay as PaymentStatus });
  if (+f.service) and.push({ serviceId: +f.service });
  if (+f.location) and.push({ locationId: +f.location });
  if (f.doctor === "none") and.push({ practitionerId: null });
  else if (+f.doctor) and.push({ practitionerId: +f.doctor });
  if (+f.customer) and.push({ customerId: +f.customer });
  return { AND: and };
}
