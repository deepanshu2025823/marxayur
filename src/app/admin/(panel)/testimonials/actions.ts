"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { moveRow, need, nextSortOrder } from "@/components/admin/cms/server";

const schema = z.object({
  name: z.string().min(1, "Name is required").max(160),
  avatar: z.string().max(500).nullable(),
  rating: z.number().int().min(1).max(5),
  text: z.string().min(1, "Review text is required"),
  source: z.string().min(1).max(60),
  dateLabel: z.string().max(60).nullable(),
  isActive: z.boolean(),
});

export const saveTestimonial = guarded(["testimonials.create", "testimonials.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  need(user, id ? "testimonials.edit" : "testimonials.create");
  const data = schema.parse({
    name: fd.str(f, "name"),
    avatar: fd.opt(f, "avatar"),
    rating: fd.int(f, "rating", 5),
    text: fd.str(f, "text"),
    source: fd.str(f, "source") || "Google",
    dateLabel: fd.opt(f, "dateLabel"),
    isActive: fd.bool(f, "isActive"),
  });
  if (id) {
    await db.testimonial.update({ where: { id }, data });
    await audit(user, "testimonial.update", "testimonial", id, `Updated testimonial by ${data.name}`);
  } else {
    const r = await db.testimonial.create({ data: { ...data, sortOrder: await nextSortOrder("testimonial") } });
    await audit(user, "testimonial.create", "testimonial", r.id, `Added testimonial by ${data.name}`);
  }
  purgeCms();
  return { ok: true, message: "Testimonial saved", redirectTo: "/admin/testimonials/" };
});

export const deleteTestimonial = guarded("testimonials.delete", async (user, f) => {
  const r = await db.testimonial.delete({ where: { id: fd.int(f, "id") } });
  await audit(user, "testimonial.delete", "testimonial", r.id, `Deleted testimonial by ${r.name}`, r);
  purgeCms();
  return { ok: true, message: "Deleted" };
});

export const moveTestimonial = guarded("testimonials.edit", async (_u, f) => {
  await moveRow("testimonial", fd.int(f, "id"), fd.str(f, "dir") === "up" ? "up" : "down");
  purgeCms();
  return { ok: true };
});

export const toggleTestimonial = guarded("testimonials.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const r = await db.testimonial.findUniqueOrThrow({ where: { id } });
  await db.testimonial.update({ where: { id }, data: { isActive: !r.isActive } });
  await audit(user, "testimonial.toggle", "testimonial", id, `${r.isActive ? "Hid" : "Showed"} testimonial by ${r.name}`);
  purgeCms();
  return { ok: true, message: r.isActive ? "Hidden" : "Activated" };
});
