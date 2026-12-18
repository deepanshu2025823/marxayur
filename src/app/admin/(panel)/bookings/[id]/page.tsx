import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { bookingScope, userBranch } from "@/lib/rbac-admin";
import { dateStr, fmtLongDate, fmtTime12, londonNow, money, PAYMENT_METHODS, PAYMENT_STATUSES } from "@/lib/booking";
import { NOTIFY_EVENTS } from "@/lib/notify";
import { Badge, BOOKING_STATUS_TONE, Card, Field, humanize, inputCls, PageHeader, PAYMENT_STATUS_TONE } from "@/components/admin/ui";
import { ActionForm, DeleteButton, SubmitButton } from "@/components/admin/client";
import { ModalAction, SlotPicker } from "@/components/booking/admin";
import { Icon } from "@/components/ui/Icon";
import {
  assignDoctor,
  changeStatus,
  deleteBooking,
  deletePayment,
  recordPayment,
  rescheduleBooking,
  resendNotification,
  setPaymentStatus,
  updateBookingDetails,
} from "../actions";

export const metadata: Metadata = { title: "Booking" };

function Row({ icon, label, children }: { icon: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-2">
      <Icon name={icon} className="mt-0.5 text-xl text-brand-600" />
      <div className="min-w-0">
        <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
        <dd className="text-sm font-medium text-ink">{children}</dd>
      </div>
    </div>
  );
}

