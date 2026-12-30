import "server-only";
import crypto from "node:crypto";
import { z } from "zod";
import type { BookingOrder, BookingStatus, PaymentStatus, Prisma, PrismaClient, PromoCode } from "@prisma/client";
import { db } from "./db";
import { getSetting } from "./settings";
import { pence, stripe, stripeReady } from "./stripe";
import { assertSlotAvailable, BookingError, dateStr, hoursUntil, isDateStr, isGender, londonNow, LOCKED_TX, lockLocation, money, normalizeUkMobile, SCHEDULED, toDbDate, type Gender } from "./booking";
import { encrypt } from "./crypto";

/*
 * An order is what the customer buys: one or more sessions of a treatment. Each session is a Booking.
 * This module owns everything that touches money or session counts.
 */

type Tx = Prisma.TransactionClient | PrismaClient;
export type Actor = { id: number; name: string } | null;

/** How long a slot is kept while the customer pays (Stripe's own minimum is 30 minutes). */
const CHECKOUT_MIN = 31;
const HOLD_MIN = 36;
const round2 = (n: number) => Math.round(n * 100) / 100;

const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeReference(prefix: string) {
  return prefix + Array.from(crypto.randomBytes(6), (x) => ALPH[x % ALPH.length]).join("");
}

export const sessionsTotal = (o: { sessionsPaid: number; sessionsFree: number }) => o.sessionsPaid + o.sessionsFree;
/** What one session of the order is worth (used for refunds and reports). */
export const sessionValue = (o: { total: unknown; sessionsPaid: number; sessionsFree: number }) => (o.total == null ? null : round2(Number(o.total) / sessionsTotal(o)));

/** Sessions that can still be scheduled. */
export function sessionsLeft(o: { status: string; sessionsPaid: number; sessionsFree: number; bookings: { sessionCredited: boolean }[] }) {
  return o.status === "ACTIVE" ? Math.max(0, sessionsTotal(o) - o.bookings.filter((b) => !b.sessionCredited).length) : 0;
}

/* ───────── Price & promo codes ───────── */

export type Quote = { unit: number; sessions: number; subtotal: number; discount: number; freeSessions: number; total: number; promo: { id: number; code: string; label: string } | null };

export function promoLabel(p: Pick<PromoCode, "type" | "value" | "freeSessions" | "minSessions">) {
  const from = p.minSessions > 1 ? ` when you book ${p.minSessions}+ sessions` : "";
  if (p.type === "PERCENT") return `${Number(p.value)}% off${from}`;
  if (p.type === "FIXED") return `${money(p.value)} off${from}`;
  return `${p.freeSessions} session${p.freeSessions === 1 ? "" : "s"} free${from}`;
}

/** Validates the code and works out the price. `customer` is used for the per-customer limit. */
export async function quote(
  client: Tx,
  opts: { serviceId: number; unit: number; sessions: number; promoCode?: string | null; customer?: { mobile?: string | null; email?: string | null } },
): Promise<Quote> {
  const subtotal = round2(opts.unit * opts.sessions);
  const base: Quote = { unit: opts.unit, sessions: opts.sessions, subtotal, discount: 0, freeSessions: 0, total: subtotal, promo: null };
  const code = (opts.promoCode || "").trim().toUpperCase();
  if (!code) return base;
  const p = await client.promoCode.findUnique({ where: { code } });
  const today = toDbDate(londonNow().date);
  if (!p || !p.isActive) throw new BookingError("This promo code is not valid.");
  if (p.startsOn && p.startsOn > today) throw new BookingError("This promo code is not active yet.");
  if (p.endsOn && p.endsOn < today) throw new BookingError("This promo code has expired.");
  const services = Array.isArray(p.serviceIds) ? (p.serviceIds as number[]) : [];
  if (services.length && !services.includes(opts.serviceId)) throw new BookingError("This promo code can't be used with this treatment.");
  if (opts.sessions < p.minSessions) throw new BookingError(`Book at least ${p.minSessions} sessions to use this promo code.`);
  // A code counts as used once the order is placed; unpaid checkouts that lapsed are given back.
  const used: Prisma.BookingOrderWhereInput = { promoId: p.id, OR: [{ status: { in: ["ACTIVE", "CANCELLING", "CANCELLED"] } }, { status: "PENDING_PAYMENT", holdUntil: { gt: new Date() } }] };
  if (p.maxUses != null && (await client.bookingOrder.count({ where: used })) >= p.maxUses) throw new BookingError("This promo code has been fully used.");
  const who = [
    ...(opts.customer?.mobile ? [{ customer: { mobile: opts.customer.mobile } }] : []),
    ...(opts.customer?.email ? [{ contactEmail: opts.customer.email.toLowerCase() }] : []),
  ];
  if (p.perCustomerLimit != null && who.length && (await client.bookingOrder.count({ where: { AND: [used, { OR: who }] } })) >= p.perCustomerLimit)
    throw new BookingError(p.perCustomerLimit === 1 ? "You have already used this promo code." : "You have used this promo code the maximum number of times.");
  let discount = 0;
  if (p.type === "PERCENT") discount = round2((subtotal * Math.min(100, Number(p.value))) / 100);
  else if (p.type === "FIXED") discount = Math.min(subtotal, Number(p.value));
  let total = round2(subtotal - discount);
  if (total > 0 && total < 0.3) total = 0; // below the smallest card payment
  return { ...base, discount: round2(subtotal - total), freeSessions: p.type === "FREE_SESSION" ? p.freeSessions : 0, total, promo: { id: p.id, code: p.code, label: promoLabel(p) } };
}

