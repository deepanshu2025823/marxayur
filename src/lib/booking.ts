import "server-only";
import type { BookingStatus, Prisma, PrismaClient } from "@prisma/client";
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

export type Slot = {
  time: string;
  available: boolean;
  remaining: number;
  reason?: "full" | "blocked" | "past" | "notice" | "doctor";
  /** Practitioners who are free at this time, least busy first. */
  doctorIds: number[];
};
export type Gender = "MALE" | "FEMALE";
export const isGender = (v: unknown): v is Gender => v === "MALE" || v === "FEMALE";
type WeekHours = Record<string, { open: string; close: string } | null>;

/** Bookings that occupy a slot: not cancelled, and not an online payment that was abandoned. */
export const occupying = (): Prisma.BookingWhereInput => ({
  status: { notIn: ["CANCELLED", "NO_SHOW"] },
  OR: [{ holdUntil: null }, { holdUntil: { gt: new Date() } }],
});

export async function getDayRules(client: Tx, locationId: number, date: string) {
  const wh = await client.workingHours.findUnique({ where: { locationId_weekday: { locationId, weekday: weekdayOf(date) } } });
  return wh ?? { ...DEFAULT_HOURS, weekday: weekdayOf(date), locationId, id: 0 };
}

export type SlotQuery = {
  locationId: number;
  date: string;
  durationMin?: number;
  excludeBookingId?: number;
  ignoreWindow?: boolean;
  /** Only times when this practitioner is free. */
  practitionerId?: number | null;
  /** Only times when a practitioner of this gender is free (male patients see male practitioners, female see female). */
  gender?: Gender | null;
};

export async function computeSlots(client: Tx, opts: SlotQuery): Promise<{ open: boolean; slots: Slot[]; closedReason?: string }> {
  const { locationId, date } = opts;
  if (!isDateStr(date)) return { open: false, slots: [], closedReason: "Invalid date" };
  const cfg = await getSetting("booking");
  const now = londonNow();
  if (!opts.ignoreWindow) {
    if (date < now.date) return { open: false, slots: [], closedReason: "Date is in the past" };
    if (date > addDays(now.date, cfg.advanceDays)) return { open: false, slots: [], closedReason: `Bookings open up to ${cfg.advanceDays} days ahead` };
  }
  const day = toDbDate(date);
  const [rules, blocked, existing, loc, team] = await Promise.all([
    getDayRules(client, locationId, date),
    client.blockedSlot.findMany({ where: { date: day, OR: [{ locationId }, { locationId: null }] } }),
    client.booking.findMany({
      where: {
        AND: [{ date: day }, occupying(), { OR: [{ locationId }, { practitioner: { is: { locationId } } }] }, opts.excludeBookingId ? { id: { not: opts.excludeBookingId } } : {}],
      },
      select: { time: true, durationMin: true, locationId: true, practitionerId: true },
    }),
    client.location.findUnique({ where: { id: locationId }, select: { id: true, gcalId: true, gcalIcalUrl: true, bookingUntil: true } }),
    client.teamMember.findMany({ where: { locationId, isActive: true, isBookable: true }, select: { id: true, gender: true, weekHours: true } }),
  ]);
  if (loc?.bookingUntil && day.getTime() > loc.bookingUntil.getTime()) {
    const last = loc.bookingUntil.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    return { open: false, slots: [], closedReason: `This clinic is not taking bookings after ${last}` };
  }
  if (!rules.isOpen) return { open: false, slots: [], closedReason: "Clinic closed on this day" };
  const clinicBlocks = blocked.filter((b) => !b.teamMemberId);
  const fullDay = clinicBlocks.find((b) => !b.startTime);
  if (fullDay) return { open: false, slots: [], closedReason: fullDay.reason || "Unavailable on this day" };

  // Who could take this appointment? A clinic with bookable practitioners always needs
  // one of them free ("only three doctors work on any day; rooms are never short").
  const needsDoctor = !!(opts.practitionerId || opts.gender) || team.length > 0;
  const doctors = team.filter((d) => (!opts.practitionerId || d.id === opts.practitionerId) && (!opts.gender || d.gender === opts.gender));
  if (needsDoctor && !doctors.length) {
    return { open: false, slots: [], closedReason: opts.practitionerId ? "This practitioner is not available for this booking" : `No ${opts.gender === "MALE" ? "male" : "female"} practitioner is available at this clinic` };
  }

  // Appointments already in the clinic's Google Calendar (Justdial, phone, …) take capacity too.
  // (capped at 3 s so a slow Google response can never hold up a booking transaction)
  const external = loc ? await Promise.race([externalBusy(loc, date), new Promise<[]>((r) => setTimeout(() => r([]), 3000))]) : [];

  const open = tmin(rules.openTime);
  const close = tmin(rules.closeTime);
  const step = Math.max(10, rules.slotMinutes);
  const dur = Math.max(step, opts.durationMin ?? step);
  // "30 mins gap after every treatment": every appointment, existing and new,
  // keeps the room and the practitioner for its own length plus this gap.
  const gapRaw = Number(cfg.gapAfterMinutes);
  const gap = Number.isFinite(gapRaw) ? Math.min(240, Math.max(0, Math.round(gapRaw))) : 30;
  // Day rules from Settings → Booking: lunch break, and how late a long or any treatment may start.
  const hm = (v: unknown) => (typeof v === "string" && /^\d{2}:\d{2}$/.test(v.trim()) ? tmin(v.trim()) : null);
  const lunchFrom = hm(cfg.lunchStart);
  const lunchTo = hm(cfg.lunchEnd);
  const longLast = hm(cfg.longLastStart);
  const anyLast = hm(cfg.lastStart);
  const shortMax = Math.max(0, Number(cfg.shortMaxMinutes) || 30);
  const minStart = date === now.date && !opts.ignoreWindow ? now.minutes + cfg.minNoticeHours * 60 : -1;
  const here = existing.filter((b) => b.locationId === locationId);
  const wd = String(weekdayOf(date));
  const roster = doctors
    .map((d) => {
      const own = ((d.weekHours as WeekHours | null) ?? {})[wd];
      const hours = own === null ? null : { from: own ? tmin(own.open) : open, to: own ? tmin(own.close) : close };
      const busy = [
        ...existing.filter((b) => b.practitionerId === d.id).map((b) => ({ from: tmin(b.time), to: tmin(b.time) + b.durationMin + gap, appt: true })),
        ...blocked.filter((b) => b.teamMemberId === d.id).map((b) => ({ from: b.startTime ? tmin(b.startTime) : 0, to: b.endTime ? tmin(b.endTime) : 1440, appt: false })),
      ];
      return { id: d.id, hours, busy };
    })
    .sort((a, b) => a.busy.length - b.busy.length || a.id - b.id);

  const slots: Slot[] = [];
  for (let t = open; t + dur <= close; t += step) {
    const end = t + dur;
    // Never offered: running into lunch, or starting too late for its length.
    if (lunchFrom != null && lunchTo != null && lunchTo > lunchFrom && t < lunchTo && end > lunchFrom) continue;
    if (anyLast != null && t > anyLast) continue;
    if (longLast != null && dur > shortMax && t > longLast) continue;
    // The new appointment needs its gap too before anyone else's starts (not
    // before closing time: the gap is between treatments, not at day's end).
    const held = end + gap;
    const isBlocked = clinicBlocks.some((b) => b.startTime && b.endTime && tmin(b.startTime) < end && tmin(b.endTime) > t);
    const overlapping =
      here.filter((b) => tmin(b.time) < held && tmin(b.time) + b.durationMin + gap > t).length +
      external.filter((x) => x.start < held && x.end + gap > t).length;
    const remaining = Math.max(0, rules.capacity - overlapping);
    const free = roster
      .filter((d) => d.hours && d.hours.from <= t && d.hours.to >= end && !d.busy.some((x) => x.from < (x.appt ? held : end) && x.to > t))
      .map((d) => d.id);
    let reason: Slot["reason"];
    if (isBlocked) reason = "blocked";
    else if (date === now.date && !opts.ignoreWindow && t <= now.minutes) reason = "past";
    else if (t < minStart) reason = "notice";
    else if (remaining <= 0) reason = "full";
    else if (needsDoctor && !free.length) reason = "doctor";
    slots.push({ time: mtime(t), available: !reason, remaining: reason ? 0 : remaining, reason, doctorIds: reason ? [] : free });
  }
  return { open: true, slots };
}

