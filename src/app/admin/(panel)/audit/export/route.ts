import { NextResponse } from "next/server";
import { assertPermission, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { csvResponse } from "@/lib/booking";
import { auditWhere } from "../query";

export async function GET(req: Request) {
  try {
    const user = await assertPermission("audit.export");
    const sp = Object.fromEntries(new URL(req.url).searchParams);
    const rows = await db.auditLog.findMany({ where: auditWhere(sp), include: { user: { select: { name: true, email: true } } }, orderBy: { createdAt: "desc" }, take: 50000 });
    await audit(user, "audit.export", "auditLog", null, `Exported ${rows.length} audit entries`);
    return csvResponse(`audit-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["Time", "User", "Email", "Action", "Entity", "Entity ID", "Summary", "Before", "After", "IP"],
      ...rows.map((a) => [a.createdAt, a.user?.name, a.user?.email, a.action, a.entity, a.entityId, a.summary, a.before ? JSON.stringify(a.before) : "", a.after ? JSON.stringify(a.after) : "", a.ip]),
    ]);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Export failed" }, { status: e instanceof AuthError ? e.status : 500 });
  }
}
