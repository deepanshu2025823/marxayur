import { NextResponse } from "next/server";
import { assertPermission, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { csvResponse } from "@/lib/booking";
import { customerWhere } from "../query";
import { decrypt } from "@/lib/crypto";

export async function GET(req: Request) {
  try {
    const user = await assertPermission("customers.export");
    const q = new URL(req.url).searchParams.get("q") ?? "";
    const rows = await db.customer.findMany({ where: { AND: [customerWhere(q), { restrictedAt: null }] }, // erasure requested: never exported
      include: { _count: { select: { bookings: true } } }, orderBy: { createdAt: "desc" }, take: 50000 });
    await audit(user, "customer.export", "customer", null, `Exported ${rows.length} customers`);
    return csvResponse(`customers-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["ID", "Name", "Mobile", "Email", "Bookings", "Notes", "Created"],
      ...rows.map((c) => [c.id, c.name, c.mobile, c.email, c._count.bookings, decrypt(c.notes), c.createdAt]),
    ]);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Export failed" }, { status: e instanceof AuthError ? e.status : 500 });
  }
}