/** Throws BookingError if the slot can't take one more booking. Run inside the booking transaction. */
export async function assertSlotAvailable(client: Tx, opts: SlotQuery & { time: string; durationMin: number }): Promise<Slot> {
  const { open, slots, closedReason } = await computeSlots(client, opts);
  if (!open) throw new BookingError(closedReason || "Clinic is closed on this date");
  const s = slots.find((x) => x.time === opts.time);
  if (!s) throw new BookingError("Selected time is outside working hours");
  if (!s.available) {
    const msg = {
      full: "This time slot is fully booked. Please choose another.",
      blocked: "This time is blocked.",
      past: "This time has already passed.",
      notice: "This time is too soon to book.",
      doctor: "The practitioner is not free at this time. Please choose another time.",
    };
    throw new BookingError(msg[s.reason ?? "full"]);
  }
  return s;
}

/* ───────── 24-hour rule ───────── */

/** The real moment a London wall-clock date and time refers to (handles GMT / BST). */
export function sessionStart(date: string, time: string): number {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(guess))
      .map((x) => [x.type, x.value]),
  );
  return guess - (Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - guess);
}
export const hoursUntil = (date: string, time: string) => (sessionStart(date, time) - Date.now()) / 3_600_000;
/** Session statuses that are still to happen (can be moved or cancelled). */
export const SCHEDULED: BookingStatus[] = ["PENDING", "CONFIRMED", "RESCHEDULED"];

/**
 * For every transaction that locks a row and then decides something from what it reads.
 * TiDB's default isolation keeps showing the data from before the lock was granted, so two people could
 * take the same slot; READ COMMITTED shows the latest. Prisma's updateMany is not enough as a guard
 * either: with relationMode "prisma" it reads the ids first and updates them in a second step.
 */
export const LOCKED_TX = { isolationLevel: "ReadCommitted", timeout: 30_000, maxWait: 10_000 } as const;

/** Serialise bookings per location (TiDB pessimistic lock) to prevent over-booking. */
export async function lockLocation(tx: Prisma.TransactionClient, locationId: number) {
  await tx.$queryRaw`SELECT id FROM Location WHERE id = ${locationId} FOR UPDATE`;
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

/** TiDB uses binary (case-sensitive) collation by default: search a few case variants. */
export function caseVariants(q: string) {
  const t = q.trim();
  const title = t.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  return Array.from(new Set([t, t.toLowerCase(), t.toUpperCase(), title]));
}