/** Last moment a package session can take place: the end of the day, validityMonths after the first session. */
export function packageExpiry(firstDate: string, months: number) {
  const d = new Date(`${firstDate}T23:59:59.000Z`);
  d.setUTCMonth(d.getUTCMonth() + Math.max(1, months));
  return d;
}

/* ───────── Create ───────── */

export const bookingInput = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(160),
  mobile: z.string().trim().min(7, "Enter your mobile number"),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("Enter a valid email")]).optional(),
  gender: z.enum(["MALE", "FEMALE"], { error: "Choose male or female" }),
  locationId: z.coerce.number().int().positive("Choose a clinic"),
  serviceId: z.coerce.number().int().positive("Choose a treatment"),
  sessions: z.coerce.number().int().min(1).max(50).default(1),
  practitionerId: z.coerce.number().int().positive().nullish(),
  promoCode: z.string().trim().max(40).nullish(),
  /** A package plan: fixes the treatment, the number of sessions and the price. */
  packageId: z.coerce.number().int().positive().nullish(),
  date: z.string().refine(isDateStr, "Choose a date"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time"),
  notes: z.string().trim().max(2000).optional(),
});

const recentKeys = new Map<string, { orderId: number; t: number }>();

async function uniqueRef(tx: Tx, kind: "booking" | "order") {
  for (;;) {
    const reference = makeReference(kind === "booking" ? "MA-" : "PK-");
    const hit = kind === "booking" ? await tx.booking.findUnique({ where: { reference }, select: { id: true } }) : await tx.bookingOrder.findUnique({ where: { reference }, select: { id: true } });
    if (!hit) return reference;
  }
}

export type Created = { orderId: number; bookingId: number; reference: string; status: BookingStatus; payOnline: boolean; duplicate: boolean };

async function asCreated(orderId: number): Promise<Created> {
  const o = await db.bookingOrder.findUniqueOrThrow({ where: { id: orderId }, include: { bookings: { orderBy: { id: "asc" }, take: 1 } } });
  return { orderId, bookingId: o.bookings[0].id, reference: o.bookings[0].reference, status: o.bookings[0].status, payOnline: o.status === "PENDING_PAYMENT", duplicate: true };
}

