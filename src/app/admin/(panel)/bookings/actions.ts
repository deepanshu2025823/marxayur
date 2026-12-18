"use server";

import { z } from "zod";
import type { BookingStatus, PaymentStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission, can, AuthError, type SessionUser } from "@/lib/auth";
import { fd, toActionError, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { assertBranch, bookingScope } from "@/lib/rbac-admin";
import { assertSlotAvailable, BookingError, createBooking, dateStr, isDateStr, lockLocation, PAYMENT_STATUSES, recalcPaymentStatus, toDbDate } from "@/lib/booking";
import { notifyBooking, STATUS_EVENT } from "@/lib/notify";
import { removeGoogleEvent, syncBookingToGoogle } from "@/lib/gcal";
import { after } from "next/server";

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
    const doctorId = fd.optInt(f, "doctorId");
    if (doctorId && !can(user, "bookings.assign_doctor")) throw new AuthError("You cannot assign doctors.");
    assertBranch(user, fd.int(f, "locationId"));
    const statusRaw = fd.str(f, "status");
    const status: BookingStatus | undefined = statusRaw === "CONFIRMED" && can(user, "bookings.confirm") ? "CONFIRMED" : statusRaw === "PENDING" ? "PENDING" : undefined;
    const res = await createBooking(
      {
        name: fd.str(f, "name"),
        mobile: fd.str(f, "mobile"),
        email: fd.str(f, "email"),
        locationId: fd.int(f, "locationId"),
        serviceId: fd.int(f, "serviceId"),
        date: fd.str(f, "date"),
        time: fd.str(f, "time"),
        notes: fd.str(f, "notes") || undefined,
        doctorId: doctorId ?? undefined,
      },
      { source: fd.str(f, "source") || "admin", user: { id: user.id, name: user.name }, idempotencyKey: fd.opt(f, "idem"), status, internalNotes: fd.opt(f, "internalNotes") },
    );
    if (!res.duplicate && res.id) {
      await audit(user, "booking.create", "booking", res.id, `Manual booking ${res.reference}`);
      const id = res.id;
      const notify = fd.bool(f, "notify");
      after(async () => {
        await syncBookingToGoogle(id);
        if (notify) {
          await notifyBooking(id, "booking.received");
          if (res.status === "CONFIRMED") await notifyBooking(id, "booking.confirmed");
        }
      });
    }
    return { ok: true, message: `Booking ${res.reference} created`, redirectTo: res.id ? `/admin/bookings/${res.id}/` : "/admin/bookings/" };
  } catch (e) {
    return err(e);
  }
}

/* ───────── Status ───────── */
const STATUS_PERM: Record<BookingStatus, string> = {
  CONFIRMED: "bookings.confirm",
  CANCELLED: "bookings.cancel",
  COMPLETED: "bookings.complete",
  RESCHEDULED: "bookings.reschedule",
  PENDING: "bookings.update_status",
  NO_SHOW: "bookings.update_status",
};

export async function changeStatus(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const id = fd.int(f, "id");
    const to = fd.str(f, "status") as BookingStatus;
    if (!STATUS_PERM[to]) throw new Error("Invalid status");
    const user = await assertPermission([STATUS_PERM[to], "bookings.update_status"]);
    const b = await scopedBooking(user, id);
    if (b.status === to) return { ok: true, message: "No change" };
    const note = fd.opt(f, "note");
    await db.$transaction(async (tx) => {
      if (to === "CONFIRMED" || to === "PENDING") {
        if (b.status === "CANCELLED" || b.status === "NO_SHOW") {
          await lockLocation(tx, b.locationId);
          await assertSlotAvailable(tx, { locationId: b.locationId, date: dateStr(b.date), time: b.time, durationMin: b.durationMin, excludeBookingId: b.id, ignoreWindow: true });
        }
      }
      await tx.booking.update({ where: { id }, data: { status: to } });
      await tx.bookingHistory.create({ data: { bookingId: id, action: "status", fromValue: b.status, toValue: to, note, userId: user.id, userName: user.name } });
    });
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
    const date = fd.str(f, "date");
    const time = fd.str(f, "time");
    const locationId = fd.optInt(f, "locationId");
    if (!isDateStr(date) || !/^\d{2}:\d{2}$/.test(time)) return { ok: false, error: "Choose a new date and time." };
    const b = await scopedBooking(user, id);
    const loc = locationId ?? b.locationId;
    assertBranch(user, loc);
    await db.$transaction(async (tx) => {
      await lockLocation(tx, loc);
      await assertSlotAvailable(tx, { locationId: loc, date, time, durationMin: b.durationMin, excludeBookingId: b.id });
      await tx.booking.update({ where: { id }, data: { date: toDbDate(date), time, locationId: loc, status: "RESCHEDULED" } });
      await tx.bookingHistory.create({
        data: { bookingId: id, action: "reschedule", fromValue: `${dateStr(b.date)} ${b.time}`, toValue: `${date} ${time}`, note: fd.opt(f, "note"), userId: user.id, userName: user.name },
      });
    });
    await audit(user, "booking.reschedule", "booking", id, `${b.reference} moved to ${date} ${time}`, { date: dateStr(b.date), time: b.time, locationId: b.locationId }, { date, time, locationId: loc });
    const notify = fd.bool(f, "notify");
    after(async () => {
      await syncBookingToGoogle(id);
      if (notify) await notifyBooking(id, "booking.rescheduled");
    });
    return { ok: true, message: "Booking rescheduled" };
  } catch (e) {
    return err(e);
  }
}

