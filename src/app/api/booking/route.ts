import { after, NextResponse } from "next/server";
import { ZodError } from "zod";
import { BookingError } from "@/lib/booking";
import { createOrder, expireHolds, startCheckout } from "@/lib/orders";
import { grantCustomer } from "@/lib/customer-auth";
import { notifyBooking, notifyPaid } from "@/lib/notify";
import { syncBookingToGoogle } from "@/lib/gcal";
import { clientIp, throttle } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { audit } from "@/lib/audit";
import { publicUrl } from "@/lib/http";
import { db } from "@/lib/db";
import { recordConsent } from "@/lib/consent-server";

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
  if (body.agree !== true) return NextResponse.json({ error: "Please accept the terms to continue.", fieldErrors: { agree: "Please accept the terms to continue" } }, { status: 422 });
  // Health details need their own explicit consent (UK GDPR Art. 9), separate from the terms.
  const hasNotes = typeof body.notes === "string" && body.notes.trim().length > 0;
  if (hasNotes && body.healthConsent !== true)
    return NextResponse.json({ error: "Please tick the health information consent, or leave the notes empty.", fieldErrors: { healthConsent: "Please tick this box to send us your notes" } }, { status: 422 });
  try {
    const res = await createOrder(body, { source: "website", idempotencyKey: typeof body.idempotencyKey === "string" ? body.idempotencyKey.slice(0, 80) : null });
    const { bookingId, orderId } = res;
    if (!res.duplicate) {
      after(() => audit(null, "booking.create", "booking", bookingId, `Website booking ${res.reference}`));
      const bk = await db.booking.findUnique({ where: { id: bookingId }, select: { customerId: true, customer: { select: { email: true } } } });
      await recordConsent(hasNotes ? ["terms", "health"] : ["terms"], { bookingId, customerId: bk?.customerId, email: typeof body.email === "string" ? body.email : bk?.customer.email });
    }
    after(async () => {
      for (const id of await expireHolds()) {
        await syncBookingToGoogle(id);
        await notifyPaid(id);
      }
    });
    if (res.payOnline) return NextResponse.json({ ok: true, reference: res.reference, status: res.status, paymentUrl: await startCheckout(orderId, publicUrl(req, "/").origin) });
    if (!res.duplicate) {
      // Only the browser that made the booking gets direct access to it.
      await grantCustomer({ order: orderId });
      // Emails and the Google Calendar entry go out after the response, so the customer isn't kept waiting.
      after(async () => {
        await syncBookingToGoogle(bookingId);
        if (res.status === "CONFIRMED") await notifyPaid(bookingId);
        else await notifyBooking(bookingId, "booking.received");
      });
    }
    return NextResponse.json({ ok: true, reference: res.reference, status: res.status });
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