/** Creates the order and its first session. Online customers pay next (see startCheckout). */
export async function createOrder(
  raw: unknown,
  ctx: { source: string; user?: Actor; idempotencyKey?: string | null; status?: BookingStatus; internalNotes?: string | null; unitPrice?: number | null },
): Promise<Created> {
  const input = bookingInput.parse(raw);
  const online = ctx.source === "website";
  const cfg = await getSetting("booking");
  const mobile = normalizeUkMobile(input.mobile);
  if (!mobile) throw new BookingError("Enter a valid UK mobile number (e.g. 07123 456789)");
  const email = input.email || null;
  if (cfg.requireEmail && !email && online) throw new BookingError("Email is required");
  const pkg = input.packageId ? await db.packagePlan.findFirst({ where: { id: input.packageId, isActive: true } }) : null;
  if (input.packageId && !pkg) throw new BookingError("This package is no longer available. Please choose again.");
  if (pkg && pkg.serviceId !== input.serviceId) throw new BookingError("This package is for a different treatment. Please choose again.");
  if (pkg) {
    input.sessions = pkg.sessions;
    input.promoCode = null; // package prices are already discounted
  }
  if (online && !pkg && input.sessions > cfg.maxSessions) throw new BookingError(`You can book up to ${cfg.maxSessions} sessions at once.`);

  if (ctx.idempotencyKey) {
    const hit = recentKeys.get(ctx.idempotencyKey);
    if (hit && Date.now() - hit.t < 15 * 60_000) {
      const prev = await db.bookingOrder.findUnique({ where: { id: hit.orderId }, select: { status: true } });
      if (prev && prev.status !== "EXPIRED" && prev.status !== "CANCELLED") return asCreated(hit.orderId);
    }
  }

  const [service, location] = await Promise.all([
    db.service.findFirst({ where: { id: input.serviceId, isActive: true } }),
    db.location.findFirst({ where: { id: input.locationId, isActive: true } }),
  ]);
  if (!service || (!service.isBookable && online)) throw new BookingError("This treatment is not available for online booking");
  if (!location) throw new BookingError("Selected clinic is not available");
  if (online && !location.bookingEnabled) throw new BookingError(location.bookingNote || "This clinic is not taking online bookings at the moment. Please choose another clinic or call us.");
  const unit = pkg
    ? round2(Number(pkg.price) / pkg.sessions)
    : !online && ctx.unitPrice != null
      ? ctx.unitPrice
      : service.price != null
        ? Number(service.price)
        : null;
  if (unit == null) throw new BookingError(online ? "This treatment is not available for online booking yet" : "Enter the price per session: this treatment has no price set.");

  // Same person, slot and treatment within 10 minutes = a double click, not a second booking.
  const dup = await db.booking.findFirst({
    where: {
      customer: { mobile },
      date: toDbDate(input.date),
      time: input.time,
      serviceId: service.id,
      locationId: location.id,
      status: { notIn: ["CANCELLED", "NO_SHOW"] },
      createdAt: { gt: new Date(Date.now() - 10 * 60_000) },
      order: { is: { contactEmail: email, sessionsPaid: input.sessions, status: { in: ["ACTIVE", "PENDING_PAYMENT"] } } },
    },
    select: { orderId: true },
  });
  if (dup?.orderId) return asCreated(dup.orderId);

  const res = await db.$transaction(
    async (tx) => {
      await lockLocation(tx, location.id);
      const slot = await assertSlotAvailable(tx, {
        locationId: location.id,
        date: input.date,
        time: input.time,
        durationMin: service.durationMin,
        practitionerId: input.practitionerId ?? null,
        gender: input.gender as Gender,
      });
      const practitionerId = input.practitionerId ?? slot.doctorIds[0] ?? null;
      // Locks the code so its limits hold even when two customers use it at the same moment.
      if (input.promoCode) await tx.$queryRaw`SELECT id FROM PromoCode WHERE code = ${input.promoCode.toUpperCase()} FOR UPDATE`;
      const q0 = await quote(tx, { serviceId: service.id, unit, sessions: input.sessions, promoCode: input.promoCode, customer: { mobile, email } });
      // A package costs exactly its price (unit × sessions can be a penny out after rounding).
      const q = pkg ? { ...q0, subtotal: Number(pkg.price), total: Number(pkg.price) } : q0;

      // A website visitor hasn't proved the number is theirs, so they never change an existing customer's details.
      const existing = await tx.customer.findUnique({ where: { mobile } });
      const customer = !existing
        ? await tx.customer.create({ data: { name: input.name, mobile, email } })
        : online
          ? existing
          : await tx.customer.update({ where: { mobile }, data: { name: input.name, ...(email ? { email } : {}) } });

      const payOnline = online && stripeReady() && q.total > 0;
      const status: BookingStatus = payOnline ? "PENDING" : (ctx.status ?? (cfg.instantConfirm || (online && stripeReady()) ? "CONFIRMED" : "PENDING"));
      const holdUntil = payOnline ? new Date(Date.now() + HOLD_MIN * 60_000) : null;
      const order = await tx.bookingOrder.create({
        data: {
          reference: await uniqueRef(tx, "order"),
          accessToken: crypto.randomBytes(24).toString("hex"),
          customerId: customer.id,
          contactEmail: email,
          patientGender: input.gender,
          serviceId: service.id,
          serviceName: service.name,
          locationId: location.id,
          sessionsPaid: input.sessions,
          sessionsFree: q.freeSessions,
          unitPrice: unit,
          discount: q.discount,
          total: q.total,
          promoId: q.promo?.id ?? null,
          promoCode: q.promo?.code ?? null,
          packageId: pkg?.id ?? null,
          packageName: pkg?.name ?? null,
          expiresAt: pkg ? packageExpiry(input.date, pkg.validityMonths) : null,
          status: payOnline ? "PENDING_PAYMENT" : "ACTIVE",
          holdUntil,
        },
      });
      const booking = await tx.booking.create({
        data: {
          reference: await uniqueRef(tx, "booking"),
          orderId: order.id,
          sessionNo: 1,
          holdUntil,
          customerId: customer.id,
          serviceId: service.id,
          serviceName: service.name,
          locationId: location.id,
          practitionerId,
          date: toDbDate(input.date),
          time: input.time,
          durationMin: service.durationMin,
          price: sessionValue(order),
          status,
          paymentStatus: payOnline ? "PENDING" : q.total === 0 ? "PAID" : "UNPAID",
          customerNotes: encrypt([existing && online && existing.name.toLowerCase() !== input.name.toLowerCase() ? `Booked by: ${input.name}` : "", input.notes || ""].filter(Boolean).join("\n") || null),
          internalNotes: encrypt(ctx.internalNotes || null),
          source: ctx.source,
          createdById: ctx.user?.id ?? null,
          history: { create: { action: "created", toValue: status, note: `Booking created via ${ctx.source}${payOnline ? " (waiting for online payment)" : ""}`, userId: ctx.user?.id ?? null, userName: ctx.user?.name ?? "Customer" } },
        },
      });
      return { order, booking, payOnline };
    },
    LOCKED_TX,
  );

  if (ctx.idempotencyKey) {
    recentKeys.set(ctx.idempotencyKey, { orderId: res.order.id, t: Date.now() });
    if (recentKeys.size > 2000) for (const [k, v] of recentKeys) if (Date.now() - v.t > 15 * 60_000) recentKeys.delete(k);
  }
  return { orderId: res.order.id, bookingId: res.booking.id, reference: res.booking.reference, status: res.booking.status, payOnline: res.payOnline, duplicate: false };
}

