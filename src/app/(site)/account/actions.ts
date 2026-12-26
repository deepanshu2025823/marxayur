"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { clientIp, throttle } from "@/lib/auth";
import { fd, toActionError, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { BookingError, dateStr, londonNow, normalizeUkMobile } from "@/lib/booking";
import { requestCancellation, rescheduleSession, scheduleSession } from "@/lib/orders";
import { checkCode, customerScope, getCustomer, grantCustomer, issueCode, ownBooking, signOutCustomer } from "@/lib/customer-auth";
import { emailReady, notifyBooking, notifyDoctor, sendAccountCode } from "@/lib/notify";
import { syncBookingToGoogle } from "@/lib/gcal";
import { INTAKE_VERSION, parseIntake } from "@/lib/intake";
import { saveIntake } from "@/lib/intake-server";
import { recordConsent } from "@/lib/consent-server";

const err = (e: unknown): ActionState => (e instanceof BookingError ? { ok: false, error: e.message } : toActionError(e));
const limited = async (key: string, n: number) => !throttle(`${key}:${(await clientIp()) || "anon"}`, n);

/* ───────── Sign in ───────── */
export async function openBooking(_: ActionState, f: FormData): Promise<ActionState> {
  if (await limited("account", 15)) return { ok: false, error: "Too many attempts. Please try again in 10 minutes." };
  const reference = fd.str(f, "reference").toUpperCase();
  const mobile = normalizeUkMobile(fd.str(f, "mobile"));
  if (!reference || !mobile) return { ok: false, error: "Enter your booking reference and UK mobile number." };
  const b = await db.booking.findUnique({ where: { reference }, select: { orderId: true, customer: { select: { mobile: true } } } });
  if (!b?.orderId || b.customer.mobile !== mobile) return { ok: false, error: "No booking found with those details." };
  await grantCustomer({ order: b.orderId });
  return { ok: true };
}

export async function sendCode(_: ActionState, f: FormData): Promise<ActionState> {
  const email = fd.str(f, "email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address." };
  if (!emailReady()) return { ok: false, error: "Email sign-in isn't available yet. Please use your booking reference." };
  if ((await limited("code", 6)) || !throttle(`code:${email}`, 4)) return { ok: false, error: "Too many codes requested. Please try again in 10 minutes." };
  // Same answer whether or not the address is known, so the form can't be used to look people up.
  if (await db.bookingOrder.findFirst({ where: { contactEmail: email }, select: { id: true } })) {
    const code = issueCode(email);
    after(() => sendAccountCode(email, code).catch((e) => console.error("account code email failed", e instanceof Error ? e.message : e)));
  }
  return { ok: true, data: email };
}

export async function enterCode(_: ActionState, f: FormData): Promise<ActionState> {
  if (await limited("codecheck", 20)) return { ok: false, error: "Too many attempts. Please try again in 10 minutes." };
  const email = fd.str(f, "email").toLowerCase();
  if (!checkCode(email, fd.str(f, "code").replace(/\D/g, ""))) return { ok: false, error: "That code is wrong or has expired." };
  await grantCustomer({ email });
  return { ok: true };
}

export async function signOut() {
  await signOutCustomer();
  redirect("/account/");
}

/* ───────── Sessions (only the customer's own; the 24-hour rule always applies) ───────── */
const NOT_YOURS: ActionState = { ok: false, error: "Please sign in again to manage this booking." };

export async function customerReschedule(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const b = await ownBooking(fd.int(f, "id"));
    if (!b) return NOT_YOURS;
    const r = await rescheduleSession(b.id, { date: fd.str(f, "date"), time: fd.str(f, "time"), practitionerId: fd.optInt(f, "practitionerId") }, { user: null, by: `${b.customer.name} (customer)`, anytime: false });
    const moved = r.before.practitionerId !== r.practitionerId;
    after(async () => {
      await audit(null, "booking.reschedule", "booking", b.id, `${b.reference} moved by the customer`, { date: dateStr(b.date), time: b.time }, { date: fd.str(f, "date"), time: fd.str(f, "time") });
      await syncBookingToGoogle(b.id);
      await notifyBooking(b.id, "booking.rescheduled", { also: moved ? { doctor: "doctor.new" } : undefined });
      if (moved) await notifyDoctor(r.before.practitionerId, b.id, "doctor.cancelled");
    });
    return { ok: true, message: "Your session has been moved" };
  } catch (e) {
    return err(e);
  }
}

