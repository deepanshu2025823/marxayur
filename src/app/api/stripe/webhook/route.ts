import { after, NextResponse } from "next/server";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { stripe, stripeReady } from "@/lib/stripe";
import { fulfilCheckout, releaseExpiredCheckout, syncPaymentStatus } from "@/lib/orders";
import { notifyPaid } from "@/lib/notify";
import { syncBookingToGoogle } from "@/lib/gcal";

export const dynamic = "force-dynamic";

/**
 * Stripe → Developers → Webhooks: add https://<site>/api/stripe/webhook/ with the events
 * checkout.session.completed, checkout.session.expired, refund.created, refund.updated and refund.failed.
 * A non-2xx answer makes Stripe send the event again, so real failures are left to throw.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripeReady() || !secret) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), req.headers.get("stripe-signature") || "", secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  switch (event.type) {
    case "checkout.session.completed": {
      const r = await fulfilCheckout(event.data.object.id);
      if (r?.first)
        after(async () => {
          await syncBookingToGoogle(r.bookingId);
          await notifyPaid(r.bookingId);
        });
      break;
    }
    case "checkout.session.expired": {
      const o = await db.bookingOrder.findUnique({ where: { stripeSessionId: event.data.object.id }, select: { id: true } });
      if (o) await releaseExpiredCheckout(o.id);
      break;
    }
    case "refund.created":
    case "refund.updated":
    case "refund.failed":
      await recordRefund(event.data.object);
      break;
  }
  return NextResponse.json({ received: true });
}

/** Keeps refunds in step with Stripe: ones made in its dashboard, and ones that fail later. */
async function recordRefund(r: Stripe.Refund) {
  const row = await db.payment.findUnique({ where: { externalId: r.id } });
  const failed = r.status === "failed" || r.status === "canceled";
  if (row) {
    if (!failed || row.status === "FAILED") return;
    await db.payment.update({ where: { id: row.id }, data: { status: "FAILED", note: `${row.note ?? "Refund"} · failed at Stripe: pay this refund another way` } });
    await syncPaymentStatus(row.bookingId);
    return;
  }
  // Refunds started here carry maKey and are saved by the code that made them.
  if (failed || r.metadata?.maKey) return;
  const pi = typeof r.payment_intent === "string" ? r.payment_intent : r.payment_intent?.id;
  const o = pi ? await db.bookingOrder.findFirst({ where: { stripePaymentId: pi }, include: { bookings: { orderBy: { id: "asc" }, take: 1, select: { id: true } } } }) : null;
  const bookingId = o?.bookings[0]?.id;
  if (!bookingId) return;
  await db.payment.upsert({
    where: { externalId: r.id },
    update: {},
    create: { bookingId, amount: r.amount / 100, method: "Online", status: "REFUNDED", transactionId: r.id, externalId: r.id, note: "Refunded in the Stripe dashboard" },
  });
  await syncPaymentStatus(bookingId);
}
