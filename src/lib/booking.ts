import "server-only";
import crypto from "node:crypto";
import { z } from "zod";
import type { BookingStatus, PaymentStatus, Prisma, PrismaClient } from "@prisma/client";
import { db } from "./db";
import { externalBusy } from "./gcal";
import { getSetting } from "./settings";

type Tx = Prisma.TransactionClient | PrismaClient;

export const TZ = "Europe/London";
export const ACTIVE_STATUSES: BookingStatus[] = ["PENDING", "CONFIRMED", "RESCHEDULED", "COMPLETED"];
export const BOOKING_STATUSES: BookingStatus[] = ["PENDING", "CONFIRMED", "RESCHEDULED", "COMPLETED", "CANCELLED", "NO_SHOW"];
export const PAYMENT_STATUSES = ["UNPAID", "PENDING", "PAID", "PARTIALLY_PAID", "REFUNDED", "FAILED"] as const;
export const PAYMENT_METHODS = ["Cash", "Card", "Bank Transfer", "Online", "Other"];

/** Fallback when a location has no WorkingHours row for that weekday (site says Mon–Sun 10:00–20:00). */
const DEFAULT_HOURS = { isOpen: true, openTime: "10:00", closeTime: "20:00", slotMinutes: 60, capacity: 2 };

export class BookingError extends Error {
  status = 400;
}

/* ───────── Time helpers ───────── */

export function londonNow() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

