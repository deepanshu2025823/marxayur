import { NextResponse } from "next/server";
import { assertPermission, AuthError } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { csvResponse } from "@/lib/booking";
import { buildReport, reportParams } from "../data";
import { userBranch } from "@/lib/rbac-admin";

export async function GET(req: Request) {
  try {
    const user = await assertPermission("reports.export");
    const sp = Object.fromEntries(new URL(req.url).searchParams);
    const p = reportParams(sp);
  const branch = userBranch(user);
  if (branch) p.location = String(branch); // branch admins only see their clinic
    const r = await buildReport(p);
    const type = sp.type || "summary";
    const g = (title: string, rows: { key: string; count: number; value: number; completed: number; cancelled: number }[]) => [
      [title, "Bookings", "Completed", "Cancelled", "Booked value (GBP)"],
      ...rows.map((x) => [x.key, x.count, x.completed, x.cancelled, x.value.toFixed(2)]),
      [],
    ];
    const rows =
      type === "customers"
        ? [["Customer", "Mobile", "Bookings in period"], ...r.customers.top.map((c) => [c.name, c.mobile, c.bookings])]
        : [
            ["Report period", `${p.from} to ${p.to}`],
            ["Total bookings", r.total],
            ["Booked value (GBP)", r.bookedValue.toFixed(2)],
            ["Payments received (GBP)", r.received.toFixed(2)],
            ["Refunded (GBP)", r.refunded.toFixed(2)],
            ["Unique customers", r.customers.unique],
            ["New customers", r.customers.newInPeriod],
            ["Repeat customers (in period)", r.customers.repeatInPeriod],
            [],
            ...g("Status", r.byStatus),
            ...g("Service", r.byService),
            ...g("Doctor / staff", r.byDoctor),
            ...g("Clinic", r.byLocation),
            ...g("Payment status", r.byPaymentStatus),
            ["Payment method", "Amount (GBP)"],
            ...r.payByMethod.map((x) => [x.key, x.amount.toFixed(2)]),
          ];
    await audit(user, "report.export", "report", null, `Exported ${type} report ${p.from}–${p.to}`);
    return csvResponse(`report-${type}-${p.from}-to-${p.to}.csv`, rows);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Export failed" }, { status: e instanceof AuthError ? e.status : 500 });
  }
}
