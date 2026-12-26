"use server";

import { z } from "zod";
import type { BookingStatus, PaymentStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission, can, AuthError, type SessionUser } from "@/lib/auth";
import { fd, toActionError, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { assertBranch, bookingScope } from "@/lib/rbac-admin";
import { assertSlotAvailable, BookingError, dateStr, LOCKED_TX, lockLocation, money, PAYMENT_STATUSES, SCHEDULED } from "@/lib/booking";
import {
  approveCancellation,
  cancelOrder,
  createOrder,
  openAdminCancellation,
  rejectCancellation,
  requestCancellation,
  rescheduleSession,
  scheduleSession,
  sessionsTotal,
  syncPaymentStatus,
  type CancelOutcome,
} from "@/lib/orders";
import { notifyBooking, notifyDoctor, notifyPaid, notifyRefund, STATUS_EVENT } from "@/lib/notify";
import { removeGoogleEvent, syncBookingToGoogle } from "@/lib/gcal";
import { after } from "next/server";
import { encrypt } from "@/lib/crypto";

async function scopedBooking(user: SessionUser, id: number, extra: Prisma.BookingInclude = {}) {
  const b = await db.booking.findFirst({ where: { AND: [{ id }, bookingScope(user)] }, include: { customer: true, ...extra } });
  if (!b) throw new AuthError("Booking not found or not accessible.", 404);
  return b;
}

function err(e: unknown): ActionState {
  if (e instanceof BookingError) return { ok: false, error: e.message };
  return toActionError(e);
}

/* ───────── Manual booking ───────── */
export async function createManualBooking(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("bookings.create");
    const locationId = fd.int(f, "locationId");
    assertBranch(user, locationId);
    if (!fd.str(f, "time")) return { ok: false, error: "Choose a time." };
    const serviceId = fd.int(f, "serviceId");
    const service = await db.service.findUnique({ where: { id: serviceId }, select: { price: true } });
    // Only payment editors may change a price; everyone may fill in one that isn't set.
    const unitPrice = can(user, "payments.edit") || service?.price == null ? fd.num(f, "unitPrice") : null;
    if (unitPrice != null && unitPrice < 0) return { ok: false, error: "The price can't be negative." };
    const source = fd.str(f, "source");
    const res = await createOrder(
      {
        name: fd.str(f, "name"),
        mobile: fd.str(f, "mobile"),
        email: fd.str(f, "email"),
        gender: fd.str(f, "gender"),
        locationId,
        serviceId,
        sessions: fd.int(f, "sessions", 1),
        practitionerId: fd.optInt(f, "practitionerId"),
        promoCode: fd.opt(f, "promoCode"),
        date: fd.str(f, "date"),
        time: fd.str(f, "time"),
        notes: fd.str(f, "notes") || undefined,
      },
      {
        source: ["phone", "walk-in", "whatsapp"].includes(source) ? source : "admin",
        user: { id: user.id, name: user.name },
        idempotencyKey: fd.opt(f, "idem"),
        status: fd.str(f, "status") === "CONFIRMED" && can(user, "bookings.confirm") ? "CONFIRMED" : "PENDING",
        internalNotes: fd.opt(f, "internalNotes"),
        unitPrice,
      },
    );
    if (!res.duplicate) {
      const id = res.bookingId;
      const customer = fd.bool(f, "notify");
      await audit(user, "booking.create", "booking", id, `Manual booking ${res.reference}`);
      after(async () => {
        await syncBookingToGoogle(id);
        if (res.status === "CONFIRMED" && customer) await notifyPaid(id);
        else await notifyBooking(id, "booking.received", { customer });
      });
    }
    return { ok: true, message: `Booking ${res.reference} created`, redirectTo: `/admin/bookings/${res.bookingId}/` };
  } catch (e) {
    return err(e);
  }
}

