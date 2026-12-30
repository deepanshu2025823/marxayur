import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { customerScope, getCustomer } from "@/lib/customer-auth";
import { dateStr, fmtLongDate, fmtTime12, hoursUntil, londonNow, money, SCHEDULED } from "@/lib/booking";
import { sessionsLeft, sessionsTotal } from "@/lib/orders";
import { getDoctorOptions } from "@/lib/doctors";
import { emailReady } from "@/lib/notify";
import { getSetting } from "@/lib/settings";
import { Icon } from "@/components/ui/Icon";
import { SubmitButton, Toaster } from "@/components/admin/client";
import { ModalAction } from "@/components/booking/admin";
import { SlotPicker } from "@/components/booking/SlotPicker";
import { cn } from "@/lib/utils";
import { customerCancel, customerReschedule, customerSchedule, signOut } from "./actions";
import { SignIn } from "./SignIn";

export const metadata: Metadata = {
  title: "My Bookings | Marx Ayur",
  description: "View, reschedule or ask to cancel your Marx Ayur appointments.",
  alternates: { canonical: "/account/" },
  robots: { index: false, follow: true },
};

const STATUS: Record<string, [string, string]> = {
  PENDING: ["Awaiting confirmation", "bg-amber-50 text-amber-900"],
  CONFIRMED: ["Confirmed", "bg-brand-50 text-brand-800"],
  RESCHEDULED: ["Confirmed (moved)", "bg-brand-50 text-brand-800"],
  COMPLETED: ["Completed", "bg-teal-50 text-teal-800"],
  CANCELLED: ["Cancelled", "bg-red-50 text-red-700"],
  NO_SHOW: ["Missed", "bg-gray-100 text-gray-700"],
};
const PAY: Record<string, string> = { PAID: "Paid", UNPAID: "To pay at the clinic", PARTIALLY_PAID: "Part paid", REFUNDED: "Refunded", PENDING: "Payment pending", FAILED: "Payment failed" };

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const sp = await searchParams;
  const ref = typeof sp.ref === "string" ? sp.ref.toUpperCase() : "";
  const c = await getCustomer();
  const [orders, doctors, cfg] = c
    ? await Promise.all([
        db.bookingOrder.findMany({
          where: { AND: [customerScope(c), { status: { not: "EXPIRED" } }] },
          include: {
            location: { select: { name: true, address: true, landline: true, mobile: true } },
            bookings: { orderBy: [{ date: "asc" }, { time: "asc" }], include: { practitioner: { select: { name: true } }, cancelRequests: { orderBy: { createdAt: "desc" }, take: 1 }, payments: { where: { status: "REFUNDED" }, select: { amount: true } } } },
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
        getDoctorOptions(),
        getSetting("booking"),
      ])
    : [[], [], await getSetting("booking")];
  const today = londonNow().date;
  const intakes = new Map((orders.length ? await db.healthIntake.findMany({ where: { orderId: { in: orders.map((o) => o.id) } }, select: { orderId: true, updatedAt: true } }) : []).map((i) => [i.orderId, i.updatedAt]));
  const wanted = ref && orders.some((o) => o.bookings.some((b) => b.reference === ref));
  const list = wanted ? [...orders].sort((a, b) => Number(b.bookings.some((x) => x.reference === ref)) - Number(a.bookings.some((x) => x.reference === ref))) : orders;

  const signingIn = !c || !!(ref && !wanted);
  return (
    <section className={cn("bg-cream", signingIn ? "pb-20 pt-14 sm:pb-24 sm:pt-20" : "pb-16 pt-10 sm:pt-14")}>
      <div className="container-x">
        <div className="mx-auto max-w-4xl">
          <div className={cn("mb-8 flex flex-wrap items-end gap-4", signingIn ? "justify-center text-center" : "justify-between")}>
            <div className={cn(signingIn && "mx-auto max-w-lg")}>
              <p className={cn("eyebrow", signingIn && "justify-center")}>Your account</p>
              <h1 className="h-section mt-3">My bookings</h1>
              {!c && <p className="lead mt-3">See your appointments, move a session or ask to cancel it.</p>}
            </div>
            {c && (
              <form action={signOut}>
                <button className="btn btn-ghost">
                  <Icon name="logout" /> Sign out
                </button>
              </form>
            )}
          </div>

          {sp.checking === "1" && (
            <p role="status" className="mb-6 flex gap-2 rounded-2xl bg-gold-50 p-4 text-sm">
              <Icon name="hourglass_top" className="text-gold-600" /> We&apos;re still confirming your payment with the bank. You don&apos;t need to pay again: your confirmation email arrives as soon as it goes through.
            </p>
          )}
          {sp.booked === "1" && wanted && (
            <div role="status" className="mb-6 flex items-center gap-4 rounded-2xl bg-brand-700 p-5 text-white">
              <Icon name="check_circle" className="text-4xl" />
              <div>
                <p className="text-lg font-semibold">Payment received. Your appointment is confirmed.</p>
                <p className="text-sm text-brand-100">
                  Reference <span className="font-mono font-semibold">{ref}</span>
                </p>
              </div>
            </div>
          )}

          {signingIn ? (
            <>
              <SignIn initialRef={ref} byEmail={emailReady()} />
              {c && orders.length > 0 && (
                <p className="mt-4 text-center text-sm">
                  <Link href="/account/" className="font-semibold text-brand-700 underline">
                    Back to my bookings
                  </Link>
                </p>
              )}
            </>
          ) : orders.length === 0 ? (
            <div className="card p-8 text-center">
              <p className="font-semibold">You have no bookings yet.</p>
              <Link href="/book/" className="btn btn-primary mt-4">
                Book an appointment
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              {list.map((o) => {
                const n = sessionsTotal(o);
                const left = sessionsLeft(o);
                const refunded = o.bookings.flatMap((b) => b.payments).reduce((a, p) => a + Number(p.amount), 0);
                const phone = o.location.landline || o.location.mobile;
                return (
                  <article key={o.id} className="card overflow-hidden">
                    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-5">
                      <div>
                        <h2 className="text-xl font-semibold">
                          {o.serviceName}
                          {n > 1 ? ` · ${n} sessions` : ""}
                        </h2>
                        <p className="text-sm text-muted">
                          {o.location.name}, {o.location.address}
                        </p>
                      </div>
                      <div className="sm:text-right">
                        <p className="text-lg font-bold">{money(o.total)}</p>
                        <p className="text-sm text-muted">{o.status === "CANCELLED" ? "Cancelled" : PAY[o.bookings[0]?.paymentStatus ?? "UNPAID"]}</p>
                        {refunded > 0 && <p className="text-sm text-muted">{money(refunded)} refunded</p>}
                      </div>
                    </header>
                    {o.status !== "CANCELLED" && (
                      <div className={cn("flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 text-sm", intakes.has(o.id) ? "bg-brand-50/60" : "bg-gold-50")}>
                        <p className="flex items-center gap-2">
                          <Icon name={intakes.has(o.id) ? "verified_user" : "assignment"} className={intakes.has(o.id) ? "text-brand-700" : "text-gold-600"} />
                          {intakes.has(o.id) ? "Health form sent. Only your practitioner can read it." : "Please fill in your health form before your first visit."}
                        </p>
                        <Link href={`/account/health-form/?order=${o.id}`} className={cn("btn min-h-10 px-4 text-sm", intakes.has(o.id) ? "btn-ghost" : "btn-primary")}>
                          {intakes.has(o.id) ? "View or update" : "Fill in health form"}
                        </Link>
                      </div>
                    )}
                    <ul className="divide-y divide-line">
                      {o.bookings.map((b) => {
                        const date = dateStr(b.date);
                        const [label, tone] = STATUS[b.status];
                        const req = b.cancelRequests[0];
                        const waiting = req && (req.status === "PENDING" || req.status === "PROCESSING");
                        const upcoming = o.status === "ACTIVE" && SCHEDULED.includes(b.status) && hoursUntil(date, b.time) > 0;
                        const inTime = hoursUntil(date, b.time) >= cfg.changeCutoffHours;
                        return (
                          <li key={b.id} className="p-5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                {n > 1 && <p className="text-xs font-semibold uppercase tracking-wide text-muted">Session {b.sessionNo}</p>}
                                <p className="font-semibold">
                                  {fmtLongDate(date)} at {fmtTime12(b.time)}
                                </p>
                                <p className="text-sm text-muted">
                                  {b.practitioner?.name ?? "Doctor to be confirmed"} · {b.durationMin} min · <span className="font-mono">{b.reference}</span>
                                </p>
                              </div>
                              <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", tone)}>{label}</span>
                            </div>
                            {b.status === "CANCELLED" && req?.status === "APPROVED" && (
                              <p className="mt-2 text-sm text-muted">{req.outcome === "REFUND" ? `${money(req.refundAmount)} refunded.` : req.outcome === "CREDIT" ? "Given back to your package, so you can schedule it again." : "No refund was due."}</p>
                            )}
                            {waiting && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">You asked to cancel this session. It stays booked until our team has reviewed the request.</p>}
                            {upcoming && req?.status === "REJECTED" && <p className="mt-3 rounded-xl bg-gray-100 px-4 py-3 text-sm">Your cancellation request was not approved{req.decisionNote ? `: “${req.decisionNote}”` : "."}</p>}
                            {upcoming && !waiting && inTime && (
                              <div className="mt-4 flex flex-wrap gap-2">
                                <ModalAction label="Reschedule" icon="update" title="Choose a new time" action={customerReschedule} hidden={{ id: b.id }} wide>
                                  <SlotPicker locationId={b.locationId} serviceId={b.serviceId} excludeBookingId={b.id} gender={o.patientGender} doctors={doctors} defaultDoctor={b.practitionerId} defaultDate={date} today={today} showPlaces={false} />
                                  <SubmitButton icon="update">Move my session</SubmitButton>
                                </ModalAction>
                                <ModalAction label="Request cancellation" icon="event_busy" title="Request cancellation" action={customerCancel} hidden={{ id: b.id }}>
                                  <p className="text-sm text-muted">We&apos;ll review your request and email you. This cancels only the session on {fmtLongDate(date)}.</p>
                                  <div>
                                    <label htmlFor="reason" className="mb-1.5 block text-sm font-medium">
                                      Reason (optional)
                                    </label>
                                    <textarea id="reason" name="reason" rows={3} maxLength={1000} className="block w-full rounded-xl border border-line px-3.5 py-2.5 text-sm" />
                                  </div>
                                  <SubmitButton icon="send" variant="danger" pendingText="Sending…">
                                    Send request
                                  </SubmitButton>
                                </ModalAction>
                              </div>
                            )}
                            {upcoming && !waiting && !inTime && (
                              <p className="mt-3 text-sm text-muted">
                                This session is less than {cfg.changeCutoffHours} hours away, so it can&apos;t be moved or cancelled online{phone ? `. Please call ${phone} if you need help` : ""}.
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {left > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-brand-50/60 p-5">
                        <p className="text-sm font-semibold">
                          {left} session{left === 1 ? "" : "s"} left to schedule
                        </p>
                        <ModalAction label="Schedule next session" icon="event_available" title="Schedule your next session" variant="primary" action={customerSchedule} hidden={{ orderId: o.id }} wide>
                          <SlotPicker locationId={o.locationId} serviceId={o.serviceId} gender={o.patientGender} doctors={doctors} defaultDate={today} today={today} showPlaces={false} />
                          <SubmitButton icon="event_available">Book this session</SubmitButton>
                        </ModalAction>
                      </div>
                    )}
                    {n > 1 && o.status === "ACTIVE" && (
                      <p className="border-t border-line px-5 py-3 text-xs text-muted">To cancel the whole package, please visit or call {o.location.name}.</p>
                    )}
                  </article>
                );
              })}
              <p className="text-sm text-muted">
                {cfg.cancellationPolicy}{" "}
                <Link href="/cancellation-policy/" className="font-semibold text-brand-700 underline">
                  Cancellation policy
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
      <Toaster />
    </section>
  );
}