export const isDateStr = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
export const toDbDate = (s: string) => new Date(`${s}T00:00:00.000Z`);
export const dateStr = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => dateStr(new Date(Date.parse(s + "T00:00:00Z") + n * 86400000));
export const weekdayOf = (s: string) => new Date(s + "T00:00:00Z").getUTCDay();
export const tmin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};
export const mtime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export function fmtTime12(t: string) {
  const m = tmin(t);
  const h = Math.floor(m / 60);
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export function fmtLongDate(s: string | Date) {
  const d = typeof s === "string" ? toDbDate(s) : s;
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

/* ───────── Phone ───────── */

/** Normalises UK mobile numbers to 07XXXXXXXXX. Returns null if invalid. */
export function normalizeUkMobile(raw: string): string | null {
  const d = (raw || "").replace(/[\s()\-.]/g, "");
  let m: RegExpMatchArray | null;
  if ((m = d.match(/^(?:\+44|0044|44)0?(7\d{9})$/))) return "0" + m[1];
  if ((m = d.match(/^0(7\d{9})$/))) return "0" + m[1];
  return null;
}

/* ───────── Availability ───────── */

export type Slot = { time: string; available: boolean; remaining: number; reason?: "full" | "blocked" | "past" | "notice" };

export async function getDayRules(client: Tx, locationId: number, date: string) {
  const wh = await client.workingHours.findUnique({ where: { locationId_weekday: { locationId, weekday: weekdayOf(date) } } });
  return wh ?? { ...DEFAULT_HOURS, weekday: weekdayOf(date), locationId, id: 0 };
}

export async function computeSlots(
  client: Tx,
  opts: { locationId: number; date: string; durationMin?: number; excludeBookingId?: number; ignoreWindow?: boolean },
): Promise<{ open: boolean; slots: Slot[]; closedReason?: string }> {
  const { locationId, date } = opts;
  if (!isDateStr(date)) return { open: false, slots: [], closedReason: "Invalid date" };
  const cfg = await getSetting("booking");
  const now = londonNow();
  if (!opts.ignoreWindow) {
    if (date < now.date) return { open: false, slots: [], closedReason: "Date is in the past" };
    if (date > addDays(now.date, cfg.advanceDays)) return { open: false, slots: [], closedReason: `Bookings open up to ${cfg.advanceDays} days ahead` };
  }
  const rules = await getDayRules(client, locationId, date);
  if (!rules.isOpen) return { open: false, slots: [], closedReason: "Clinic closed on this day" };

  const day = toDbDate(date);
  const [blocked, existing, loc] = await Promise.all([
    client.blockedSlot.findMany({ where: { date: day, OR: [{ locationId }, { locationId: null }] } }),
    client.booking.findMany({
      where: { locationId, date: day, status: { notIn: ["CANCELLED", "NO_SHOW"] }, ...(opts.excludeBookingId ? { id: { not: opts.excludeBookingId } } : {}) },
      select: { time: true, durationMin: true },
    }),
    client.location.findUnique({ where: { id: locationId }, select: { id: true, gcalId: true, gcalIcalUrl: true } }),
  ]);
  // Appointments already in the clinic's Google Calendar (Justdial, phone, …) take capacity too.
  // (capped at 3 s so a slow Google response can never hold up a booking transaction)
  const external = loc ? await Promise.race([externalBusy(loc, date), new Promise<[]>((r) => setTimeout(() => r([]), 3000))]) : [];
  if (blocked.some((b) => !b.startTime)) return { open: false, slots: [], closedReason: blocked.find((b) => !b.startTime)?.reason || "Unavailable on this day" };

  const open = tmin(rules.openTime);
  const close = tmin(rules.closeTime);
  const step = Math.max(10, rules.slotMinutes);
  const dur = Math.max(step, opts.durationMin ?? step);
  const minStart = date === now.date && !opts.ignoreWindow ? now.minutes + cfg.minNoticeHours * 60 : -1;
  const slots: Slot[] = [];
  for (let t = open; t + dur <= close; t += step) {
    const end = t + dur;
    const isBlocked = blocked.some((b) => b.startTime && b.endTime && tmin(b.startTime) < end && tmin(b.endTime) > t);
    const overlapping =
      existing.filter((b) => tmin(b.time) < end && tmin(b.time) + b.durationMin > t).length + external.filter((x) => x.start < end && x.end > t).length;
    const remaining = Math.max(0, rules.capacity - overlapping);
    let reason: Slot["reason"];
    if (isBlocked) reason = "blocked";
    else if (date === now.date && !opts.ignoreWindow && t <= now.minutes) reason = "past";
    else if (t < minStart) reason = "notice";
    else if (remaining <= 0) reason = "full";
    slots.push({ time: mtime(t), available: !reason, remaining: reason ? 0 : remaining, reason });
  }
  return { open: true, slots };
}

/** Throws BookingError if the slot can't take one more booking. Run inside the booking transaction. */
export async function assertSlotAvailable(client: Tx, opts: { locationId: number; date: string; time: string; durationMin: number; excludeBookingId?: number; ignoreWindow?: boolean }) {
  const { open, slots, closedReason } = await computeSlots(client, opts);
  if (!open) throw new BookingError(closedReason || "Clinic is closed on this date");
  const s = slots.find((x) => x.time === opts.time);
  if (!s) throw new BookingError("Selected time is outside working hours");
  if (!s.available) {
    const msg = { full: "This time slot is fully booked. Please choose another.", blocked: "This time is blocked.", past: "This time has already passed.", notice: "This time is too soon to book." };
    throw new BookingError(msg[s.reason ?? "full"]);
  }
}

/** Serialise bookings per location (TiDB pessimistic lock) to prevent over-booking. */
export async function lockLocation(tx: Prisma.TransactionClient, locationId: number) {
  await tx.$queryRaw`SELECT id FROM Location WHERE id = ${locationId} FOR UPDATE`;
}

/* ───────── Reference ───────── */
const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function makeReference() {
  const b = crypto.randomBytes(6);
  return "MA-" + Array.from(b, (x) => ALPH[x % ALPH.length]).join("");
}

/* ───────── Create booking ───────── */

export const bookingInput = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(160),
  mobile: z.string().trim().min(7, "Enter your mobile number"),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]).optional(),
  locationId: z.coerce.number().int().positive("Choose a clinic"),
  serviceId: z.coerce.number().int().positive("Choose a treatment"),
  date: z.string().refine(isDateStr, "Choose a date"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time"),
  notes: z.string().trim().max(2000).optional(),
  doctorId: z.coerce.number().int().positive().optional(),
});
export type BookingInput = z.infer<typeof bookingInput>;

const recentKeys = new Map<string, { ref: string; t: number }>();