/* ───────── Sessions ───────── */

/** Who is changing a session: `anytime` skips the 24-hour rule (Admin and Super Admin). */
type ChangeCtx = { user: Actor; by: string; anytime: boolean };

export async function assertChangeWindow(b: { date: Date; time: string }, what: "rescheduled" | "cancelled") {
  const { changeCutoffHours: h } = await getSetting("booking");
  if (hoursUntil(dateStr(b.date), b.time) < h) throw new BookingError(`Sessions can only be ${what} up to ${h} hours before the appointment time.`);
}

async function lockOrder(tx: Prisma.TransactionClient, id: number) {
  await tx.$queryRaw`SELECT id FROM BookingOrder WHERE id = ${id} FOR UPDATE`;
  return tx.bookingOrder.findUniqueOrThrow({ where: { id }, include: { bookings: { orderBy: { id: "asc" } } } });
}

/** Books the next unused session of a package. */
export async function scheduleSession(orderId: number, slot: { date: string; time: string; practitionerId?: number | null }, ctx: { user: Actor; by: string; source: string }) {
  if (!isDateStr(slot.date) || !/^\d{2}:\d{2}$/.test(slot.time)) throw new BookingError("Choose a date and time.");
  return db.$transaction(
    async (tx) => {
      const o = await lockOrder(tx, orderId);
      if (sessionsLeft(o) < 1) throw new BookingError("There are no sessions left to schedule on this booking.");
      if (o.expiresAt && toDbDate(slot.date) > o.expiresAt) throw new BookingError(`This package can be used until ${dateStr(o.expiresAt)}. Choose an earlier date, or contact the clinic.`);
      await lockLocation(tx, o.locationId);
      const last = o.bookings[o.bookings.length - 1];
      const duration = last?.durationMin ?? 60;
      const gender = isGender(o.patientGender) ? o.patientGender : null;
      const free = await assertSlotAvailable(tx, { locationId: o.locationId, date: slot.date, time: slot.time, durationMin: duration, practitionerId: slot.practitionerId ?? null, gender });
      const practitionerId = slot.practitionerId ?? free.doctorIds[0] ?? null;
      const credited = o.bookings.filter((b) => b.sessionCredited).map((b) => b.sessionNo);
      const taken = new Set(o.bookings.filter((b) => !b.sessionCredited).map((b) => b.sessionNo));
      const sessionNo = credited.find((n) => !taken.has(n)) ?? Math.max(0, ...taken) + 1;
      return tx.booking.create({
        data: {
          reference: await uniqueRef(tx, "booking"),
          orderId,
          sessionNo,
          customerId: o.customerId,
          serviceId: o.serviceId,
          serviceName: o.serviceName,
          locationId: o.locationId,
          practitionerId,
          date: toDbDate(slot.date),
          time: slot.time,
          durationMin: duration,
          price: sessionValue(o),
          status: "CONFIRMED",
          paymentStatus: last?.paymentStatus ?? "UNPAID",
          source: ctx.source,
          createdById: ctx.user?.id ?? null,
          history: { create: { action: "created", toValue: "CONFIRMED", note: `Session ${sessionNo} of ${sessionsTotal(o)} scheduled`, userId: ctx.user?.id ?? null, userName: ctx.by } },
        },
      });
    },
    LOCKED_TX,
  );
}

/** Moves a session. Returns the previous practitioner so they can be told about the change. */
export async function rescheduleSession(bookingId: number, to: { date: string; time: string; locationId?: number | null; practitionerId?: number | null; note?: string | null }, ctx: ChangeCtx) {
  if (!isDateStr(to.date) || !/^\d{2}:\d{2}$/.test(to.time)) throw new BookingError("Choose a new date and time.");
  return db.$transaction(
    async (tx) => {
      const peek = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { locationId: true } });
      const loc = to.locationId ?? peek.locationId;
      await lockLocation(tx, loc);
      const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { order: { select: { patientGender: true, status: true } } } });
      if (!SCHEDULED.includes(b.status)) throw new BookingError("Only an upcoming session can be rescheduled.");
      if (b.order?.status === "PENDING_PAYMENT") throw new BookingError("This booking is waiting for its online payment.");
      if (!ctx.anytime) await assertChangeWindow(b, "rescheduled");
      if (dateStr(b.date) === to.date && b.time === to.time && loc === b.locationId && (!to.practitionerId || to.practitionerId === b.practitionerId)) throw new BookingError("The session is already booked for this time. Choose a different one.");
      const gender = isGender(b.order?.patientGender) ? (b.order!.patientGender as Gender) : null;
      const q = { locationId: loc, date: to.date, time: to.time, durationMin: b.durationMin, excludeBookingId: b.id, gender };
      const slot = await assertSlotAvailable(tx, { ...q, practitionerId: to.practitionerId ?? null });
      // Keep the same practitioner when they are free, otherwise the least busy one who is.
      const practitionerId = to.practitionerId ?? (b.practitionerId && slot.doctorIds.includes(b.practitionerId) ? b.practitionerId : (slot.doctorIds[0] ?? null));
      await tx.booking.update({ where: { id: b.id }, data: { date: toDbDate(to.date), time: to.time, locationId: loc, practitionerId, status: "RESCHEDULED" } });
      await tx.bookingHistory.create({
        data: { bookingId: b.id, action: "reschedule", fromValue: `${dateStr(b.date)} ${b.time}`, toValue: `${to.date} ${to.time}`, note: to.note || null, userId: ctx.user?.id ?? null, userName: ctx.by },
      });
      return { reference: b.reference, before: { date: dateStr(b.date), time: b.time, locationId: b.locationId, practitionerId: b.practitionerId }, locationId: loc, practitionerId };
    },
    LOCKED_TX,
  );
}

