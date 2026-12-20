"use server";

import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { isDateStr, tmin, toDbDate } from "@/lib/booking";

const T = /^([01]\d|2[0-3]):[0-5]\d$/;

export const saveHours = guarded("schedule.manage", async (user, f) => {
  const locationId = fd.int(f, "locationId");
  const before = await db.workingHours.findMany({ where: { locationId } });
  const rows = [];
  for (let d = 0; d < 7; d++) {
    const openTime = fd.str(f, `open_${d}`) || "10:00";
    const closeTime = fd.str(f, `close_${d}`) || "20:00";
    const slotMinutes = fd.int(f, `slot_${d}`, 60);
    const capacity = fd.int(f, `cap_${d}`, 1);
    const isOpen = fd.bool(f, `isOpen_${d}`);
    if (!T.test(openTime) || !T.test(closeTime)) return { ok: false, error: "Times must be HH:MM" };
    if (isOpen && tmin(closeTime) <= tmin(openTime)) return { ok: false, error: "Closing time must be after opening time" };
    if (slotMinutes < 10 || slotMinutes > 480) return { ok: false, error: "Slot length must be 10–480 minutes" };
    if (capacity < 1 || capacity > 100) return { ok: false, error: "Capacity must be 1–100" };
    rows.push({ weekday: d, isOpen, openTime, closeTime, slotMinutes, capacity });
  }
  await db.$transaction(
    rows.map((r) =>
      db.workingHours.upsert({ where: { locationId_weekday: { locationId, weekday: r.weekday } }, update: r, create: { ...r, locationId } }),
    ),
  );
  await audit(user, "schedule.hours", "location", locationId, "Working hours updated", before, rows);
  return { ok: true, message: "Working hours saved" };
});

export const addBlock = guarded("schedule.manage", async (user, f) => {
  const date = fd.str(f, "date");
  const dateTo = fd.str(f, "dateTo") || date;
  const startTime = fd.opt(f, "startTime");
  const endTime = fd.opt(f, "endTime");
  // "Who": a clinic, every clinic, or one practitioner (their clinic stays open).
  const teamMemberId = Number(fd.str(f, "who").match(/^doctor:(\d+)$/)?.[1]) || null;
  const doctor = teamMemberId ? await db.teamMember.findUnique({ where: { id: teamMemberId }, select: { name: true, locationId: true } }) : null;
  if (teamMemberId && !doctor) return { ok: false, error: "Doctor not found" };
  const locationId = doctor ? doctor.locationId : Number(fd.str(f, "who").match(/^clinic:(\d+)$/)?.[1]) || null;
  if (!isDateStr(date) || !isDateStr(dateTo) || dateTo < date) return { ok: false, error: "Choose a valid date range" };
  if ((startTime && !endTime) || (!startTime && endTime)) return { ok: false, error: "Enter both start and end time, or neither for a full day" };
  if (startTime && endTime && (!T.test(startTime) || !T.test(endTime) || tmin(endTime) <= tmin(startTime))) return { ok: false, error: "Invalid time range" };
  const days: string[] = [];
  for (let d = date; d <= dateTo && days.length < 366; d = new Date(Date.parse(d + "T00:00:00Z") + 86400000).toISOString().slice(0, 10)) days.push(d);
  await db.blockedSlot.createMany({ data: days.map((d) => ({ date: toDbDate(d), startTime, endTime, locationId, teamMemberId, reason: fd.opt(f, "reason") })) });
  await audit(user, "schedule.block", "blockedSlot", null, `${doctor ? `${doctor.name}: ` : ""}Blocked ${days.length} day(s) from ${date}${startTime ? ` ${startTime}-${endTime}` : ""}`);
  return { ok: true, message: `Blocked ${days.length} day(s)` };
});

export const deleteBlock = guarded("schedule.manage", async (user, f) => {
  const id = fd.int(f, "id");
  const b = await db.blockedSlot.delete({ where: { id } });
  await audit(user, "schedule.unblock", "blockedSlot", id, "Removed blocked time", b, null);
  return { ok: true, message: "Removed" };
});
