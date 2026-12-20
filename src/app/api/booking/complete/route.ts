import { after } from "next/server";
import { fulfilCheckout } from "@/lib/orders";
import { grantCustomer } from "@/lib/customer-auth";
import { notifyPaid } from "@/lib/notify";
import { syncBookingToGoogle } from "@/lib/gcal";
import { redirectTo } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Stripe sends the customer here after paying. Confirms the booking even if the webhook is slow. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("session_id") || "";
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return redirectTo(req, "/book/");
  try {
    const r = await fulfilCheckout(id);
    if (!r) return redirectTo(req, "/book/");
    if (!r.paid) return redirectTo(req, `/book/?payment=cancelled&order=${r.order.reference}&t=${r.order.accessToken}`);
    if (r.first)
      after(async () => {
        await syncBookingToGoogle(r.bookingId);
        await notifyPaid(r.bookingId);
      });
    await grantCustomer({ order: r.order.id });
    return redirectTo(req, `/account/?ref=${r.reference}&booked=1`);
  } catch (e) {
    console.error("checkout complete failed", e);
    return redirectTo(req, "/account/?checking=1");
  }
}