/* ───────── Status ───────── */
/** Cancelling is not a plain status change: see cancelSession / requestCancel below. */
const STATUS_PERM: Partial<Record<BookingStatus, string>> = {
  CONFIRMED: "bookings.confirm",
  COMPLETED: "bookings.complete",
  PENDING: "bookings.update_status",
  NO_SHOW: "bookings.update_status",
};

export async function changeStatus(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const id = fd.int(f, "id");
    const to = fd.str(f, "status") as BookingStatus;
    if (to === "CANCELLED") return { ok: false, error: "Use Cancel session (or Request cancellation) to cancel a booking." };
    const perm = STATUS_PERM[to];
    if (!perm) throw new Error("Invalid status");
    const user = await assertPermission([perm, "bookings.update_status"]);
    const b = await scopedBooking(user, id);
    const order = b.orderId ? await db.bookingOrder.findUnique({ where: { id: b.orderId } }) : null;
    if (order?.status === "PENDING_PAYMENT") return { ok: false, error: "The customer is still paying online. The booking confirms itself once the payment arrives." };
    // A cancelled session may already be refunded or given back to its package, so it can't simply be switched back on.
    if (b.status === "CANCELLED" || (order && order.status !== "ACTIVE")) return { ok: false, error: "This booking was cancelled. Please create a new one." };
    if (b.status === to) return { ok: true, message: "No change" };
    const note = fd.opt(f, "note");
    await db.$transaction(async (tx) => {
      if (to === "CONFIRMED" || to === "PENDING") {
        if (b.status === "NO_SHOW") {
          await lockLocation(tx, b.locationId);
          await assertSlotAvailable(tx, { locationId: b.locationId, date: dateStr(b.date), time: b.time, durationMin: b.durationMin, practitionerId: b.practitionerId, excludeBookingId: b.id, ignoreWindow: true });
        }
      }
      await tx.booking.update({ where: { id }, data: { status: to } });
      await tx.bookingHistory.create({ data: { bookingId: id, action: "status", fromValue: b.status, toValue: to, note, userId: user.id, userName: user.name } });
    }, LOCKED_TX);
    await audit(user, "booking.status", "booking", id, `${b.reference}: ${b.status} → ${to}`, { status: b.status }, { status: to });
    const notify = !!STATUS_EVENT[to] && fd.bool(f, "notify");
    after(async () => {
      await syncBookingToGoogle(id);
      if (notify) await notifyBooking(id, STATUS_EVENT[to]!);
    });
    return { ok: true, message: `Status updated to ${to.replace("_", " ").toLowerCase()}` };
  } catch (e) {
    return err(e);
  }
}

/* ───────── Reschedule ───────── */
export async function rescheduleBooking(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("bookings.reschedule");
    const id = fd.int(f, "id");
    const b = await scopedBooking(user, id);
    const locationId = fd.optInt(f, "locationId") ?? b.locationId;
    assertBranch(user, locationId);
    if (!fd.str(f, "time")) return { ok: false, error: "Choose a new date and time." };
    const r = await rescheduleSession(
      id,
      { date: fd.str(f, "date"), time: fd.str(f, "time"), locationId, practitionerId: fd.optInt(f, "practitionerId"), note: fd.opt(f, "note") },
      { user, by: user.name, anytime: can(user, "bookings.reschedule_anytime") },
    );
    await audit(user, "booking.reschedule", "booking", id, `${b.reference} moved to ${fd.str(f, "date")} ${fd.str(f, "time")}`, r.before, { date: fd.str(f, "date"), time: fd.str(f, "time"), locationId, practitionerId: r.practitionerId });
    const customer = fd.bool(f, "notify");
    const moved = r.before.practitionerId !== r.practitionerId;
    after(async () => {
      await syncBookingToGoogle(id);
      await notifyBooking(id, "booking.rescheduled", { customer, also: moved ? { doctor: "doctor.new" } : undefined });
      if (moved) await notifyDoctor(r.before.practitionerId, id, "doctor.cancelled");
    });
    return { ok: true, message: "Booking rescheduled" };
  } catch (e) {
    return err(e);
  }
}

