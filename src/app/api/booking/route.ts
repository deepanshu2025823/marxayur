import { after, NextResponse } from "next/server";
import { ZodError } from "zod";
import { BookingError, createBooking } from "@/lib/booking";
import { notifyBooking } from "@/lib/notify";
import { syncBookingToGoogle } from "@/lib/gcal";
import { clientIp, throttle } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const ip = (await clientIp()) || "anon";
  if (!throttle(`book:${ip}`, 10)) return NextResponse.json({ error: "Too many booking attempts. Please try again later or call us." }, { status: 429 });
  const cfg = await getSetting("booking");
  if (!cfg.enabled) return NextResponse.json({ error: "Online booking is currently unavailable. Please call us." }, { status: 503 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (body.website) return NextResponse.json({ ok: true, reference: "MA-000000" }); // honeypot
  try {
    const res = await createBooking(body, { source: "website", idempotencyKey: typeof body.idempotencyKey === "string" ? body.idempotencyKey.slice(0, 80) : null });
    if (!res.duplicate && res.id) {
      await audit(null, "booking.create", "booking", res.id, `Website booking ${res.reference}`);
      const id = res.id;
      // Emails and the Google Calendar entry go out after the response, so the customer isn't kept waiting.
      after(async () => {
        await syncBookingToGoogle(id);
        await notifyBooking(id, "booking.received");
        if (res.status === "CONFIRMED") await notifyBooking(id, "booking.confirmed");
      });
    }
    return NextResponse.json({ ok: true, reference: res.reference, status: res.status ?? null });
  } catch (e) {
    if (e instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const i of e.issues) fieldErrors[i.path.join(".")] = i.message;
      return NextResponse.json({ error: e.issues[0]?.message || "Please check your details", fieldErrors }, { status: 422 });
    }
    if (e instanceof BookingError) return NextResponse.json({ error: e.message }, { status: 409 });
    console.error("booking create failed", e);
    return NextResponse.json({ error: "We couldn't complete your booking. Please try again or call us." }, { status: 500 });
  }
}
