import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { computeSlots } from "@/lib/booking";
import { can, getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const locationId = Number(u.searchParams.get("location"));
  const date = u.searchParams.get("date") || "";
  const serviceId = Number(u.searchParams.get("service"));
  const exclude = Number(u.searchParams.get("exclude")) || undefined;
  if (!locationId) return NextResponse.json({ error: "location required" }, { status: 400 });
  let durationMin: number | undefined;
  if (serviceId) durationMin = (await db.service.findUnique({ where: { id: serviceId }, select: { durationMin: true } }))?.durationMin;
  let excludeBookingId: number | undefined;
  if (exclude) {
    const user = await getCurrentUser();
    if (can(user, "bookings.reschedule")) {
      excludeBookingId = exclude;
      const b = await db.booking.findUnique({ where: { id: exclude }, select: { durationMin: true } });
      durationMin = durationMin ?? b?.durationMin;
    }
  }
  const result = await computeSlots(db, { locationId, date, durationMin, excludeBookingId });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