export default async function BookingDetail({ params }: PageProps<"/admin/bookings/[id]">) {
  const user = await requireUser(["bookings.view", "bookings.view_own"]);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const b = await db.booking.findFirst({
    where: { AND: [{ id }, bookingScope(user)] },
    include: {
      customer: true,
      location: true,
      service: true,
      doctor: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
      history: { orderBy: { createdAt: "desc" } },
      payments: { orderBy: { paidAt: "desc" } },
      notifications: { orderBy: { createdAt: "desc" }, take: 30 },
    },
  });
  if (!b) notFound();

  const showPay = can(user, "bookings.view_payment") || can(user, "payments.view");
  const showNotes = can(user, "bookings.view_notes") || can(user, "bookings.view");
  const full = can(user, "bookings.view");
  const closed = b.status === "CANCELLED" || b.status === "COMPLETED";
  const date = dateStr(b.date);
  const [doctors, locations, services] = await Promise.all([
    can(user, "bookings.assign_doctor") ? db.user.findMany({ where: { isActive: true, role: { key: { in: ["DOCTOR", "STAFF"] } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
    can(user, "bookings.reschedule") ? db.location.findMany({ where: { isActive: true, ...(userBranch(user) ? { id: userBranch(user)! } : {}) }, select: { id: true, name: true } }) : [],
    can(user, "bookings.edit") ? db.service.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
  ]);
  const paid = b.payments.filter((p) => p.status === "PAID").reduce((a, p) => a + Number(p.amount), 0);
  const notifyBox = (def = true) => (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name="notify" defaultChecked={def} className="size-4 accent-[var(--color-brand-600)]" /> Notify customer
    </label>
  );
  const noteBox = (
    <Field label="Note (optional)" name="note">
      <textarea name="note" id="note" rows={2} className={inputCls} />
    </Field>
  );

  return (
    <>
      <PageHeader
        back="/admin/bookings/"
        title={`Booking ${b.reference}`}
        description={`Created ${b.createdAt.toLocaleString("en-GB", { timeZone: "Europe/London" })} via ${b.source}${b.createdBy ? ` by ${b.createdBy.name}` : ""}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={BOOKING_STATUS_TONE[b.status]} className="px-3 py-1 text-sm">
              {humanize(b.status)}
            </Badge>
            {showPay && <Badge tone={PAYMENT_STATUS_TONE[b.paymentStatus]} className="px-3 py-1 text-sm">{humanize(b.paymentStatus)}</Badge>}
          </div>
        }
      />

      {/* Action bar */}
      <div className="mb-6 flex flex-wrap gap-2">
        {can(user, "bookings.confirm") && b.status !== "CONFIRMED" && !closed && (
          <ModalAction label="Confirm" icon="check_circle" title="Confirm booking" variant="primary" action={changeStatus} hidden={{ id: b.id, status: "CONFIRMED" }}>
            <p className="text-sm text-muted">Capacity is re-checked before confirming.</p>
            {noteBox}
            {notifyBox()}
            <SubmitButton icon="check_circle">Confirm booking</SubmitButton>
          </ModalAction>
        )}
        {can(user, "bookings.reschedule") && !closed && (
          <ModalAction label="Reschedule" icon="update" title="Reschedule booking" action={rescheduleBooking} hidden={{ id: b.id }} wide>
            <Field label="Clinic" name="locationId">
              <select name="locationId" id="locationId" defaultValue={b.locationId} className={inputCls}>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </Field>
            <p className="text-xs text-muted">Availability below is for the current clinic ({b.location.name}); a different clinic is re-validated on save.</p>
            <SlotPicker locationId={b.locationId} serviceId={b.serviceId} excludeBookingId={b.id} defaultDate={date >= londonNow().date ? date : londonNow().date} today={londonNow().date} />
            {noteBox}
            {notifyBox()}
            <SubmitButton icon="update">Save new time</SubmitButton>
          </ModalAction>
        )}
        {can(user, "bookings.complete") && !closed && (
          <ModalAction label="Complete" icon="task_alt" title="Mark as completed" variant="soft" action={changeStatus} hidden={{ id: b.id, status: "COMPLETED" }}>
            {noteBox}
            {notifyBox(false)}
            <SubmitButton icon="task_alt">Mark completed</SubmitButton>
          </ModalAction>
        )}
        {can(user, "bookings.update_status") && (
          <ModalAction label="Update status" icon="sync_alt" title="Update status" action={changeStatus} hidden={{ id: b.id }}>
            <Field label="New status" name="status">
              <select name="status" id="status" defaultValue={b.status} className={inputCls}>
                {(["PENDING", "CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"] as const).map((s) => (
                    <option key={s} value={s}>
                      {humanize(s)}
                    </option>
                  ))}
              </select>
            </Field>
            {noteBox}
            {notifyBox(false)}
            <SubmitButton icon="sync_alt">Update</SubmitButton>
          </ModalAction>
        )}
        {can(user, "bookings.assign_doctor") && (
          <ModalAction label={b.doctor ? "Change doctor" : "Assign doctor"} icon="medical_services" title="Assign doctor" action={assignDoctor} hidden={{ id: b.id }}>
            <Field label="Doctor" name="doctorId">
              <select name="doctorId" id="doctorId" defaultValue={b.doctorId ?? ""} className={inputCls}>
                <option value="">Unassigned</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <SubmitButton icon="medical_services">Save</SubmitButton>
          </ModalAction>
        )}
        {can(user, "payments.create") && (
          <ModalAction label="Record payment" icon="payments" title="Record payment" action={recordPayment} hidden={{ bookingId: b.id }}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Amount (£)" name="amount" required>
                <input type="number" step="0.01" min="0" name="amount" id="amount" required defaultValue={b.price != null ? Math.max(0, Number(b.price) - paid).toFixed(2) : ""} className={inputCls} />
              </Field>
              <Field label="Method" name="method">
                <select name="method" id="method" className={inputCls}>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </Field>
              <Field label="Status" name="status">
                <select name="status" id="status" className={inputCls} defaultValue="PAID">
                  {PAYMENT_STATUSES.filter((s) => s !== "UNPAID" && s !== "PARTIALLY_PAID").map((s) => (
                    <option key={s} value={s}>
                      {humanize(s)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Paid at" name="paidAt">
                <input type="datetime-local" name="paidAt" id="paidAt" className={inputCls} />
              </Field>
              <Field label="Transaction / reference ID" name="transactionId" className="sm:col-span-2">
                <input name="transactionId" id="transactionId" className={inputCls} />
              </Field>
              <Field label="Note" name="note" className="sm:col-span-2">
                <input name="note" id="note" className={inputCls} />
              </Field>
            </div>
            <SubmitButton icon="payments">Record payment</SubmitButton>
          </ModalAction>
        )}
        {can(user, "bookings.cancel") && !closed && (
          <ModalAction label="Cancel" icon="cancel" title="Cancel booking" variant="danger" action={changeStatus} hidden={{ id: b.id, status: "CANCELLED" }}>
            <p className="text-sm text-muted">The slot will be released for other customers.</p>
            {noteBox}
            {notifyBox()}
            <SubmitButton icon="cancel" variant="danger">
              Cancel booking
            </SubmitButton>
          </ModalAction>
        )}
        {can(user, "bookings.delete") && (
          <div className="ml-auto">
            <DeleteButton action={deleteBooking} id={b.id} label="Delete booking" confirm={`Permanently delete booking ${b.reference}? This cannot be undone.`} />
          </div>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <div className="grid gap-6 md:grid-cols-2">
            <Card title="Appointment">
              <dl>
                <Row icon="spa" label="Service">
                  {b.serviceName} <span className="text-muted">· {b.durationMin} min</span>
                </Row>
                <Row icon="event" label="Date & time">
                  {fmtLongDate(date)} at {fmtTime12(b.time)}
                </Row>
                <Row icon="location_on" label="Clinic">
                  {b.location.name}
                  <span className="block text-xs text-muted">{b.location.address}</span>
                </Row>
                <Row icon="medical_services" label="Doctor">
                  {b.doctor?.name ?? <span className="text-muted">Unassigned</span>}
                </Row>
              </dl>
            </Card>
            <Card title="Customer" actions={can(user, "customers.view") ? <Link href={`/admin/customers/${b.customerId}/`} className="text-xs font-semibold text-brand-700 hover:underline">View profile</Link> : null}>
              <dl>
                <Row icon="person" label="Name">{b.customer.name}</Row>
                <Row icon="call" label="Mobile">
                  <a href={`tel:${b.customer.mobile}`} className="text-brand-700 hover:underline">{b.customer.mobile}</a>
                </Row>
                <Row icon="mail" label="Email">
                  {b.customer.email ? <a href={`mailto:${b.customer.email}`} className="text-brand-700 hover:underline">{b.customer.email}</a> : "—"}
                </Row>
              </dl>
            </Card>
          </div>

          {showNotes && (
            <Card title="Notes">
              {can(user, "bookings.edit") ? (
                <ActionForm action={updateBookingDetails} className="space-y-4">
                  <input type="hidden" name="id" value={b.id} />
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label="Customer notes" name="customerNotes">
                      <textarea name="customerNotes" id="customerNotes" rows={3} defaultValue={b.customerNotes ?? ""} className={inputCls} />
                    </Field>
                    <Field label="Internal notes (staff only)" name="internalNotes">
                      <textarea name="internalNotes" id="internalNotes" rows={3} defaultValue={b.internalNotes ?? ""} className={inputCls} />
                    </Field>
                    <Field label="Service" name="serviceId">
                      <select name="serviceId" id="serviceId" defaultValue={b.serviceId ?? ""} className={inputCls}>
                        <option value="">{b.serviceName} (unchanged)</option>
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {showPay && (
                      <Field label="Booked price (£)" name="price" hint="Price is retained from booking time unless changed here.">
                        <input type="number" step="0.01" name="price" id="price" defaultValue={b.price != null ? Number(b.price).toFixed(2) : ""} className={inputCls} />
                      </Field>
                    )}
                  </div>
                  <SubmitButton>Save details</SubmitButton>
                </ActionForm>
              ) : (
                <div className="space-y-3 text-sm">
                  <p>
                    <span className="font-semibold">Customer notes:</span> {b.customerNotes || "—"}
                  </p>
                  {full && (
                    <p>
                      <span className="font-semibold">Internal notes:</span> {b.internalNotes || "—"}
                    </p>
                  )}
                </div>
              )}
            </Card>
          )}

          {showPay && (
            <Card
              title="Payments"
              actions={
                can(user, "payments.edit") ? (
                  <ActionForm action={setPaymentStatus} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={b.id} />
                    <select name="paymentStatus" defaultValue={b.paymentStatus} aria-label="Override payment status" className="rounded-lg border border-line px-2 py-1 text-xs">
                      {PAYMENT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {humanize(s)}
                        </option>
                      ))}
                    </select>
                    <SubmitButton icon="save" variant="soft" className="min-h-8 px-2 text-xs">
                      Set
                    </SubmitButton>
                  </ActionForm>
                ) : null
              }
            >
              <div className="mb-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-xs text-muted">Price</p>
                  <p className="font-bold">{money(b.price)}</p>
                </div>
                <div className="rounded-xl bg-brand-50 p-3">
                  <p className="text-xs text-muted">Paid</p>
                  <p className="font-bold text-brand-800">{money(paid)}</p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3">
                  <p className="text-xs text-muted">Balance</p>
                  <p className="font-bold text-amber-800">{b.price != null ? money(Math.max(0, Number(b.price) - paid)) : "—"}</p>
                </div>
              </div>
              {b.payments.length === 0 ? (
                <p className="text-sm text-muted">No payments recorded.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {b.payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div>
                        <p className="font-semibold">
                          {money(p.amount)} · {p.method}
                        </p>
                        <p className="text-xs text-muted">
                          {p.paidAt.toLocaleString("en-GB", { timeZone: "Europe/London" })}
                          {p.transactionId && ` · Txn ${p.transactionId}`}
                          {p.note && ` · ${p.note}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={PAYMENT_STATUS_TONE[p.status]}>{humanize(p.status)}</Badge>
                        {can(user, "payments.delete") && <DeleteButton action={deletePayment} id={p.id} confirm="Delete this payment record?" />}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Status history">
            <ol className="relative space-y-4 border-l-2 border-brand-100 pl-5">
              {b.history.map((h) => (
                <li key={h.id} className="relative">
                  <span className="absolute -left-[27px] top-0.5 grid size-4 place-items-center rounded-full border-2 border-white bg-brand-500" />
                  <p className="text-sm font-semibold">
                    {humanize(h.action)}
                    {h.toValue && (
                      <span className="font-normal text-muted">
                        {" "}
                        {h.fromValue ? `${h.fromValue} → ` : ""}
                        {h.toValue}
                      </span>
                    )}
                  </p>
                  {h.note && <p className="text-xs text-ink/80">{h.note}</p>}
                  <p className="text-xs text-muted">
                    {h.userName ?? "System"} · {h.createdAt.toLocaleString("en-GB", { timeZone: "Europe/London" })}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
          {can(user, "notifications.view") && (
            <Card
              title="Notifications"
              actions={
                can(user, "notifications.send") ? (
                  <ActionForm action={resendNotification} className="flex items-center gap-1">
                    <input type="hidden" name="id" value={b.id} />
                    <select name="event" aria-label="Notification to send" className="max-w-36 rounded-lg border border-line px-2 py-1 text-xs">
                      {NOTIFY_EVENTS.filter((e) => e.key !== "booking.admin_new").map((e) => (
                        <option key={e.key} value={e.key}>
                          {e.label}
                        </option>
                      ))}
                    </select>
                    <SubmitButton icon="send" variant="soft" className="min-h-8 px-2 text-xs">
                      Send
                    </SubmitButton>
                  </ActionForm>
                ) : null
              }
            >
              {b.notifications.length === 0 ? (
                <p className="text-sm text-muted">No notifications sent yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {b.notifications.map((n) => (
                    <li key={n.id} className="flex items-start justify-between gap-2">
                      <span>
                        <span className="font-semibold">{n.channel}</span> · {n.event.replace("booking.", "")} → {n.recipient}
                        {n.error && <span className="block text-red-600">{n.error}</span>}
                      </span>
                      <Badge tone={n.status === "SENT" ? "green" : n.status === "FAILED" ? "red" : "gray"}>{n.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {!full && (
            <p className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-xs text-blue-800">
              <Icon name="info" /> You are viewing a booking assigned to you.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
