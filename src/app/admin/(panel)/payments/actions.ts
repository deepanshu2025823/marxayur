"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { PAYMENT_STATUSES } from "@/lib/booking";
import { syncPaymentStatus } from "@/lib/orders";
import { bookingScope } from "@/lib/rbac-admin";

const schema = z.object({
  amount: z.coerce.number().positive("Enter an amount"),
  method: z.string().min(1).max(40),
  status: z.enum(PAYMENT_STATUSES),
  transactionId: z.string().max(191),
  note: z.string().max(500),
});

export const savePayment = guarded(["payments.create", "payments.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  const data = schema.parse({ amount: fd.str(f, "amount"), method: fd.str(f, "method"), status: fd.str(f, "status"), transactionId: fd.str(f, "transactionId"), note: fd.str(f, "note") });
  if (data.status === "REFUNDED" && !can(user, "bookings.cancel")) return { ok: false, error: "Only an Admin can record a refund." };
  const paidAt = fd.str(f, "paidAt");
  let bookingId: number;
  if (id) {
    if (!can(user, "payments.edit")) return { ok: false, error: "Permission denied" };
    const before = await db.payment.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "Payment not found" };
    if (before.externalId) return { ok: false, error: "Online payments come from Stripe and can't be edited." };
    if (!(await db.booking.findFirst({ where: { AND: [{ id: before.bookingId }, bookingScope(user)] }, select: { id: true } }))) return { ok: false, error: "Payment not found" };
    bookingId = before.bookingId;
    await db.payment.update({ where: { id }, data: { ...data, transactionId: data.transactionId || null, note: data.note || null, ...(paidAt ? { paidAt: new Date(paidAt) } : {}) } });
    await audit(user, "payment.update", "payment", id, `Payment #${id} updated`, before, data);
  } else {
    const ref = fd.str(f, "reference").toUpperCase();
    const b = await db.booking.findFirst({ where: { AND: [{ reference: ref }, bookingScope(user)] } });
    if (!b) return { ok: false, error: "Booking reference not found", fieldErrors: { reference: "Not found" } };
    bookingId = b.id;
    const p = await db.payment.create({ data: { bookingId, ...data, transactionId: data.transactionId || null, note: data.note || null, paidAt: paidAt ? new Date(paidAt) : new Date(), recordedById: user.id } });
    await audit(user, "payment.create", "payment", p.id, `${ref}: £${data.amount.toFixed(2)} ${data.method}`);
  }
  const prev = await db.booking.findUnique({ where: { id: bookingId }, select: { paymentStatus: true } });
  const next = await syncPaymentStatus(bookingId);
  await db.bookingHistory.create({ data: { bookingId, action: "payment", fromValue: prev?.paymentStatus, toValue: next, note: `£${data.amount.toFixed(2)} via ${data.method} (${data.status})`, userId: user.id, userName: user.name } });
  return { ok: true, message: id ? "Payment updated" : "Payment recorded" };
});
