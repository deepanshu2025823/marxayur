import crypto from "node:crypto";
import { db } from "@/lib/db";
import { redirectTo } from "@/lib/http";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** "Pay now" link for a checkout the customer left: goes back to the same Stripe page while the slot is held. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const token = q.get("t") || "";
  const o = await db.bookingOrder.findUnique({ where: { reference: (q.get("order") || "").toUpperCase() } });
  const ok = !!o && token.length === o.accessToken.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(o.accessToken));
  if (!ok || o.status !== "PENDING_PAYMENT" || !o.checkoutUrl) return redirectTo(req, "/book/?payment=expired");
  return NextResponse.redirect(o.checkoutUrl, { status: 303 });
}
