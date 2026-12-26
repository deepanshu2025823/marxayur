import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/*
 * Data retention (UK GDPR storage limitation). Runs daily from cron:
 *   GET /api/cron/retention/  with header  Authorization: Bearer $CRON_SECRET
 * Periods are set in .env and must match what the clinic's insurer and accountant require:
 *   RETAIN_TREATMENT_YEARS (default 7)   – treatment / booking records after the client's last appointment
 *   RETAIN_ENQUIRY_MONTHS  (default 12)  – website enquiries
 *   RETAIN_ABANDONED_DAYS  (default 90)  – notes on bookings that were never paid or went ahead
 * Payment amounts stay (with no personal details) for the accounts.
 */
const num = (v: string | undefined, d: number) => (Number(v) > 0 ? Number(v) : d);

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const years = num(process.env.RETAIN_TREATMENT_YEARS, 7);
  const enquiryMonths = num(process.env.RETAIN_ENQUIRY_MONTHS, 12);
  const abandonedDays = num(process.env.RETAIN_ABANDONED_DAYS, 90);
  const now = new Date();
  const treatmentCutoff = new Date(now); treatmentCutoff.setFullYear(now.getFullYear() - years);
  const enquiryCutoff = new Date(now); enquiryCutoff.setMonth(now.getMonth() - enquiryMonths);
  const abandonedCutoff = new Date(now.getTime() - abandonedDays * 86_400_000);

  // 1. Old website enquiries.
  const enquiries = await db.enquiry.deleteMany({ where: { createdAt: { lt: enquiryCutoff } } });

  // 2. Notes on bookings that never went ahead (cancelled / unpaid holds): no reason to keep health details.
  const abandoned = await db.booking.updateMany({
    where: { status: { in: ["CANCELLED", "NO_SHOW"] }, paymentStatus: "UNPAID", updatedAt: { lt: abandonedCutoff }, OR: [{ customerNotes: { not: null } }, { internalNotes: { not: null } }] },
    data: { customerNotes: null, internalNotes: null },
  });

  // 2b. Health forms on orders that never went ahead.
  const deadForms = await db.bookingOrder.findMany({ where: { status: { in: ["CANCELLED", "EXPIRED"] }, updatedAt: { lt: abandonedCutoff } }, select: { id: true }, take: 2000 });
  const abandonedForms = deadForms.length ? (await db.healthIntake.deleteMany({ where: { orderId: { in: deadForms.map((o) => o.id) } } })).count : 0;

  // 3. Clients whose last appointment is older than the retention period: personal and health details removed.
  const stale = await db.customer.findMany({
    where: { createdAt: { lt: treatmentCutoff }, bookings: { none: { date: { gte: treatmentCutoff } } }, NOT: { name: "Deleted customer" } },
    select: { id: true, email: true },
    take: 500,
  });
  for (const c of stale) {
    await db.booking.updateMany({ where: { customerId: c.id }, data: { customerNotes: null, internalNotes: null } });
    await db.bookingOrder.updateMany({ where: { customerId: c.id }, data: { contactEmail: null } }).catch(() => null);
    await db.healthIntake.deleteMany({ where: { customerId: c.id } });
    await db.consentRecord.deleteMany({ where: { customerId: c.id } });
    if (c.email) await db.subscriber.deleteMany({ where: { email: c.email } });
    await db.customer.update({ where: { id: c.id }, data: { name: "Deleted customer", mobile: `deleted-${c.id}`, email: null, notes: null, restrictedAt: now } });
  }

  // 4. People with no bookings at all after the enquiry period (abandoned sign-ups).
  const orphans = await db.customer.deleteMany({ where: { createdAt: { lt: enquiryCutoff }, bookings: { none: {} }, orders: { none: {} } } });

  // 5. Unsubscribed newsletter addresses.
  const unsub = await db.subscriber.deleteMany({ where: { isActive: false } });

  const summary = { enquiries: enquiries.count, abandonedNotesCleared: abandoned.count, abandonedFormsDeleted: abandonedForms, clientsAnonymised: stale.length, emptyClientsDeleted: orphans.count, unsubscribedRemoved: unsub.count };
  if (Object.values(summary).some(Boolean)) await audit(null, "retention.run", "system", null, `Retention: ${JSON.stringify(summary)}`);
  return NextResponse.json({ ok: true, years, enquiryMonths, abandonedDays, ...summary });
}
