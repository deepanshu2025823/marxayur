import { NextResponse } from "next/server";
import { assertPermission, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { csvResponse } from "@/lib/booking";
import { paymentWhere } from "../query";
import { paymentScope } from "@/lib/rbac-admin";

export async function GET(req: Request) {
  try {
    const user = await assertPermission("payments.export");
    const sp = Object.fromEntries(new URL(req.url).searchParams);
    const rows = await db.payment.findMany({ where: { AND: [paymentWhere(sp), paymentScope(user)] }, include: { booking: { include: { customer: true } } }, orderBy: { paidAt: "desc" }, take: 50000 });
    await audit(user, "payment.export", "payment", null, `Exported ${rows.length} payments`, null, sp);
    return csvResponse(`payments-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["Paid at", "Booking", "Customer", "Service", "Amount", "Method", "Status", "Transaction ID", "Note"],
      ...rows.map((p) => [p.paidAt, p.booking.reference, p.booking.customer.name, p.booking.serviceName, Number(p.amount).toFixed(2), p.method, p.status, p.transactionId, p.note]),
    ]);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Export failed" }, { status: e instanceof AuthError ? e.status : 500 });
  }
}
