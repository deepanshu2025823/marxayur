import { NextResponse } from "next/server";
import { assertPermission, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { toCsv } from "@/components/admin/cms/server";

export async function GET(req: Request) {
  try {
    const user = await assertPermission("enquiries.export");
    const sp = new URL(req.url).searchParams;
    const q = sp.get("q") || "";
    const status = sp.get("status") || "";
    const rows = await db.enquiry.findMany({
      where: { ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }, { phone: { contains: q } }] } : {}), ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
    });
    await audit(user, "enquiry.export", "enquiry", null, `Exported ${rows.length} enquiries`);
    return new NextResponse(toCsv(rows, ["id", "createdAt", "name", "email", "phone", "subject", "message", "source", "status"]), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="enquiries-${new Date().toISOString().slice(0, 10)}.csv"` },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status: e instanceof AuthError ? e.status : 500 });
  }
}
