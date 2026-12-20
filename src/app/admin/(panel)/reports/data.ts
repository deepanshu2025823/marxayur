import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addDays, isDateStr, londonNow, toDbDate } from "@/lib/booking";

export type ReportParams = { from: string; to: string; service: string; doctor: string; location: string; status: string };

export function reportParams(sp: Record<string, string | string[] | undefined>): ReportParams {
  const one = (k: string) => {
    const v = sp[k];
    return ((Array.isArray(v) ? v[0] : v) ?? "").trim();
  };
  const today = londonNow().date;
  return {
    from: isDateStr(one("from")) ? one("from") : addDays(today, -29),
    to: isDateStr(one("to")) ? one("to") : today,
    service: one("service"),
    doctor: one("doctor"),
    location: one("location"),
    status: one("status"),
  };
}

export async function buildReport(p: ReportParams) {
  const where: Prisma.BookingWhereInput = {
    date: { gte: toDbDate(p.from), lte: toDbDate(p.to) },
    ...(+p.service ? { serviceId: +p.service } : {}),
    ...(+p.doctor ? { practitionerId: +p.doctor } : {}),
    ...(+p.location ? { locationId: +p.location } : {}),
    ...(p.status ? { status: p.status as never } : {}),
  };
  const [bookings, payments, newCustomers] = await Promise.all([
    db.booking.findMany({ where, select: { id: true, status: true, paymentStatus: true, serviceName: true, price: true, customerId: true, practitioner: { select: { name: true } }, location: { select: { name: true } }, date: true } }),
    db.payment.findMany({ where: { paidAt: { gte: toDbDate(p.from), lt: toDbDate(addDays(p.to, 1)) }, booking: where.serviceId || where.practitionerId || where.locationId ? { ...where, date: undefined } : undefined }, select: { amount: true, method: true, status: true } }),
    db.customer.count({ where: { createdAt: { gte: toDbDate(p.from), lt: toDbDate(addDays(p.to, 1)) } } }),
  ]);
  const group = <K extends string>(keyFn: (b: (typeof bookings)[number]) => K) => {
    const m = new Map<string, { count: number; value: number; completed: number; cancelled: number }>();
    for (const b of bookings) {
      const k = keyFn(b);
      const r = m.get(k) ?? { count: 0, value: 0, completed: 0, cancelled: 0 };
      r.count++;
      if (b.status !== "CANCELLED" && b.status !== "NO_SHOW") r.value += Number(b.price ?? 0);
      if (b.status === "COMPLETED") r.completed++;
      if (b.status === "CANCELLED") r.cancelled++;
      m.set(k, r);
    }
    return [...m.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.count - a.count);
  };
  const perCustomer = new Map<number, number>();
  for (const b of bookings) perCustomer.set(b.customerId, (perCustomer.get(b.customerId) ?? 0) + 1);
  const repeatIds = [...perCustomer.entries()].filter(([, n]) => n > 1).map(([id]) => id);
  const allTimeRepeat = await db.booking.groupBy({ by: ["customerId"], where: { customerId: { in: [...perCustomer.keys()] } }, _count: { _all: true } });
  const topCustomers = await db.customer.findMany({
    where: { id: { in: [...perCustomer.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id]) => id) } },
    select: { id: true, name: true, mobile: true },
  });
  const payBy = (k: "method" | "status") => {
    const m = new Map<string, number>();
    for (const x of payments) m.set(x[k], (m.get(x[k]) ?? 0) + Number(x.amount));
    return [...m.entries()].map(([key, amount]) => ({ key, amount })).sort((a, b) => b.amount - a.amount);
  };
  return {
    total: bookings.length,
    byStatus: group((b) => b.status),
    byService: group((b) => b.serviceName),
    byDoctor: group((b) => b.practitioner?.name ?? "Unassigned"),
    byLocation: group((b) => b.location.name),
    byPaymentStatus: group((b) => b.paymentStatus),
    bookedValue: bookings.filter((b) => b.status !== "CANCELLED" && b.status !== "NO_SHOW").reduce((a, b) => a + Number(b.price ?? 0), 0),
    received: payments.filter((x) => x.status === "PAID").reduce((a, x) => a + Number(x.amount), 0),
    refunded: payments.filter((x) => x.status === "REFUNDED").reduce((a, x) => a + Number(x.amount), 0),
    payByMethod: payBy("method"),
    payByStatus: payBy("status"),
    customers: {
      unique: perCustomer.size,
      newInPeriod: newCustomers,
      repeatInPeriod: repeatIds.length,
      returning: allTimeRepeat.filter((g) => g._count._all > 1).length,
      top: topCustomers.map((c) => ({ ...c, bookings: perCustomer.get(c.id) ?? 0 })).sort((a, b) => b.bookings - a.bookings),
    },
  };
}