/** Books the next session of a package. */
export async function scheduleNext(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("bookings.create");
    const o = await db.bookingOrder.findUnique({ where: { id: fd.int(f, "orderId") }, select: { id: true, locationId: true, reference: true } });
    if (!o) return { ok: false, error: "Package not found" };
    assertBranch(user, o.locationId);
    const b = await scheduleSession(o.id, { date: fd.str(f, "date"), time: fd.str(f, "time"), practitionerId: fd.optInt(f, "practitionerId") }, { user, by: user.name, source: "admin" });
    await audit(user, "booking.create", "booking", b.id, `${b.reference}: session ${b.sessionNo} of ${o.reference} scheduled`);
    const customer = fd.bool(f, "notify");
    after(async () => {
      await syncBookingToGoogle(b.id);
      await notifyBooking(b.id, "booking.confirmed", { customer, also: { doctor: "doctor.new" } });
    });
    return { ok: true, message: `Session ${b.sessionNo} scheduled` };
  } catch (e) {
    return err(e);
  }
}

/* ───────── Cancellations ───────── */

/** Receptionist: asks an Admin to cancel a session. */
export async function requestCancel(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("bookings.request_cancel");
    const id = fd.int(f, "id");
    const b = await scopedBooking(user, id);
    const reason = fd.opt(f, "reason");
    await requestCancellation(id, reason, { source: "STAFF", user, by: user.name });
    await audit(user, "booking.cancel_request", "booking", id, `${b.reference}: cancellation requested`);
    after(() => notifyBooking(id, "booking.cancel_requested", { vars: { reason: reason ?? "—" } }));
    return { ok: true, message: "Request sent to the admin for approval" };
  } catch (e) {
    return err(e);
  }
}

function cancelMessages(r: { bookingId: number; amount: number; online: boolean }) {
  after(async () => {
    await syncBookingToGoogle(r.bookingId);
    await notifyBooking(r.bookingId, "booking.cancelled");
    await notifyRefund(r.bookingId, r.amount, r.online);
  });
}
const decision = (f: FormData) => ({ outcome: (["REFUND", "CREDIT"].includes(fd.str(f, "outcome")) ? fd.str(f, "outcome") : "NONE") as CancelOutcome, amount: fd.num(f, "amount"), note: fd.opt(f, "note") });

/** Admin: cancels one session directly. */
export async function cancelSession(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("bookings.cancel");
    const id = fd.int(f, "id");
    const b = await scopedBooking(user, id);
    const req = await openAdminCancellation(id, fd.opt(f, "note"), user);
    let r;
    try {
      r = await approveCancellation(req.id, decision(f), user);
    } catch (e) {
      // Nothing was cancelled, so don't leave a request behind that nobody made.
      if (req.source === "ADMIN") await db.cancelRequest.deleteMany({ where: { id: req.id, status: "PENDING" } });
      throw e;
    }
    await audit(user, "booking.cancel", "booking", id, `${b.reference} cancelled${r.amount ? `, ${money(r.amount)} refunded` : ""}`, { status: b.status }, { status: "CANCELLED", refund: r.amount });
    cancelMessages(r);
    return { ok: true, message: r.amount ? `Session cancelled and ${money(r.amount)} refunded` : "Session cancelled" };
  } catch (e) {
    return err(e);
  }
}

