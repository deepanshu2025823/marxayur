import "server-only";
import { randomBytes, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { can, loadSessionUser, type SessionUser } from "./auth";
import { bookingScope, userBranch } from "./rbac-admin";
import { addDays, dateStr, londonNow, occupying, toDbDate } from "./booking";
import { eventTimes, fold, text, utc } from "./ics";

/**
 * Our own calendar sync (no Google account or API needed).
 *
 * Every staff user can create a private feed link in My profile. Google Calendar, Apple Calendar
 * or Outlook subscribe to it once ("From URL"), and from then on the bookings that user is allowed
 * to see appear in that calendar by themselves: Super Admins and Admins every clinic, branch staff
 * their own clinic, doctors only their own appointments. The link is a secret: resetting it in
 * My profile stops the old one at once, and a deactivated user's link stops working too.
 */

/** Link token: "<userId>-<secret key>". */
export const feedToken = (userId: number, key: string) => `${userId}-${key}`;
export const newFeedKey = () => randomBytes(24).toString("hex");

function sameText(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The user a feed link belongs to, or null when the link is wrong, reset or the user can't see bookings. */
export async function userForFeed(token: string): Promise<SessionUser | null> {
  const m = /^(\d{1,10})-([a-f0-9]{48})$/.exec(token);
  if (!m) return null;
  const row = await db.user.findUnique({ where: { id: Number(m[1]) }, select: { calendarFeedKey: true } });
  if (!row?.calendarFeedKey || !sameText(row.calendarFeedKey, m[2]!)) return null;
  const loaded = await loadSessionUser(Number(m[1]));
  if (!loaded) return null;
  const u = loaded.user;
  if (!can(u, "calendar.view") && !can(u, "bookings.view") && !can(u, "bookings.view_own")) return null;
  return u;
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  RESCHEDULED: "Rescheduled",
  COMPLETED: "Completed",
};

/** iCalendar text with the user's bookings from 60 days ago to a year ahead. */
export async function buildFeed(user: SessionUser, opts: { clinicId?: number | null; base: string }) {
  const today = londonNow().date;
  let scope: Prisma.BookingWhereInput;
  try {
    scope = bookingScope(user);
  } catch {
    return null;
  }
  // A Super Admin / Admin can ask for one clinic's calendar; branch staff are already limited to theirs.
  const clinic = opts.clinicId && userBranch(user) == null ? opts.clinicId : null;
  const [rows, clinicRow] = await Promise.all([
    db.booking.findMany({
      where: {
        AND: [
          scope,
          occupying(),
          clinic ? { locationId: clinic } : {},
          { date: { gte: toDbDate(addDays(today, -60)), lte: toDbDate(addDays(today, 365)) } },
        ],
      },
      orderBy: [{ date: "asc" }, { time: "asc" }],
      take: 5000,
      select: {
        id: true,
        reference: true,
        serviceName: true,
        date: true,
        time: true,
        durationMin: true,
        status: true,
        sessionNo: true,
        updatedAt: true,
        customer: { select: { name: true } },
        location: { select: { name: true, address: true } },
        practitioner: { select: { name: true } },
        doctor: { select: { name: true } },
        order: { select: { sessionsPaid: true, sessionsFree: true, packageName: true } },
      },
    }),
    clinic ? db.location.findUnique({ where: { id: clinic }, select: { name: true } }) : null,
  ]);
  const branch = userBranch(user);
  const branchName = branch && branch > 0 ? (await db.location.findUnique({ where: { id: branch }, select: { name: true } }))?.name : null;
  const ownOnly = !can(user, "bookings.view");
  const calName = ownOnly
    ? `Marx Ayur – ${user.name}`
    : clinicRow
      ? `Marx Ayur – ${clinicRow.name}`
      : branchName
        ? `Marx Ayur – ${branchName}`
        : "Marx Ayur – All clinics";

  const now = utc(Date.now());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "PRODID:-//Marx Ayur//Booking feed//EN",
    "VERSION:2.0",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${text(calName)}`,
    "X-WR-TIMEZONE:Europe/London",
    "REFRESH-INTERVAL;VALUE=DURATION:PT15M",
    "X-PUBLISHED-TTL:PT15M",
  ];
  for (const b of rows) {
    const date = dateStr(b.date);
    const { start, end } = eventTimes({ date, time: b.time, durationMin: b.durationMin });
    const doctor = b.practitioner?.name ?? b.doctor?.name ?? null;
    const pending = b.status === "PENDING" ? "[Pending] " : "";
    const total = b.order ? b.order.sessionsPaid + b.order.sessionsFree : 1;
    const pkg = total > 1 ? ` · session ${b.sessionNo} of ${total}${b.order?.packageName ? ` (${b.order.packageName})` : ""}` : "";
    const desc = [
      `Treatment: ${b.serviceName} (${b.durationMin} min)${pkg}`,
      `Client: ${b.customer.name}`,
      doctor ? `Doctor: ${doctor}` : null,
      `Clinic: ${b.location.name}`,
      `Status: ${STATUS_LABEL[b.status] ?? b.status}`,
      `Reference: ${b.reference}`,
      `Open in admin: ${opts.base}/admin/bookings/${b.id}/`,
    ]
      .filter(Boolean)
      .join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:feed-booking-${b.id}@marxayur.com`,
      `DTSTAMP:${now}`,
      `LAST-MODIFIED:${utc(b.updatedAt.getTime())}`,
      `DTSTART:${utc(start)}`,
      `DTEND:${utc(end)}`,
      `SUMMARY:${text(`${pending}${b.serviceName} – ${b.customer.name}${doctor && !ownOnly ? ` · ${doctor}` : ""}`)}`,
      `LOCATION:${text(`${b.location.name}, ${b.location.address}`)}`,
      `DESCRIPTION:${text(desc)}`,
      `URL:${opts.base}/admin/bookings/${b.id}/`,
      `STATUS:${b.status === "PENDING" ? "TENTATIVE" : "CONFIRMED"}`,
      "TRANSP:OPAQUE",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return { name: calName, ics: lines.map(fold).join("\r\n") + "\r\n" };
}
