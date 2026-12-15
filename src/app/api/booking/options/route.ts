import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { londonNow } from "@/lib/booking";

export const dynamic = "force-dynamic";

export async function GET() {
  const [locations, services, cfg] = await Promise.all([
    db.location.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { id: true, slug: true, name: true, shortName: true, address: true, hoursText: true, landline: true, mobile: true } }),
    db.service.findMany({
      where: { isActive: true, isBookable: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, slug: true, name: true, subtitle: true, shortDesc: true, category: true, durationMin: true, durationLabel: true, price: true, priceLabel: true, image: true, imageAlt: true },
    }),
    getSetting("booking"),
  ]);
  return NextResponse.json({
    enabled: cfg.enabled,
    locations,
    services: services.map((s) => ({ ...s, price: s.price != null ? Number(s.price) : null })),
    settings: { advanceDays: cfg.advanceDays, requireEmail: cfg.requireEmail, intro: cfg.intro, cancellationPolicy: cfg.cancellationPolicy, successMessage: cfg.successMessage },
    today: londonNow().date,
  });
}