/** Admin: approves or declines a request from a customer or receptionist. */
export async function decideCancel(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("bookings.cancel");
    const id = fd.int(f, "requestId");
    const req = await db.cancelRequest.findUnique({ where: { id }, select: { bookingId: true } });
    if (!req) return { ok: false, error: "Request not found" };
    await scopedBooking(user, req.bookingId);
    if (fd.str(f, "decision") === "reject") {
      const note = fd.opt(f, "note");
      const r = await rejectCancellation(id, note, user);
      await audit(user, "booking.cancel_reject", "booking", r.bookingId, `${r.reference}: cancellation declined`);
      after(() => notifyBooking(r.bookingId, "booking.cancel_rejected", { vars: { reason: note ?? "" } }));
      return { ok: true, message: "Request declined. The appointment stays booked." };
    }
    const r = await approveCancellation(id, decision(f), user);
    await audit(user, "booking.cancel", "booking", r.bookingId, `${r.reference}: cancellation approved${r.amount ? `, ${money(r.amount)} refunded` : ""}`);
    cancelMessages(r);
    return { ok: true, message: r.amount ? `Approved and ${money(r.amount)} refunded` : "Cancellation approved" };
  } catch (e) {
    return err(e);
  }
}

/** Super Admin only: cancels the whole package and refunds the amount they enter. */
export async function cancelPackage(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("bookings.cancel");
    if (!user.isSuperAdmin) throw new AuthError("Only a Super Admin can cancel a whole package.");
    const amount = fd.num(f, "amount");
    if (amount == null) return { ok: false, error: "Enter the refund amount (0 for no refund)." };
    const r = await cancelOrder(fd.int(f, "orderId"), { amount, reason: fd.opt(f, "reason") }, user);
    await audit(user, "package.cancel", "order", fd.int(f, "orderId"), `${r.reference} cancelled, ${money(r.amount)} refunded`, null, { refund: r.amount, sessions: r.cancelled });
    after(async () => {
      for (const id of r.cancelled) {
        await syncBookingToGoogle(id);
        await notifyBooking(id, "booking.cancelled", { customer: false }); // tells each session's practitioner
      }
      await notifyBooking(r.bookingId, "package.cancelled", { also: null });
      await notifyRefund(r.bookingId, r.amount, r.online);
    });
    return { ok: true, message: r.amount ? `Package cancelled and ${money(r.amount)} refunded` : "Package cancelled" };
  } catch (e) {
    return err(e);
  }
}

/* ───────── Practitioner ───────── */
export async function assignDoctor(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("bookings.assign_doctor");
    const id = fd.int(f, "id");
    const practitionerId = fd.optInt(f, "practitionerId");
    const b = await scopedBooking(user, id);
    if (!SCHEDULED.includes(b.status)) return { ok: false, error: "Only an upcoming session can be changed." };
    const [before, d, order] = await Promise.all([
      b.practitionerId ? db.teamMember.findUnique({ where: { id: b.practitionerId }, select: { name: true } }) : null,
      practitionerId ? db.teamMember.findFirst({ where: { id: practitionerId, locationId: b.locationId, isActive: true } }) : null,
      b.orderId ? db.bookingOrder.findUnique({ where: { id: b.orderId }, select: { patientGender: true } }) : null,
    ]);
    if (practitionerId && !d) return { ok: false, error: "This practitioner doesn't work at this clinic." };
    if (d && order?.patientGender && d.gender !== order.patientGender) return { ok: false, error: `This customer must be seen by a ${order.patientGender.toLowerCase()} practitioner.` };
    const was = before?.name ?? "Unassigned";
    const now = d?.name ?? "Unassigned";
    if (was === now) return { ok: true, message: "No change" };
    await db.$transaction(async (tx) => {
      await lockLocation(tx, b.locationId);
      if (d) await assertSlotAvailable(tx, { locationId: b.locationId, date: dateStr(b.date), time: b.time, durationMin: b.durationMin, practitionerId: d.id, excludeBookingId: b.id, ignoreWindow: true });
      await tx.booking.update({ where: { id }, data: { practitionerId: d?.id ?? null } });
      await tx.bookingHistory.create({ data: { bookingId: id, action: "assign_doctor", fromValue: was, toValue: now, userId: user.id, userName: user.name } });
    }, LOCKED_TX);
    await audit(user, "booking.assign_doctor", "booking", id, `${b.reference}: ${was} → ${now}`, { practitionerId: b.practitionerId }, { practitionerId });
    after(async () => {
      await notifyDoctor(b.practitionerId, id, "doctor.cancelled");
      await notifyDoctor(practitionerId, id, "doctor.new");
    });
    return { ok: true, message: `Assigned to ${now}` };
  } catch (e) {
    return err(e);
  }
}