export async function createBooking(
  raw: unknown,
  ctx: { source: string; user?: { id: number; name: string } | null; idempotencyKey?: string | null; status?: BookingStatus; internalNotes?: string | null },
) {
  const input = bookingInput.parse(raw);
  const cfg = await getSetting("booking");
  const mobile = normalizeUkMobile(input.mobile);
  if (!mobile) throw new BookingError("Enter a valid UK mobile number (e.g. 07123 456789)");
  if (cfg.requireEmail && !input.email && ctx.source === "website") throw new BookingError("Email is required");

  if (ctx.idempotencyKey) {
    const hit = recentKeys.get(ctx.idempotencyKey);
    if (hit && Date.now() - hit.t < 15 * 60_000) return { reference: hit.ref, duplicate: true };
  }

  const [service, location] = await Promise.all([
    db.service.findFirst({ where: { id: input.serviceId, isActive: true } }),
    db.location.findFirst({ where: { id: input.locationId, isActive: true } }),
  ]);
  if (!service || (!service.isBookable && ctx.source === "website")) throw new BookingError("This treatment is not available for online booking");
  if (!location) throw new BookingError("Selected clinic is not available");

  // Duplicate guard: same mobile + slot + service in last 10 minutes
  const dup = await db.booking.findFirst({
    where: { customer: { mobile }, date: toDbDate(input.date), time: input.time, serviceId: service.id, locationId: location.id, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } },
    select: { reference: true },
  });
  if (dup) return { reference: dup.reference, duplicate: true };

  const status: BookingStatus = ctx.status ?? (cfg.instantConfirm ? "CONFIRMED" : "PENDING");
  const booking = await db.$transaction(
    async (tx) => {
      await lockLocation(tx, location.id);
      await assertSlotAvailable(tx, { locationId: location.id, date: input.date, time: input.time, durationMin: service.durationMin });
      const customer = await tx.customer.upsert({
        where: { mobile },
        update: { name: input.name, ...(input.email ? { email: input.email } : {}) },
        create: { name: input.name, mobile, email: input.email || null },
      });
      let reference = makeReference();
      for (let i = 0; i < 5 && (await tx.booking.findUnique({ where: { reference }, select: { id: true } })); i++) reference = makeReference();
      return tx.booking.create({
        data: {
          reference,
          customerId: customer.id,
          serviceId: service.id,
          serviceName: service.name,
          locationId: location.id,
          doctorId: input.doctorId ?? null,
          date: toDbDate(input.date),
          time: input.time,
          durationMin: service.durationMin,
          price: service.price,
          status,
          customerNotes: input.notes || null,
          internalNotes: ctx.internalNotes || null,
          source: ctx.source,
          createdById: ctx.user?.id ?? null,
          history: {
            create: { action: "created", toValue: status, note: `Booking created via ${ctx.source}`, userId: ctx.user?.id ?? null, userName: ctx.user?.name ?? "Customer" },
          },
        },
      });
    },
    { timeout: 20000, maxWait: 10000 },
  );

  if (ctx.idempotencyKey) {
    recentKeys.set(ctx.idempotencyKey, { ref: booking.reference, t: Date.now() });
    if (recentKeys.size > 2000) for (const [k, v] of recentKeys) if (Date.now() - v.t > 15 * 60_000) recentKeys.delete(k);
  }
  return { reference: booking.reference, id: booking.id, status: booking.status, duplicate: false };
}

/* ───────── CSV ───────── */
export function toCsv(rows: (string | number | null | undefined | Date)[][]) {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = c instanceof Date ? c.toISOString() : c == null ? "" : String(c);
          const safe = /^[=+\-@]/.test(s) ? "'" + s : s; // CSV injection guard
          return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
        })
        .join(","),
    )
    .join("\n");
}
export function csvResponse(filename: string, rows: Parameters<typeof toCsv>[0]) {
  return new Response("﻿" + toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" },
  });
}

export function money(v: unknown) {
  if (v == null || v === "") return "—";
  const n = Number(v);
  return Number.isFinite(n) ? new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n) : "—";
}

/** Derive booking.paymentStatus from its payment rows. */
export async function recalcPaymentStatus(bookingId: number): Promise<PaymentStatus> {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { payments: true } });
  if (!b) return "UNPAID";
  const paid = b.payments.filter((p) => p.status === "PAID").reduce((a, p) => a + Number(p.amount), 0);
  const refunded = b.payments.filter((p) => p.status === "REFUNDED").reduce((a, p) => a + Number(p.amount), 0);
  const price = b.price != null ? Number(b.price) : null;
  let s: PaymentStatus = "UNPAID";
  if (refunded > 0 && refunded >= paid) s = "REFUNDED";
  else if (paid > 0) s = price != null && paid - refunded < price ? "PARTIALLY_PAID" : "PAID";
  else if (b.payments.some((p) => p.status === "PENDING")) s = "PENDING";
  else if (b.payments.some((p) => p.status === "FAILED")) s = "FAILED";
  return s;
}


/** TiDB uses binary (case-sensitive) collation by default: search a few case variants. */
export function caseVariants(q: string) {
  const t = q.trim();
  const title = t.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  return Array.from(new Set([t, t.toLowerCase(), t.toUpperCase(), title]));
}
