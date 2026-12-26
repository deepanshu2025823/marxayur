import { NextResponse } from "next/server";
import { assertPermission, AuthError, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { csvResponse, dateStr } from "@/lib/booking";
import { bookingWhere } from "../query";
import { decrypt } from "@/lib/crypto";

export async function GET(req: Request) {
  try {
    const user = await assertPermission("bookings.export");
    const sp = Object.fromEntries(new URL(req.url).searchParams);
    const rows = await db.booking.findMany({
      where: bookingWhere(user, sp),
      include: { customer: true, location: true, order: { select: { contactEmail: true } }, practitioner: { select: { name: true } } },
      orderBy: [{ date: "desc" }, { time: "desc" }],
      take: 20000,
    });
    const showPay = can(user, "bookings.view_payment") || can(user, "payments.view");
    const showNotes = can(user, "bookings.view_notes");
    const head = ["Reference", "Date", "Time", "Status", "Customer", "Mobile", "Email", "Service", "Duration (min)", "Clinic", "Doctor", "Source", "Created"];
    if (showPay) head.push("Price", "Payment status");
    if (showNotes) head.push("Customer notes");
    await audit(user, "booking.export", "booking", null, `Exported ${rows.length} bookings`, null, sp);
    return csvResponse(`bookings-${new Date().toISOString().slice(0, 10)}.csv`, [
      head,
      ...rows.map((b) => {
        const r: (string | number | null)[] = [b.reference, dateStr(b.date), b.time, b.status, b.customer.name, b.customer.mobile, b.order?.contactEmail || b.customer.email, b.serviceName, b.durationMin, b.location.name, b.practitioner?.name ?? "", b.source, b.createdAt.toISOString()];
        if (showPay) r.push(b.price != null ? Number(b.price).toFixed(2) : "", b.paymentStatus);
        if (showNotes) r.push(decrypt(b.customerNotes));
        return r;
      }),
    ]);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Export failed" }, { status: e instanceof AuthError ? e.status : 500 });
  }
}