/* ───────── Edit details / notes ───────── */
export async function updateBookingDetails(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("bookings.edit");
    const id = fd.int(f, "id");
    const b = await scopedBooking(user, id);
    const data: Prisma.BookingUpdateInput = { internalNotes: encrypt(fd.opt(f, "internalNotes")) };
    // Customer notes can hold health details: only people allowed to read them can change them.
    if (f.has("customerNotes") && can(user, "bookings.view_notes")) data.customerNotes = encrypt(fd.opt(f, "customerNotes"));
    const order = b.orderId ? await db.bookingOrder.findUnique({ where: { id: b.orderId }, include: { _count: { select: { bookings: true } } } }) : null;
    // Treatment and price belong to the whole order, so they can only change on a single unpaid session.
    const open = !order || (order.status === "ACTIVE" && sessionsTotal(order) === 1 && b.paymentStatus === "UNPAID");
    const serviceId = fd.optInt(f, "serviceId");
    if (serviceId && serviceId !== b.serviceId) {
      if (!open) return { ok: false, error: "The treatment can't be changed once a booking is paid or has several sessions." };
      const s = await db.service.findUnique({ where: { id: serviceId } });
      if (!s) return { ok: false, error: "Service not found" };
      data.service = { connect: { id: s.id } };
      data.serviceName = s.name;
      data.durationMin = s.durationMin;
    }
    const price = fd.num(f, "price");
    const newPrice = open && can(user, "payments.edit") && f.has("price") && price != null && price >= 0 ? price : undefined;
    if (newPrice !== undefined) data.price = newPrice;
    await db.booking.update({ where: { id }, data });
    if (order && open)
      await db.bookingOrder.update({
        where: { id: order.id },
        data: {
          ...(data.serviceName ? { serviceId, serviceName: data.serviceName as string } : {}),
          ...(newPrice !== undefined ? { unitPrice: newPrice, total: newPrice, discount: 0 } : {}),
        },
      });
    await db.bookingHistory.create({ data: { bookingId: id, action: "edit", note: "Details updated", userId: user.id, userName: user.name } });
    await audit(user, "booking.edit", "booking", id, `${b.reference} details updated`);
    after(() => syncBookingToGoogle(id));
    return { ok: true, message: "Booking updated" };
  } catch (e) {
    return err(e);
  }
}

/* ───────── Payments ───────── */
const paymentSchema = z.object({
  amount: z.coerce.number().positive("Enter an amount"),
  method: z.string().min(1),
  status: z.enum(PAYMENT_STATUSES),
  transactionId: z.string().max(191).optional(),
  note: z.string().max(500).optional(),
  paidAt: z.string().optional(),
});

export async function recordPayment(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("payments.create");
    const id = fd.int(f, "bookingId");
    const b = await scopedBooking(user, id);
    const p = paymentSchema.parse({
      amount: fd.str(f, "amount"),
      method: fd.str(f, "method"),
      status: fd.str(f, "status") || "PAID",
      transactionId: fd.str(f, "transactionId") || undefined,
      note: fd.str(f, "note") || undefined,
      paidAt: fd.str(f, "paidAt") || undefined,
    });
    if (p.status === "REFUNDED" && !can(user, "bookings.cancel")) throw new AuthError("Only an Admin can record a refund.");
    const pay = await db.payment.create({
      data: { bookingId: id, amount: p.amount, method: p.method, status: p.status, transactionId: p.transactionId, note: p.note, paidAt: p.paidAt ? new Date(p.paidAt) : new Date(), recordedById: user.id },
    });
    const prev = b.paymentStatus;
    const next = await syncPaymentStatus(id);
    await db.bookingHistory.create({ data: { bookingId: id, action: "payment", fromValue: prev, toValue: next, note: `£${p.amount.toFixed(2)} via ${p.method} (${p.status})`, userId: user.id, userName: user.name } });
    await audit(user, "payment.create", "payment", pay.id, `${b.reference}: £${p.amount.toFixed(2)} ${p.method} ${p.status}`, { paymentStatus: prev }, { paymentStatus: next, amount: p.amount });
    return { ok: true, message: "Payment recorded" };
  } catch (e) {
    return err(e);
  }
}

