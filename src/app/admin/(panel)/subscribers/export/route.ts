import { NextResponse } from "next/server";
import { assertPermission, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { toCsv } from "@/components/admin/cms/server";

export async function GET() {
  try {
    const user = await assertPermission("subscribers.export");
    const rows = await db.subscriber.findMany({ orderBy: { createdAt: "desc" } });
    await audit(user, "subscriber.export", "subscriber", null, `Exported ${rows.length} subscribers`);
    return new NextResponse(toCsv(rows, ["id", "email", "isActive", "createdAt"]), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="subscribers-${new Date().toISOString().slice(0, 10)}.csv"` },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status: e instanceof AuthError ? e.status : 500 });
  }
}
