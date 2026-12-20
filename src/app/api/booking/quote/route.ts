import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clientIp, throttle } from "@/lib/auth";
import { BookingError, normalizeUkMobile } from "@/lib/booking";
import { quote } from "@/lib/orders";

export const dynamic = "force-dynamic";

/** Checks a promo code and returns the price. The same check runs again when the booking is made. */
export async function POST(req: Request) {
  const ip = (await clientIp()) || "anon";
  if (!throttle(`quote:${ip}`, 40)) return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { serviceId?: number; sessions?: number; promoCode?: string; mobile?: string; email?: string };
  const sessions = Number(b.sessions);
  const s = Number.isInteger(b.serviceId) ? await db.service.findFirst({ where: { id: b.serviceId, isActive: true, isBookable: true }, select: { id: true, price: true } }) : null;
  if (!s || s.price == null || !Number.isInteger(sessions) || sessions < 1 || sessions > 50) return NextResponse.json({ error: "Choose a treatment first." }, { status: 400 });
  try {
    const q = await quote(db, { serviceId: s.id, unit: Number(s.price), sessions, promoCode: String(b.promoCode || "").slice(0, 40), customer: { mobile: normalizeUkMobile(String(b.mobile || "")), email: String(b.email || "").trim().toLowerCase() || null } });
    return NextResponse.json(q, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof BookingError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
