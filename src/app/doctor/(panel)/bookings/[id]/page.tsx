import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, getCurrentUser } from "@/lib/auth";
import { dateStr, fmtLongDate, fmtTime12, money } from "@/lib/booking";
import { Badge, BOOKING_STATUS_TONE, humanize, PAYMENT_STATUS_TONE } from "@/components/admin/ui";
import { Icon } from "@/components/ui/Icon";
import { decrypt } from "@/lib/crypto";
import { audit } from "@/lib/audit";
import { readIntake } from "@/lib/intake-server";
import { IntakeLocked, IntakeView } from "@/components/booking/IntakeView";

export const metadata: Metadata = { title: "Appointment" };

export default async function DoctorBooking({ params }: PageProps<"/doctor/bookings/[id]">) {
  const user = (await getCurrentUser())!;
  const id = Number((await params).id);
  // HARD isolation: only a booking assigned to this user is ever loaded.
  const b = Number.isInteger(id) ? await db.booking.findFirst({ where: { id, practitioner: { is: { userId: user.id } } }, include: { customer: true, location: true, order: { select: { sessionsPaid: true, sessionsFree: true } }, cancelRequests: { where: { status: { in: ["PENDING", "PROCESSING"] } } } } }) : null;
  if (!b) notFound();
  const showPay = can(user, "bookings.view_payment");
  const showNotes = can(user, "bookings.view_notes");
  const customerNotes = showNotes ? decrypt(b.customerNotes) : null;
  if (customerNotes) await audit(user, "booking.view_notes", "booking", b.id, `Viewed customer notes on ${b.reference}`);
  const intake = showNotes ? await readIntake(b.orderId) : null;
  if (intake) await audit(user, "booking.view_intake", "booking", b.id, `Viewed health form on ${b.reference}`);
  const rows: [string, string, React.ReactNode][] = [
    ["confirmation_number", "Reference", <span key="r" className="font-mono">{b.reference}</span>],
    ["person", "Customer", b.customer.name],
    ["call", "Mobile", <a key="m" href={`tel:${b.customer.mobile}`} className="text-brand-700 underline">{b.customer.mobile}</a>],
    ...(b.customer.email ? ([["mail", "Email", b.customer.email]] as [string, string, React.ReactNode][]) : []),
    ["spa", "Service", `${b.serviceName} · ${b.durationMin} min`],
    ...(b.order ? ([["inventory_2", "Session", `${b.sessionNo} of ${b.order.sessionsPaid + b.order.sessionsFree}`]] as [string, string, React.ReactNode][]) : []),
    ["event", "Date & time", `${fmtLongDate(dateStr(b.date))} at ${fmtTime12(b.time)}`],
    ["location_on", "Clinic", `${b.location.name}, ${b.location.address}`],
  ];
  return (
    <>
      <Link href="/doctor/" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
        <Icon name="arrow_back" /> My calendar
      </Link>
      <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-soft">
        <div className="flex items-center justify-between gap-3 bg-brand-700 px-5 py-4 text-white">
          <div>
            <p className="text-xs uppercase tracking-widest text-brand-100">Appointment</p>
            <h1 className="font-sans text-xl font-bold">{b.customer.name}</h1>
          </div>
          <Badge tone={BOOKING_STATUS_TONE[b.status]} className="px-3 py-1 text-sm">{humanize(b.status)}</Badge>
        </div>
        {b.cancelRequests.length > 0 && (
          <p className="flex items-center gap-2 bg-amber-50 px-5 py-3 text-sm text-amber-900">
            <Icon name="event_busy" /> A cancellation has been requested and is waiting for approval.
          </p>
        )}
        <dl className="grid gap-4 p-5 sm:grid-cols-2">
          {rows.map(([icon, label, value]) => (
            <div key={label} className="flex gap-3">
              <Icon name={icon} className="mt-0.5 text-xl text-brand-600" />
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
                <dd className="text-sm font-semibold">{value}</dd>
              </div>
            </div>
          ))}
          {showPay && (
            <div className="flex gap-3">
              <Icon name="payments" className="mt-0.5 text-xl text-brand-600" />
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">Payment</dt>
                <dd className="text-sm font-semibold">
                  {money(b.price)} <Badge tone={PAYMENT_STATUS_TONE[b.paymentStatus]}>{humanize(b.paymentStatus)}</Badge>
                </dd>
              </div>
            </div>
          )}
        </dl>
        {showNotes && (
          <div className="border-t border-line p-5">
            <p className="text-xs uppercase tracking-wide text-muted">Customer notes</p>
            <p className="mt-1 whitespace-pre-line text-sm">{customerNotes || "—"}</p>
          </div>
        )}
        {showNotes && b.orderId && (
          <div className="border-t border-line p-5">
            <p className="mb-3 text-xs uppercase tracking-wide text-muted">Health form</p>
            {intake ? <IntakeView answers={intake.answers} updatedAt={intake.updatedAt} /> : <IntakeLocked sentAt={null} />}
          </div>
        )}
        <p className="flex items-center gap-2 border-t border-line bg-gray-50 px-5 py-3 text-xs text-muted">
          <Icon name="lock" className="text-base" /> Read-only. To change this appointment please contact reception.
        </p>
      </div>
    </>
  );
}