/* ───────── Payments ───────── */

/** Money actually received and returned on an order. */
export async function orderMoney(client: Tx, orderId: number) {
  const rows = await client.payment.findMany({ where: { booking: { orderId } }, orderBy: { paidAt: "desc" } });
  const sum = (st: PaymentStatus, f: (p: (typeof rows)[number]) => boolean = () => true) => round2(rows.filter((p) => p.status === st && f(p)).reduce((a, p) => a + Number(p.amount), 0));
  const paid = sum("PAID");
  const refunded = sum("REFUNDED");
  const isStripe = (p: (typeof rows)[number]) => !!p.externalId;
  return { rows, paid, refunded, refundable: round2(Math.max(0, paid - refunded)), onlineRefundable: round2(Math.max(0, sum("PAID", isStripe) - sum("REFUNDED", isStripe))) };
}

/** Works out the payment status from the payment rows and stores it on every session of the order. */
export async function syncPaymentStatus(bookingId: number): Promise<PaymentStatus> {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { order: true } });
  if (!b) return "UNPAID";
  const rows = await db.payment.findMany({ where: b.orderId ? { booking: { orderId: b.orderId } } : { bookingId } });
  const sum = (st: string) => round2(rows.filter((p) => p.status === st).reduce((a, p) => a + Number(p.amount), 0));
  const paid = sum("PAID");
  const refunded = sum("REFUNDED");
  const due = b.order ? b.order.total : b.price;
  let s: PaymentStatus = due != null && Number(due) === 0 ? "PAID" : "UNPAID";
  if (refunded > 0 && refunded >= paid) s = "REFUNDED";
  else if (paid > 0) s = due != null && paid < Number(due) ? "PARTIALLY_PAID" : "PAID";
  else if (rows.some((p) => p.status === "PENDING") || b.order?.status === "PENDING_PAYMENT") s = "PENDING";
  else if (rows.some((p) => p.status === "FAILED")) s = "FAILED";
  await db.booking.updateMany({ where: b.orderId ? { orderId: b.orderId } : { id: bookingId }, data: { paymentStatus: s } });
  return s;
}

/** Opens a Stripe Checkout page for an unpaid order and returns its address. */
export async function startCheckout(orderId: number, siteUrl: string): Promise<string> {
  const o = await db.bookingOrder.findUniqueOrThrow({ where: { id: orderId }, include: { location: { select: { name: true } } } });
  if (o.status !== "PENDING_PAYMENT") throw new BookingError("This booking is not waiting for a payment.");
  if (o.checkoutUrl) return o.checkoutUrl;
  const n = sessionsTotal(o);
  try {
    const s = await stripe().checkout.sessions.create(
      {
        mode: "payment",
        allowed_payment_method_types: ["card"],
        locale: "en-GB",
        client_reference_id: o.reference,
        ...(o.contactEmail ? { customer_email: o.contactEmail } : {}),
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "gbp",
              unit_amount: pence(o.total),
              product_data: { name: `${o.serviceName}${n > 1 ? ` – ${n} sessions` : ""}`, description: `Marx Ayur, ${o.location.name}${o.promoCode ? ` · promo ${o.promoCode}` : ""}` },
            },
          },
        ],
        metadata: { orderId: String(o.id), order: o.reference },
        payment_intent_data: { description: `Marx Ayur ${o.reference}`, metadata: { orderId: String(o.id), order: o.reference } },
        expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_MIN * 60,
        success_url: `${siteUrl}/api/booking/complete/?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${siteUrl}/book/?payment=cancelled&order=${o.reference}&t=${o.accessToken}`,
      },
      { idempotencyKey: `checkout-${o.reference}` },
    );
    if (!s.url) throw new Error("Stripe returned no checkout address");
    await db.bookingOrder.update({ where: { id: o.id }, data: { stripeSessionId: s.id, checkoutUrl: s.url } });
    return s.url;
  } catch (e) {
    console.error("startCheckout", o.reference, e);
    await releaseOrder(o.id, "Online payment could not be started");
    throw new BookingError("We couldn't open the payment page, so nothing was booked or charged. Please try again in a moment.");
  }
}

/**
 * Confirms an order once Stripe says it is paid. Called by the webhook, the return page and the
 * clean-up job; only the first call changes anything (`first` tells the caller to send notifications).
 */
