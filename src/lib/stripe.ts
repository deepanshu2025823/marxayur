import "server-only";
import Stripe from "stripe";

/*
 * Stripe – set STRIPE_SECRET_KEY (and STRIPE_WEBHOOK_SECRET for the webhook at /api/stripe/webhook/)
 * in the server environment. Until the key is set, customers book online and pay at the clinic.
 */
let client: Stripe | null = null;

export const stripeReady = () => !!process.env.STRIPE_SECRET_KEY;

export function stripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Online payments are not set up yet (STRIPE_SECRET_KEY is missing).");
  // STRIPE_API_BASE is only for automated tests against a local stand-in, e.g. http://127.0.0.1:12111
  const base = process.env.STRIPE_API_BASE ? new URL(process.env.STRIPE_API_BASE) : null;
  return (client ??= new Stripe(key, {
    timeout: 20_000,
    maxNetworkRetries: 2,
    ...(base ? { host: base.hostname, port: base.port, protocol: base.protocol.replace(":", "") as "http" | "https" } : {}),
  }));
}

export const pence = (v: unknown) => Math.round(Number(v ?? 0) * 100);