/* ───────── Doctor assignment ───────── */
export async function assignDoctor(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission("bookings.assign_doctor");
    const id = fd.int(f, "id");
    const doctorId = fd.optInt(f, "doctorId");
    const b = await scopedBooking(user, id, { doctor: true });
    let doctorName = "Unassigned";
    if (doctorId) {
      const d = await db.user.findFirst({ where: { id: doctorId, isActive: true, role: { key: { in: ["DOCTOR", "STAFF"] } } } });
      if (!d) return { ok: false, error: "Selected doctor not found" };
      doctorName = d.name;
    }
    const prev = (b as typeof b & { doctor: { name: string } | null }).doctor?.name ?? "Unassigned";
    await db.booking.update({ where: { id }, data: { doctorId } });
    await db.bookingHistory.create({ data: { bookingId: id, action: "assign_doctor", fromValue: prev, toValue: doctorName, userId: user.id, userName: user.name } });
    await audit(user, "booking.assign_doctor", "booking", id, `${b.reference}: ${prev} → ${doctorName}`, { doctorId: b.doctorId }, { doctorId });
    return { ok: true, message: `Assigned to ${doctorName}` };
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
    const data: Prisma.BookingUpdateInput = {
      internalNotes: fd.opt(f, "internalNotes"),
      customerNotes: fd.opt(f, "customerNotes"),
    };
    const serviceId = fd.optInt(f, "serviceId");
    if (serviceId && serviceId !== b.serviceId) {
      const s = await db.service.findUnique({ where: { id: serviceId } });
      if (!s) return { ok: false, error: "Service not found" };
      data.service = { connect: { id: s.id } };
      data.serviceName = s.name;
      data.durationMin = s.durationMin;
    }
    if (can(user, "payments.edit") || can(user, "bookings.view_payment")) {
      const price = fd.num(f, "price");
      if (f.has("price")) data.price = price;
    }
    await db.booking.update({ where: { id }, data });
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
    const pay = await db.payment.create({
      data: { bookingId: id, amount: p.amount, method: p.method, status: p.status, transactionId: p.transactionId, note: p.note, paidAt: p.paidAt ? new Date(p.paidAt) : new Date(), recordedById: user.id },
    });
    const prev = b.paymentStatus;
    const next = await recalcPaymentStatus(id);
    await db.booking.update({ where: { id }, data: { paymentStatus: next } });
    await db.bookingHistory.create({ data: { bookingId: id, action: "payment", fromValue: prev, toValue: next, note: `£${p.amount.toFixed(2)} via ${p.method} (${p.status})`, userId: user.id, userName: user.name } });
    await audit(user, "payment.create", "payment", pay.id, `${b.reference}: £${p.amount.toFixed(2)} ${p.method} ${p.status}`, { paymentStatus: prev }, { paymentStatus: next, amount: p.amount });
    return { ok: true, message: "Payment recorded" };
  } catch (e) {
    return err(e);
  }
}

export async function setPaymentStatus(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await assertPermission(["payments.edit", "payments.create"]);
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
    await db.payment.delete({ where: { id: pid } });
    const next = await recalcPaymentStatus(p.bookingId);
    await db.booking.update({ where: { id: p.bookingId }, data: { paymentStatus: next } });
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
    after(() => notifyBooking(id, event));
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
    const gcal = await db.location.findUnique({ where: { id: b.locationId }, select: { gcalId: true } });
    await db.booking.delete({ where: { id } });
    after(() => removeGoogleEvent(gcal?.gcalId ?? null, id));
    await audit(user, "booking.delete", "booking", id, `Deleted booking ${b.reference}`, { reference: b.reference, customer: b.customer.name, date: dateStr(b.date), time: b.time }, null);
    return { ok: true, message: "Booking deleted", redirectTo: "/admin/bookings/" };
  } catch (e) {
    return err(e);
  }
}
