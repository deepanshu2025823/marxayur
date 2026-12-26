import "server-only";
import { headers } from "next/headers";
import { db } from "./db";
import { clientIp } from "./auth";
import { CONSENT, type ConsentKind } from "./consent";

/** Stores proof of consent: the exact wording, when, and from which IP / browser. */
export async function recordConsent(kinds: ConsentKind[], who: { customerId?: number | null; bookingId?: number | null; email?: string | null }) {
  if (!kinds.length) return;
  try {
    const ip = await clientIp();
    const ua = (await headers()).get("user-agent")?.slice(0, 255) ?? null;
    await db.consentRecord.createMany({
      data: kinds.map((kind) => ({ kind, wording: CONSENT[kind], customerId: who.customerId ?? null, bookingId: who.bookingId ?? null, email: who.email ?? null, ip, userAgent: ua })),
    });
  } catch (e) {
    console.error("consent record failed", e);
  }
}