export async function customerSchedule(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const c = await getCustomer();
    const o = c ? await db.bookingOrder.findFirst({ where: { AND: [{ id: fd.int(f, "orderId") }, customerScope(c)] }, include: { customer: { select: { name: true } } } }) : null;
    if (!o) return NOT_YOURS;
    const b = await scheduleSession(o.id, { date: fd.str(f, "date"), time: fd.str(f, "time"), practitionerId: fd.optInt(f, "practitionerId") }, { user: null, by: `${o.customer.name} (customer)`, source: "website" });
    after(async () => {
      await audit(null, "booking.create", "booking", b.id, `${b.reference}: session ${b.sessionNo} of ${o.reference} scheduled by the customer`);
      await syncBookingToGoogle(b.id);
      await notifyBooking(b.id, "booking.confirmed", { also: { doctor: "doctor.new", admin: "booking.admin_new" } });
    });
    return { ok: true, message: `Session ${b.sessionNo} is booked` };
  } catch (e) {
    return err(e);
  }
}

export async function customerCancel(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const b = await ownBooking(fd.int(f, "id"));
    if (!b) return NOT_YOURS;
    const reason = fd.str(f, "reason").slice(0, 1000) || null;
    await requestCancellation(b.id, reason, { source: "CUSTOMER", user: null, by: b.customer.name });
    after(async () => {
      await audit(null, "booking.cancel_request", "booking", b.id, `${b.reference}: customer asked to cancel`);
      await notifyBooking(b.id, "booking.cancel_requested", { vars: { reason: reason ?? "—" } });
    });
    return { ok: true, message: "Request sent. We'll email you once it has been reviewed." };
  } catch (e) {
    return err(e);
  }
}

/* ───────── Health form (encrypted; only the client and their practitioner can read it) ───────── */
async function ownOrder(orderId: number) {
  const c = await getCustomer();
  if (!c || !Number.isInteger(orderId)) return null;
  return db.bookingOrder.findFirst({
    where: { AND: [{ id: orderId }, customerScope(c), { status: { not: "EXPIRED" } }] },
    select: { id: true, reference: true, customerId: true, contactEmail: true, bookings: { orderBy: { sessionNo: "asc" }, take: 1, select: { id: true } } },
  });
}

export async function saveHealthForm(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    if (await limited("intake", 20)) return { ok: false, error: "Too many attempts. Please try again in 10 minutes." };
    const o = await ownOrder(fd.int(f, "orderId"));
    if (!o) return NOT_YOURS;
    const { answers, errors } = parseIntake((k) => fd.str(f, k), (k) => f.getAll(k).map(String), londonNow().date);
    if (Object.keys(errors).length) return { ok: false, error: "Please check the highlighted questions.", fieldErrors: errors };
    const had = await db.healthIntake.findUnique({ where: { orderId: o.id }, select: { id: true } });
    await saveIntake(o.id, o.customerId, answers, INTAKE_VERSION);
    const bookingId = o.bookings[0]?.id ?? null;
    await recordConsent(["health"], { customerId: o.customerId, bookingId, email: o.contactEmail });
    after(async () => {
      if (bookingId) await db.bookingHistory.create({ data: { bookingId, action: had ? "intake.updated" : "intake.submitted", note: had ? "Health form updated by the client" : "Health form sent by the client", userName: "Customer" } });
      await audit(null, had ? "intake.update" : "intake.submit", "order", o.id, `Health form ${had ? "updated" : "sent"} for ${o.reference}`);
    });
    return { ok: true, message: "Thank you. Your health form has been sent securely." };
  } catch (e) {
    return err(e);
  }
}

/** The client can withdraw their health consent: the form is deleted. */
export async function deleteHealthForm(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const o = await ownOrder(fd.int(f, "orderId"));
    if (!o) return NOT_YOURS;
    const r = await db.healthIntake.deleteMany({ where: { orderId: o.id } });
    if (r.count) {
      await db.consentRecord.create({ data: { kind: "health", wording: "Health form deleted by the client (consent withdrawn).", given: false, customerId: o.customerId, bookingId: o.bookings[0]?.id ?? null, email: o.contactEmail } });
      const bookingId = o.bookings[0]?.id;
      after(async () => {
        if (bookingId) await db.bookingHistory.create({ data: { bookingId, action: "intake.deleted", note: "Health form deleted by the client", userName: "Customer" } });
        await audit(null, "intake.delete", "order", o.id, `Health form deleted by the client for ${o.reference}`);
      });
    }
    return { ok: true, message: "Your health form has been deleted.", redirectTo: "/account/" };
  } catch (e) {
    return err(e);
  }
}
