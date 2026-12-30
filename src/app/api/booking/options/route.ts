import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { londonNow } from "@/lib/booking";
import { stripeReady } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export async function GET() {
  const [allLocations, services, team, cfg, packages] = await Promise.all([
    db.location.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, slug: true, name: true, shortName: true, address: true, hoursText: true, landline: true, mobile: true, bookingEnabled: true, bookingNote: true },
    }),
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
    db.packagePlan.findMany({
      where: { isActive: true, service: { isActive: true, isBookable: true } },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, name: true, includes: true, description: true, serviceId: true, sessions: true, validityMonths: true, regularPrice: true, price: true, persons: true, service: { select: { durationMin: true } } },
    }),
  ]);
  // A branch switched off for online booking leaves the form; its note (if any) still shows.
  const locations = allLocations.filter((l) => l.bookingEnabled).map((l) => ({ id: l.id, slug: l.slug, name: l.name, shortName: l.shortName, address: l.address, hoursText: l.hoursText, landline: l.landline, mobile: l.mobile, bookingNote: l.bookingNote }));
  const closedNotes = allLocations.filter((l) => !l.bookingEnabled).map((l) => ({ name: l.name, note: l.bookingNote || "Not taking online bookings at the moment." }));
  return NextResponse.json({
    enabled: cfg.enabled,
    payOnline: stripeReady(),
    locations,
    doctors: team,
    services: services.map((s) => ({ ...s, price: Number(s.price) })),
    packages: packages.map(({ service, ...p }) => ({ ...p, durationMin: service.durationMin, price: Number(p.price), regularPrice: p.regularPrice == null ? null : Number(p.regularPrice) })),
    notice: cfg.notice || "",
    closedNotes,
    settings: { advanceDays: cfg.advanceDays, requireEmail: cfg.requireEmail, maxSessions: cfg.maxSessions, intro: cfg.intro, cancellationPolicy: cfg.cancellationPolicy, successMessage: cfg.successMessage },
    today: londonNow().date,
  });
}
