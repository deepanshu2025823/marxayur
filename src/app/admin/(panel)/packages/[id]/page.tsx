import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { userBranch } from "@/lib/rbac-admin";
import { dateStr, fmtLongDate, fmtTime12, londonNow, money } from "@/lib/booking";
import { orderMoney, sessionsLeft, sessionsTotal } from "@/lib/orders";
import { getDoctorOptions } from "@/lib/doctors";
import { Badge, BOOKING_STATUS_TONE, Card, Field, humanize, inputCls, PageHeader, PAYMENT_STATUS_TONE } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/client";
import { ModalAction } from "@/components/booking/admin";
import { SlotPicker } from "@/components/booking/SlotPicker";
import { cancelPackage, scheduleNext } from "../../bookings/actions";

export const metadata: Metadata = { title: "Package" };

export default async function PackagePage({ params }: PageProps<"/admin/packages/[id]">) {
  const user = await requireUser("bookings.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const branch = userBranch(user);
  const [o, m, doctors] = await Promise.all([
    db.bookingOrder.findFirst({
      where: { id, ...(branch ? { locationId: branch } : {}) },
      include: { customer: true, location: true, promo: true, bookings: { orderBy: [{ sessionNo: "asc" }, { id: "asc" }], include: { practitioner: { select: { name: true } } } } },
    }),
    orderMoney(db, id),
    getDoctorOptions(user),
  ]);
  if (!o) notFound();
  const left = sessionsLeft(o);
  const total = sessionsTotal(o);
  const today = londonNow().date;
  const showPay = can(user, "bookings.view_payment") || can(user, "payments.view");
  const stat = (label: string, value: React.ReactNode) => (
    <div className="rounded-xl bg-gray-50 p-3 text-center">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-bold">{value}</p>
    </div>
  );
  return (
    <>
      <PageHeader
        back="/admin/packages/"
        title={`${o.serviceName}${total > 1 ? ` × ${total}` : ""}`}
        description={`${o.reference} · ${o.customer.name} · ${o.location.name}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={o.status === "ACTIVE" ? "green" : o.status === "CANCELLED" ? "red" : "amber"} className="px-3 py-1 text-sm">
              {humanize(o.status)}
            </Badge>
            {left > 0 && can(user, "bookings.create") && (
              <ModalAction label="Schedule next session" icon="event_available" title="Schedule next session" variant="primary" action={scheduleNext} hidden={{ orderId: o.id }} wide>
                <SlotPicker locationId={o.locationId} serviceId={o.serviceId} gender={o.patientGender} doctors={doctors} defaultDate={today} today={today} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="notify" defaultChecked className="size-4 accent-[var(--color-brand-600)]" /> Notify customer
                </label>
                <SubmitButton icon="event_available">Schedule session</SubmitButton>
              </ModalAction>
            )}
            {user.isSuperAdmin && o.status === "ACTIVE" && (
              <ModalAction label={total > 1 ? "Cancel whole package" : "Cancel whole booking"} icon="cancel" title="Cancel the whole package" variant="danger" action={cancelPackage} hidden={{ orderId: o.id }}>
                <p className="text-sm text-muted">Every session still to come is cancelled, and the customer and doctors are told. This can&apos;t be undone.</p>
                <Field
                  label="Refund amount (£)"
                  name="amount"
                  required
                  hint={m.refundable > 0 ? `${money(m.paid)} paid, ${money(m.refundable)} can be refunded.${m.onlineRefundable > 0 ? " It goes back to the card through Stripe." : " It was paid at the clinic, so hand it back there."}` : "Nothing has been paid, so enter 0."}
                >
                  <input type="number" step="0.01" min="0" max={m.refundable} name="amount" id="amount" required className={inputCls} placeholder="0.00" />
                </Field>
                <Field label="Reason" name="reason">
                  <textarea name="reason" id="reason" rows={2} className={inputCls} />
                </Field>
                <SubmitButton icon="cancel" variant="danger" pendingText="Cancelling…">
                  Cancel package
                </SubmitButton>
              </ModalAction>
            )}
          </div>
        }
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Sessions" className="xl:col-span-2" padded={false}>
          <ul className="divide-y divide-line">
            {o.bookings.map((b) => (
              <li key={b.id}>
                <Link href={`/admin/bookings/${b.id}/`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-gray-50">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-semibold text-brand-800">{b.sessionNo}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {fmtLongDate(dateStr(b.date))} at {fmtTime12(b.time)}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {b.practitioner?.name ?? "Unassigned"} · <span className="font-mono">{b.reference}</span>
                      {b.sessionCredited ? " · given back to the package" : ""}
                    </span>
                  </span>
                  <Badge tone={BOOKING_STATUS_TONE[b.status]}>{humanize(b.status)}</Badge>
                </Link>
              </li>
            ))}
            {left > 0 && (
              <li className="px-5 py-3.5 text-sm text-amber-900">
                {left} session{left === 1 ? "" : "s"} still to schedule
              </li>
            )}
          </ul>
        </Card>
        <div className="space-y-6">
          {showPay && (
            <Card title="Payment" actions={<Badge tone={PAYMENT_STATUS_TONE[o.bookings[0]?.paymentStatus ?? "UNPAID"]}>{humanize(o.bookings[0]?.paymentStatus ?? "UNPAID")}</Badge>}>
              <div className="grid grid-cols-3 gap-2">
                {stat("Price", money(o.total))}
                {stat("Paid", money(m.paid))}
                {stat("Refunded", money(m.refunded))}
              </div>
              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">
                    {o.sessionsPaid} × {money(o.unitPrice)}
                  </dt>
                  <dd>{money(Number(o.unitPrice ?? 0) * o.sessionsPaid)}</dd>
                </div>
                {o.promoCode && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Promo {o.promoCode}</dt>
                    <dd>{Number(o.discount) > 0 ? `−${money(o.discount)}` : `${o.sessionsFree} free`}</dd>
                  </div>
                )}
              </dl>
              {o.bookings[0] && can(user, "payments.create") && (
                <Link href={`/admin/bookings/${o.bookings[0].id}/`} className="mt-4 inline-block text-sm font-semibold text-brand-700 hover:underline">
                  Payments and history
                </Link>
              )}
            </Card>
          )}
          <Card title="Customer">
            <p className="font-medium">{o.customer.name}</p>
            <p className="text-sm">
              <a href={`tel:${o.customer.mobile}`} className="text-brand-700 hover:underline">
                {o.customer.mobile}
              </a>
            </p>
            {o.contactEmail && <p className="break-all text-sm text-muted">{o.contactEmail}</p>}
            {o.patientGender && <p className="text-sm text-muted">Seen by {o.patientGender.toLowerCase()} practitioners</p>}
          </Card>
          {o.status === "CANCELLED" && (
            <Card title="Cancellation">
              <p className="text-sm">
                {o.cancelledAt?.toLocaleString("en-GB", { timeZone: "Europe/London" })} · {money(o.cancelRefund ?? 0)} refunded
              </p>
              {o.cancelReason && <p className="mt-1 text-sm text-muted">{o.cancelReason}</p>}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
