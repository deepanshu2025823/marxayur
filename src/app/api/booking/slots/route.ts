import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { computeSlots, isGender } from "@/lib/booking";
import { can, getCurrentUser } from "@/lib/auth";
import { ownBooking } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const locationId = Number(q.get("location"));
  const serviceId = Number(q.get("service"));
  const exclude = Number(q.get("exclude")) || undefined;
  const practitionerId = Number(q.get("doctor")) || null;
  const g = q.get("gender");
  if (!locationId) return NextResponse.json({ error: "location required" }, { status: 400 });
  let durationMin: number | undefined;
  if (serviceId) durationMin = (await db.service.findUnique({ where: { id: serviceId }, select: { durationMin: true } }))?.durationMin;
  // When moving a booking, its own current slot doesn't count as taken.
  let excludeBookingId: number | undefined;
  if (exclude && (can(await getCurrentUser(), "bookings.reschedule") || (await ownBooking(exclude)))) {
    excludeBookingId = exclude;
    durationMin = (await db.booking.findUnique({ where: { id: exclude }, select: { durationMin: true } }))?.durationMin ?? durationMin;
  }
  const result = await computeSlots(db, { locationId, date: q.get("date") || "", durationMin, excludeBookingId, practitionerId, gender: isGender(g) ? g : null });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