export async function fulfilCheckout(sessionId: string): Promise<{ order: BookingOrder; bookingId: number; reference: string; paid: boolean; first: boolean } | null> {
  const s = await stripe().checkout.sessions.retrieve(sessionId);
  const o = await db.bookingOrder.findUnique({ where: { stripeSessionId: s.id }, include: { bookings: { orderBy: { id: "asc" }, take: 1 } } });
  if (!o || !o.bookings[0]) return null;
  const base = { order: o, bookingId: o.bookings[0].id, reference: o.bookings[0].reference };
  if (s.payment_status !== "paid") return { ...base, paid: false, first: false };
  const paymentId = typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent?.id ?? s.id);
  const first = await db.$transaction(
    async (tx) => {
      const now = await lockOrder(tx, o.id);
      const r = await tx.bookingOrder.updateMany({ where: { id: o.id, status: { in: ["PENDING_PAYMENT", "EXPIRED"] } }, data: { status: "ACTIVE", stripePaymentId: paymentId, holdUntil: null, checkoutUrl: null } });
      if (!r.count) return false;
      const late = now.status === "EXPIRED";
      await tx.booking.update({ where: { id: base.bookingId }, data: { status: "CONFIRMED", holdUntil: null, sessionCredited: false, paymentStatus: "PAID" } });
      await tx.payment.create({ data: { bookingId: base.bookingId, amount: (s.amount_total ?? 0) / 100, method: "Online", status: "PAID", transactionId: paymentId, externalId: paymentId, note: "Paid online (Stripe)" } });
      await tx.bookingHistory.create({
        data: { bookingId: base.bookingId, action: "payment", fromValue: "PENDING", toValue: "PAID", note: `${money((s.amount_total ?? 0) / 100)} paid online${late ? ". Paid after the slot was released: check that the time is still free." : ""}`, userName: "Stripe" },
      });
      return true;
    },
    LOCKED_TX,
  );
  return { ...base, paid: true, first };
}

/** Gives the slot back when an online payment wasn't completed. */
async function releaseOrder(orderId: number, note: string) {
  await db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const r = await tx.bookingOrder.updateMany({ where: { id: orderId, status: "PENDING_PAYMENT" }, data: { status: "EXPIRED", holdUntil: null, checkoutUrl: null } });
    if (!r.count) return;
    const rows = await tx.booking.findMany({ where: { orderId }, select: { id: true } });
    await tx.booking.updateMany({ where: { orderId }, data: { status: "CANCELLED", sessionCredited: true, holdUntil: null, paymentStatus: "UNPAID" } });
    await tx.bookingHistory.createMany({ data: rows.map((b) => ({ bookingId: b.id, action: "status", fromValue: "PENDING", toValue: "CANCELLED", note, userName: "System" })) });
  }, LOCKED_TX);
}

/** Releases lapsed checkouts. Asks Stripe first, so a payment can never be lost. Returns orders that turned out to be paid. */
export async function expireHolds() {
  const lapsed = await db.bookingOrder.findMany({ where: { status: "PENDING_PAYMENT", holdUntil: { lt: new Date() } }, take: 50 });
  const paid: number[] = [];
  for (const o of lapsed) {
    try {
      if (o.stripeSessionId) {
        const s = await stripe().checkout.sessions.retrieve(o.stripeSessionId);
        if (s.payment_status === "paid") {
          const r = await fulfilCheckout(s.id);
          if (r?.first) paid.push(r.bookingId);
          continue;
        }
        if (s.status === "open") await stripe().checkout.sessions.expire(s.id);
      }
      await releaseOrder(o.id, "Online payment was not completed in time");
    } catch (e) {
      console.error("expireHolds", o.reference, e);
    }
  }
  return paid;
}
export const releaseExpiredCheckout = (orderId: number) => releaseOrder(orderId, "Online payment was not completed in time");

/**
 * Sends money back. Online payments go back to the card through Stripe; money taken at the clinic is
 * recorded as a refund to hand over there. `key` identifies the reason, so a retry never refunds twice.
 */
async function refund(o: { id: number; reference: string; stripePaymentId: string | null }, bookingId: number, amount: number, key: string, note: string, user: Actor) {
  const m = await orderMoney(db, o.id);
  const want = pence(amount);
  const existing = m.rows.find((p) => p.status === "REFUNDED" && p.note?.includes(`[${key}]`));
  if (existing) return { online: !!existing.externalId };
  if (want > pence(m.refundable)) throw new BookingError(`The most that can be refunded is ${money(m.refundable)}.`);
  if (o.stripePaymentId && m.onlineRefundable > 0) {
    if (want > pence(m.onlineRefundable)) throw new BookingError(`Only ${money(m.onlineRefundable)} was paid online and can go back to the card.`);
    const done = (await stripe().refunds.list({ payment_intent: o.stripePaymentId, limit: 100 })).data.filter((r) => r.metadata?.maKey === key);
    const r =
      done.find((x) => x.status !== "failed" && x.status !== "canceled") ??
      (await stripe().refunds.create({ payment_intent: o.stripePaymentId, amount: want, reason: "requested_by_customer", metadata: { maKey: key, order: o.reference } }, { idempotencyKey: `${key}-${want}-${done.length}` }));
    if (r.status === "failed" || r.status === "canceled") throw new BookingError("Stripe could not make this refund. Please check the payment in the Stripe dashboard.");
    await db.payment.create({ data: { bookingId, amount: r.amount / 100, method: "Online", status: "REFUNDED", transactionId: r.id, externalId: r.id, note: `${note} [${key}]`, recordedById: user?.id ?? null } });
    return { online: true };
  }
  await db.payment.create({ data: { bookingId, amount, method: "Other", status: "REFUNDED", note: `${note}, to be paid back at the clinic [${key}]`, recordedById: user?.id ?? null } });
  return { online: false };
}

