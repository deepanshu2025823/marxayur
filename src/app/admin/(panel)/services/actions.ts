"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { slugify } from "@/lib/utils";

const schema = z.object({
  name: z.string().trim().min(2, "Name is required").max(191),
  slug: z.string().trim().max(191),
  subtitle: z.string().max(191),
  shortDesc: z.string(),
  fullDesc: z.string(),
  benefits: z.string(),
  category: z.string().trim().min(1).max(120),
  durationMin: z.coerce.number().int().min(5, "Minimum 5 minutes").max(600),
  durationLabel: z.string().max(80),
  priceLabel: z.string().max(80),
  image: z.string().max(500),
  imageAlt: z.string().max(255),
  detailHref: z.string().max(255),
  badge: z.string().max(60),
  sortOrder: z.coerce.number().int(),
});

export const saveService = guarded(["services.create", "services.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  const keys = Object.keys(schema.shape);
  const raw = Object.fromEntries(keys.map((k) => [k, fd.str(f, k)]));
  const d = schema.parse({ ...raw, sortOrder: raw.sortOrder || "0" });
  const price = fd.num(f, "price");
  const data = {
    ...d,
    slug: slugify(d.slug || d.name),
    subtitle: d.subtitle || null,
    shortDesc: d.shortDesc || null,
    fullDesc: d.fullDesc || null,
    benefits: d.benefits || null,
    durationLabel: d.durationLabel || null,
    priceLabel: d.priceLabel || null,
    image: d.image || null,
    imageAlt: d.imageAlt || null,
    detailHref: d.detailHref || null,
    badge: d.badge || null,
    price,
    isBookable: fd.bool(f, "isBookable"),
    isFeatured: fd.bool(f, "isFeatured"),
    showOnHome: fd.bool(f, "showOnHome"),
    isActive: fd.bool(f, "isActive"),
  };
  if (id) {
    const before = await db.service.findUnique({ where: { id } });
    await db.service.update({ where: { id }, data });
    await audit(user, "service.update", "service", id, `Updated ${data.name}`, before, data);
  } else {
    const s = await db.service.create({ data });
    await audit(user, "service.create", "service", s.id, `Created ${data.name}`, null, data);
    purgeCms();
    return { ok: true, message: "Service created", redirectTo: `/admin/services/${s.id}/` };
  }
  purgeCms();
  return { ok: true, message: "Service saved" };
});

export const toggleService = guarded("services.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const s = await db.service.findUniqueOrThrow({ where: { id } });
  await db.service.update({ where: { id }, data: { isActive: !s.isActive } });
  await audit(user, "service.toggle", "service", id, `${s.name} ${s.isActive ? "deactivated" : "activated"}`, { isActive: s.isActive }, { isActive: !s.isActive });
  purgeCms();
  return { ok: true, message: s.isActive ? "Deactivated" : "Activated" };
});

export const moveService = guarded("services.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const dir = fd.str(f, "dir") === "up" ? -1 : 1;
  const all = await db.service.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true } });
  const i = all.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= all.length) return { ok: true };
  [all[i], all[j]] = [all[j], all[i]];
  await db.$transaction(all.map((s, k) => db.service.update({ where: { id: s.id }, data: { sortOrder: k } })));
  await audit(user, "service.reorder", "service", id, "Reordered services");
  purgeCms();
  return { ok: true };
});

export const deleteService = guarded("services.delete", async (user, f) => {
  const id = fd.int(f, "id");
  const s = await db.service.delete({ where: { id } });
  await audit(user, "service.delete", "service", id, `Deleted ${s.name}`, s, null);
  purgeCms();
  return { ok: true, message: "Service deleted (existing bookings keep their snapshot)", redirectTo: "/admin/services/" };
});
