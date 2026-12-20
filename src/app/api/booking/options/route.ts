import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { londonNow } from "@/lib/booking";
import { stripeReady } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export async function GET() {
  const [locations, services, team, cfg] = await Promise.all([
    db.location.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { id: true, slug: true, name: true, shortName: true, address: true, hoursText: true, landline: true, mobile: true } }),
    // Every treatment offered online has a name and a price; those without a price stay off this list.
    db.service.findMany({
      where: { isActive: true, isBookable: true, price: { not: null } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, slug: true, name: true, subtitle: true, shortDesc: true, category: true, durationMin: true, durationLabel: true, price: true, image: true, imageAlt: true },
    }),
    db.teamMember.findMany({
      where: { isActive: true, isBookable: true, gender: { not: null }, locationId: { not: null } },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, name: true, role: true, photo: true, experience: true, gender: true, locationId: true },
    }),
    getSetting("booking"),
  ]);
  return NextResponse.json({
    enabled: cfg.enabled,
    payOnline: stripeReady(),
    locations,
    doctors: team,
    services: services.map((s) => ({ ...s, price: Number(s.price) })),
    settings: { advanceDays: cfg.advanceDays, requireEmail: cfg.requireEmail, maxSessions: cfg.maxSessions, intro: cfg.intro, cancellationPolicy: cfg.cancellationPolicy, successMessage: cfg.successMessage },
    today: londonNow().date,
  });
}