/* ───────── Cancelling one session (request → approval) ───────── */

export async function requestCancellation(bookingId: number, reason: string | null, ctx: { source: "CUSTOMER" | "STAFF"; user: Actor; by: string }) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM Booking WHERE id = ${bookingId} FOR UPDATE`;
    const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { order: { select: { status: true } } } });
    if (!SCHEDULED.includes(b.status)) throw new BookingError("Only an upcoming session can be cancelled.");
    if (b.order?.status === "PENDING_PAYMENT") throw new BookingError("This booking is waiting for its online payment. It is released automatically if the payment isn't completed.");
    await assertChangeWindow(b, "cancelled");
    if (await tx.cancelRequest.findFirst({ where: { bookingId, status: { in: ["PENDING", "PROCESSING"] } } })) throw new BookingError("A cancellation request for this session is already waiting for approval.");
    const r = await tx.cancelRequest.create({ data: { bookingId, source: ctx.source, requestedById: ctx.user?.id ?? null, requestedByName: ctx.by, reason, inTime: true } });
    await tx.bookingHistory.create({ data: { bookingId, action: "cancel_request", note: reason, userId: ctx.user?.id ?? null, userName: ctx.by } });
    return r;
  }, LOCKED_TX);
}

/** Admin cancels a session directly: recorded as a request that is approved straight away. */
export async function openAdminCancellation(bookingId: number, reason: string | null, user: NonNullable<Actor>) {
  const b = await db.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { cancelRequests: { where: { status: { in: ["PENDING", "PROCESSING"] } } } } });
  if (!SCHEDULED.includes(b.status)) throw new BookingError("Only an upcoming session can be cancelled.");
  if (b.cancelRequests[0]) return b.cancelRequests[0];
  const { changeCutoffHours } = await getSetting("booking");
  return db.cancelRequest.create({
    data: { bookingId, source: "ADMIN", requestedById: user.id, requestedByName: user.name, reason, inTime: hoursUntil(dateStr(b.date), b.time) >= changeCutoffHours },
  });
}

const lockRequest = (tx: Prisma.TransactionClient, id: number) => tx.$queryRaw`SELECT id FROM CancelRequest WHERE id = ${id} FOR UPDATE`;

export type CancelOutcome = "REFUND" | "CREDIT" | "NONE";

export async function approveCancellation(requestId: number, d: { outcome: CancelOutcome; amount?: number | null; note?: string | null }, user: NonNullable<Actor>) {
  const req = await db.cancelRequest.findUniqueOrThrow({ where: { id: requestId }, include: { booking: { include: { order: true } } } });
  const b = req.booking;
  const o = b.order;
  if (!SCHEDULED.includes(b.status)) throw new BookingError("Only a currently scheduled session can be cancelled.");
  if (!o || o.status !== "ACTIVE") throw new BookingError("This booking can't be cancelled in its current state.");
  const n = sessionsTotal(o);
  let amount = 0;
  if (d.outcome === "REFUND") {
    if (!req.inTime) throw new BookingError("This session was cancelled less than 24 hours before its time, so it can't be refunded.");
    amount = round2(Number(d.amount ?? 0));
    const max = sessionValue(o) ?? 0;
    if (!(amount > 0)) throw new BookingError("Enter the amount to refund.");
    if (pence(amount) > pence(max)) throw new BookingError(`The most that can be refunded for this session is ${money(max)}.`);
  } else if (d.outcome === "CREDIT") {
    if (!req.inTime) throw new BookingError("This session was cancelled less than 24 hours before its time, so it can't be given back.");
    if (n < 2) throw new BookingError("Only sessions of a package can be given back to the package.");
  }
  // Claim it first, so two people can't approve (and refund) the same request. A claim older than
  // two minutes means the server stopped halfway, and may be taken over safely.
  const claim = await db.$transaction(async (tx) => {
    await lockRequest(tx, requestId);
    return tx.cancelRequest.updateMany({
      where: { id: requestId, OR: [{ status: "PENDING" }, { status: "PROCESSING", decidedAt: { lt: new Date(Date.now() - 120_000) } }] },
      data: { status: "PROCESSING", decidedAt: new Date(), decidedById: user.id, decidedByName: user.name },
    });
  }, LOCKED_TX);
  if (!claim.count) throw new BookingError("This request has already been dealt with.");
  let online = false;
  try {
    if (amount > 0) online = (await refund(o, b.id, amount, `cancel-${requestId}`, `Refund for cancelled session ${b.reference}`, user)).online;
  } catch (e) {
    await db.cancelRequest.update({ where: { id: requestId }, data: { status: "PENDING", decidedAt: null, decidedById: null, decidedByName: null } });
    throw e instanceof BookingError ? e : new BookingError(`The refund didn't go through, so nothing was cancelled. ${e instanceof Error ? e.message : ""}`.trim());
  }
  await db.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: b.id }, data: { status: "CANCELLED", sessionCredited: d.outcome === "CREDIT", holdUntil: null } });
    await tx.cancelRequest.update({ where: { id: requestId }, data: { status: "APPROVED", outcome: d.outcome, refundAmount: amount || null, decisionNote: d.note || null, decidedAt: new Date() } });
    if (n === 1) await tx.bookingOrder.update({ where: { id: o.id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelledById: user.id, cancelRefund: amount || null } });
    await tx.bookingHistory.create({
      data: {
        bookingId: b.id,
        action: "status",
        fromValue: b.status,
        toValue: "CANCELLED",
        note: [d.outcome === "REFUND" ? `${money(amount)} refunded` : d.outcome === "CREDIT" ? "Session given back to the package" : "No refund", d.note].filter(Boolean).join(" · "),
        userId: user.id,
        userName: user.name,
      },
    });
  });
  await syncPaymentStatus(b.id);
  return { bookingId: b.id, reference: b.reference, amount, online };
}