export async function setPaymentStatus(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("payments.edit");
    const id = fd.int(f, "id");
    const to = fd.str(f, "paymentStatus") as PaymentStatus;
    if (!(PAYMENT_STATUSES as readonly string[]).includes(to)) throw new Error("Invalid payment status");
    const b = await scopedBooking(user, id);
    await db.booking.update({ where: { id }, data: { paymentStatus: to } });
    await db.bookingHistory.create({ data: { bookingId: id, action: "payment_status", fromValue: b.paymentStatus, toValue: to, userId: user.id, userName: user.name } });
    await audit(user, "booking.payment_status", "booking", id, `${b.reference}: ${b.paymentStatus} → ${to}`, { paymentStatus: b.paymentStatus }, { paymentStatus: to });
    return { ok: true, message: "Payment status updated" };
  } catch (e) {
    return err(e);
  }
}

export async function deletePayment(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("payments.delete");
    const pid = fd.int(f, "id");
    const p = await db.payment.findUnique({ where: { id: pid } });
    if (!p) return { ok: false, error: "Payment not found" };
    await scopedBooking(user, p.bookingId);
    if (p.externalId) return { ok: false, error: "Online payments come from Stripe and can't be deleted." };
    await db.payment.delete({ where: { id: pid } });
    await syncPaymentStatus(p.bookingId);
    await audit(user, "payment.delete", "payment", pid, `Deleted payment £${Number(p.amount).toFixed(2)}`, p, null);
    return { ok: true, message: "Payment deleted" };
  } catch (e) {
    return err(e);
  }
}

export async function resendNotification(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("notifications.send");
    const id = fd.int(f, "id");
    const event = fd.str(f, "event");
    const b = await scopedBooking(user, id);
    if (!["booking.received", "booking.confirmed", "booking.rescheduled", "booking.reminder", "booking.completed"].includes(event)) return { ok: false, error: "Choose a message" };
    after(() => notifyBooking(id, event, { also: null }));
    await audit(user, "notification.send", "booking", id, `${event} sent for ${b.reference}`);
    return { ok: true, message: "Notification sent (see log below)" };
  } catch (e) {
    return err(e);
  }
}

export async function deleteBooking(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("bookings.delete");
    const id = fd.int(f, "id");
    const b = await scopedBooking(user, id);
    if (await db.payment.count({ where: { booking: b.orderId ? { orderId: b.orderId } : { id } } })) return { ok: false, error: "This booking has payments, so its record must be kept. Cancel it instead." };
    const gcal = await db.location.findUnique({ where: { id: b.locationId }, select: { gcalId: true } });
    await db.booking.delete({ where: { id } });
    if (b.orderId && !(await db.booking.count({ where: { orderId: b.orderId } }))) {
      await db.healthIntake.deleteMany({ where: { orderId: b.orderId } });
      await db.bookingOrder.delete({ where: { id: b.orderId } });
    }
    after(() => removeGoogleEvent(gcal?.gcalId ?? null, id));
    await audit(user, "booking.delete", "booking", id, `Deleted booking ${b.reference}`, { reference: b.reference, customer: b.customer.name, date: dateStr(b.date), time: b.time }, null);
    return { ok: true, message: "Booking deleted", redirectTo: "/admin/bookings/" };
  } catch (e) {
    return err(e);
  }
}
