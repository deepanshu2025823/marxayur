"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { slugify } from "@/lib/utils";
import { clearBusyCache, testCalendar } from "@/lib/gcal";
import { moveRow, need, nextSortOrder } from "@/components/admin/cms/server";

const o = (n: number) => z.string().max(n).nullable();
const schema = z.object({
  slug: z.string().min(1).max(120),
  name: z.string().min(1, "Name is required").max(160),
  shortName: z.string().min(1, "Short name is required").max(120),
  address: z.string().min(1, "Address is required").max(500),
  shortAddress: o(255),
  city: o(120),
  postcode: o(20),
  landline: o(40),
  mobile: o(40),
  whatsapp: o(40),
  email: z.string().email("Invalid email").max(191).nullable(),
  hoursText: o(191),
  mapEmbed: z.string().nullable(),
  mapLink: o(500),
  gcalId: o(255),
  gcalIcalUrl: z.string().max(2000).nullable(),
  pageHref: o(255),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  facilities: z.array(z.string()),
  isActive: z.boolean(),
  bookingEnabled: z.boolean(),
  bookingNote: o(500),
  bookingUntil: z.date().nullable(),
});

/** Accept either a full <iframe …src="…"> snippet or a bare URL; store the URL. */
function embedSrc(v: string | null) {
  if (!v) return null;
  const m = v.match(/src=["']([^"']+)["']/i);
  return (m ? m[1] : v).trim();
}

export const saveLocation = guarded(["locations.create", "locations.edit"], async (user, f): Promise<ActionState> => {
  const id = fd.optInt(f, "id");
  need(user, id ? "locations.edit" : "locations.create");
  const name = fd.str(f, "name");
  const data = schema.parse({
    slug: slugify(fd.str(f, "slug") || name).replace(/\//g, "-"),
    name,
    shortName: fd.str(f, "shortName"),
    address: fd.str(f, "address"),
    shortAddress: fd.opt(f, "shortAddress"),
    city: fd.opt(f, "city"),
    postcode: fd.opt(f, "postcode"),
    landline: fd.opt(f, "landline"),
    mobile: fd.opt(f, "mobile"),
    whatsapp: fd.opt(f, "whatsapp"),
    email: fd.opt(f, "email"),
    hoursText: fd.opt(f, "hoursText"),
    mapEmbed: embedSrc(fd.opt(f, "mapEmbed")),
    mapLink: fd.opt(f, "mapLink"),
    gcalId: fd.opt(f, "gcalId"),
    gcalIcalUrl: fd.opt(f, "gcalIcalUrl"),
    pageHref: fd.opt(f, "pageHref"),
    lat: fd.num(f, "lat"),
    lng: fd.num(f, "lng"),
    facilities: fd.json(f, "facilities", []),
    isActive: fd.bool(f, "isActive"),
    bookingEnabled: fd.bool(f, "bookingEnabled"),
    bookingNote: fd.opt(f, "bookingNote"),
    bookingUntil: ((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : null))(fd.opt(f, "bookingUntil")),
  });
  if (data.mapEmbed && !/^https:\/\/(www\.)?google\.[a-z.]+\/maps/.test(data.mapEmbed)) return { ok: false, error: "Map embed must be a Google Maps embed URL.", fieldErrors: { mapEmbed: "Invalid" } };
  if (data.gcalIcalUrl && !/^(https|webcal):\/\/calendar\.google\.com\/calendar\/ical\//i.test(data.gcalIcalUrl))
    return { ok: false, error: "Use the calendar's “Secret address in iCal format” from Google Calendar settings.", fieldErrors: { gcalIcalUrl: "Invalid" } };
  if (id) {
    const before = await db.location.findUnique({ where: { id } });
    await db.location.update({ where: { id }, data });
    await audit(user, "location.update", "location", id, `Updated clinic ${data.name}`, before, data);
  } else {
    const r = await db.location.create({ data: { ...data, sortOrder: await nextSortOrder("location") } });
    // default working hours (Mon–Sun 10:00–20:00) so the booking system works out of the box
    await db.workingHours.createMany({ data: Array.from({ length: 7 }, (_, weekday) => ({ locationId: r.id, weekday })), skipDuplicates: true });
    await audit(user, "location.create", "location", r.id, `Created clinic ${data.name}`);
  }
  purgeCms();
  clearBusyCache();
  return { ok: true, message: "Clinic saved", redirectTo: "/admin/locations/" };
});

export const deleteLocation = guarded("locations.delete", async (user, f) => {
  const id = fd.int(f, "id");
  const bookings = await db.booking.count({ where: { locationId: id } });
  if (bookings) return { ok: false, error: `This clinic has ${bookings} booking(s). Deactivate it instead.` };
  const r = await db.location.delete({ where: { id } });
  await db.workingHours.deleteMany({ where: { locationId: id } });
  await audit(user, "location.delete", "location", id, `Deleted clinic ${r.name}`, r);
  purgeCms();
  return { ok: true, message: "Deleted" };
});

export const moveLocation = guarded("locations.edit", async (_u, f) => {
  await moveRow("location", fd.int(f, "id"), fd.str(f, "dir") === "up" ? "up" : "down");
  purgeCms();
  return { ok: true };
});

export const toggleLocation = guarded("locations.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const r = await db.location.findUniqueOrThrow({ where: { id } });
  await db.location.update({ where: { id }, data: { isActive: !r.isActive } });
  await audit(user, "location.toggle", "location", id, `${r.isActive ? "Deactivated" : "Activated"} ${r.name}`);
  purgeCms();
  return { ok: true, message: r.isActive ? "Deactivated" : "Activated" };
});

export const toggleLocationBooking = guarded("locations.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const r = await db.location.findUniqueOrThrow({ where: { id } });
  await db.location.update({ where: { id }, data: { bookingEnabled: !r.bookingEnabled } });
  await audit(user, "location.booking", "location", id, `${r.bookingEnabled ? "Closed" : "Opened"} online booking for ${r.name}`);
  purgeCms();
  return { ok: true, message: r.bookingEnabled ? "Online booking turned off" : "Online booking turned on" };
});

export const testLocationCalendar = guarded("locations.edit", async (_user, f) => {
  const id = fd.int(f, "id");
  const loc = await db.location.findUnique({ where: { id }, select: { id: true, gcalId: true, gcalIcalUrl: true } });
  if (!loc) return { ok: false, error: "Clinic not found" };
  const r = await testCalendar(loc);
  return r.ok ? { ok: true, message: r.message } : { ok: false, error: r.message };
});
