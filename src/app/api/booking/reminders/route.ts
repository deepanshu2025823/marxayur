import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { addDays, londonNow, tmin, toDbDate } from "@/lib/booking";
import { notifyBooking } from "@/lib/notify";

export const dynamic = "force-dynamic";

/** Call hourly from a scheduler: GET /api/booking/reminders/ with header Authorization: Bearer $CRON_SECRET */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const s = await getSetting("notifications");
  const now = londonNow();
  const horizonMin = now.minutes + s.reminderHoursBefore * 60;
  const lastDate = addDays(now.date, Math.ceil(horizonMin / 1440));
  const candidates = await db.booking.findMany({
    where: { status: { in: ["CONFIRMED", "RESCHEDULED"] }, date: { gte: toDbDate(now.date), lte: toDbDate(lastDate) }, notifications: { none: { event: "booking.reminder" } } },
    select: { id: true, date: true, time: true },
  });
  let sent = 0;
  for (const b of candidates) {
    const dayOffset = Math.round((b.date.getTime() - toDbDate(now.date).getTime()) / 86400000);
    const startsIn = dayOffset * 1440 + tmin(b.time) - now.minutes;
    if (startsIn > 0 && startsIn <= s.reminderHoursBefore * 60) {
      await notifyBooking(b.id, "booking.reminder");
      sent++;
    }
  }
  return NextResponse.json({ ok: true, checked: candidates.length, sent });
}
