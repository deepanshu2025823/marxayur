import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Keep-alive while staff are actively typing or clicking: the proxy refreshes the "last seen" time on this request. */
export async function GET() {
  const user = await getCurrentUser();
  return user ? new NextResponse(null, { status: 204 }) : NextResponse.json({ error: "Signed out" }, { status: 401 });
}
