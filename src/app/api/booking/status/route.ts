import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clientIp, throttle } from "@/lib/auth";
import { dateStr, normalizeUkMobile } from "@/lib/booking";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const ip = (await clientIp()) || "anon";
  if (!throttle(`status:${ip}`, 20)) return NextResponse.json({ error: "Too many lookups. Please try again later." }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as { reference?: string; mobile?: string };
  const reference = String(body.reference || "").trim().toUpperCase();
  const mobile = normalizeUkMobile(String(body.mobile || ""));
  if (!reference || !mobile) return NextResponse.json({ error: "Enter your booking reference and mobile number." }, { status: 400 });
  const b = await db.booking.findUnique({ where: { reference }, include: { customer: true, location: true } });
  if (!b || b.customer.mobile !== mobile) return NextResponse.json({ error: "No booking found with those details." }, { status: 404 });
  return NextResponse.json({
    reference: b.reference,
    status: b.status,
    paymentStatus: b.paymentStatus,
    name: b.customer.name,
    service: b.serviceName,
    date: dateStr(b.date),
    time: b.time,
    durationMin: b.durationMin,
    price: b.price != null ? Number(b.price) : null,
    location: { name: b.location.name, address: b.location.address, phone: b.location.landline || b.location.mobile },
    createdAt: b.createdAt,
  });
}