export async function rejectCancellation(requestId: number, note: string | null, user: NonNullable<Actor>) {
  const r = await db.$transaction(async (tx) => {
    await lockRequest(tx, requestId);
    return tx.cancelRequest.updateMany({ where: { id: requestId, status: "PENDING" }, data: { status: "REJECTED", decisionNote: note, decidedAt: new Date(), decidedById: user.id, decidedByName: user.name } });
  }, LOCKED_TX);
  if (!r.count) throw new BookingError("This request has already been dealt with.");
  const req = await db.cancelRequest.findUniqueOrThrow({ where: { id: requestId }, include: { booking: { select: { reference: true } } } });
  await db.bookingHistory.create({ data: { bookingId: req.bookingId, action: "cancel_rejected", note, userId: user.id, userName: user.name } });
  return { bookingId: req.bookingId, reference: req.booking.reference };
}

/* ───────── Cancelling a whole package (Super Admin only; the caller checks) ───────── */

export async function cancelOrder(orderId: number, d: { amount: number; reason: string | null }, user: NonNullable<Actor>) {
  const o = await db.bookingOrder.findUniqueOrThrow({ where: { id: orderId }, include: { bookings: { orderBy: { id: "asc" } } } });
  const first = o.bookings[0];
  if (!first) throw new BookingError("This booking has no sessions.");
  const amount = round2(d.amount);
  if (!(amount >= 0)) throw new BookingError("Enter the refund amount (0 for no refund).");
  const claim = await db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    return tx.bookingOrder.updateMany({
      where: { id: orderId, OR: [{ status: "ACTIVE" }, { status: "CANCELLING", cancelledAt: { lt: new Date(Date.now() - 120_000) } }] },
      data: { status: "CANCELLING", cancelledAt: new Date(), cancelledById: user.id, cancelReason: d.reason },
    });
  }, LOCKED_TX);
  if (!claim.count) throw new BookingError("This booking is already cancelled, or is being cancelled right now.");
  let online = false;
  try {
    if (amount > 0) online = (await refund(o, first.id, amount, `package-${o.id}`, `Refund for cancelled package ${o.reference}`, user)).online;
  } catch (e) {
    await db.bookingOrder.update({ where: { id: orderId }, data: { status: "ACTIVE", cancelledAt: null, cancelledById: null, cancelReason: null } });
    throw e instanceof BookingError ? e : new BookingError(`The refund didn't go through, so nothing was cancelled. ${e instanceof Error ? e.message : ""}`.trim());
  }
  const open = await db.$transaction(async (tx) => {
    const rows = await tx.booking.findMany({ where: { orderId, status: { in: SCHEDULED } }, select: { id: true, status: true } });
    const ids = rows.map((b) => b.id);
    await tx.bookingOrder.update({ where: { id: orderId }, data: { status: "CANCELLED", cancelRefund: amount, cancelledAt: new Date() } });
    if (ids.length) {
      await tx.booking.updateMany({ where: { id: { in: ids } }, data: { status: "CANCELLED" } });
      await tx.cancelRequest.updateMany({ where: { bookingId: { in: ids }, status: "PENDING" }, data: { status: "APPROVED", outcome: "NONE", decisionNote: "Whole package cancelled", decidedAt: new Date(), decidedById: user.id, decidedByName: user.name } });
      await tx.bookingHistory.createMany({ data: rows.map((b) => ({ bookingId: b.id, action: "status", fromValue: b.status, toValue: "CANCELLED", note: `Whole package cancelled${d.reason ? `: ${d.reason}` : ""}`, userId: user.id, userName: user.name })) });
    }
    return ids;
  });
  await syncPaymentStatus(first.id);
  return { reference: o.reference, bookingId: first.id, cancelled: open, amount, online };
}
