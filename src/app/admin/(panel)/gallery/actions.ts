"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { moveRow, need, nextSortOrder } from "@/components/admin/cms/server";

const schema = z.object({
  url: z.string().min(1, "Image is required").max(500),
  alt: z.string().max(255).nullable(),
  caption: z.string().max(255).nullable(),
  category: z.string().min(1).max(80),
  isActive: z.boolean(),
});

export const saveGalleryImage = guarded(["gallery.create", "gallery.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  need(user, id ? "gallery.edit" : "gallery.create");
  const data = schema.parse({ url: fd.str(f, "url"), alt: fd.opt(f, "alt"), caption: fd.opt(f, "caption"), category: fd.str(f, "category") || "Our Centre", isActive: fd.bool(f, "isActive") });
  if (id) {
    await db.galleryImage.update({ where: { id }, data });
    await audit(user, "gallery.update", "gallery", id, "Updated gallery image");
  } else {
    const r = await db.galleryImage.create({ data: { ...data, sortOrder: await nextSortOrder("galleryImage") } });
    await audit(user, "gallery.create", "gallery", r.id, "Added gallery image");
  }
  purgeCms();
  return { ok: true, message: "Image saved", redirectTo: "/admin/gallery/" };
});

export const addGalleryImages = guarded("gallery.create", async (user, f) => {
  const urls = z.array(z.string().min(1)).parse(fd.json<string[]>(f, "urls", []));
  const category = fd.str(f, "category") || "Our Centre";
  let order = await nextSortOrder("galleryImage");
  for (const url of urls) await db.galleryImage.create({ data: { url, category, sortOrder: order++ } });
  await audit(user, "gallery.bulk_create", "gallery", null, `Added ${urls.length} gallery image(s)`);
  purgeCms();
  return { ok: true, message: `${urls.length} image(s) added` };
});

export const deleteGalleryImage = guarded("gallery.delete", async (user, f) => {
  const r = await db.galleryImage.delete({ where: { id: fd.int(f, "id") } });
  await audit(user, "gallery.delete", "gallery", r.id, "Deleted gallery image", r);
  purgeCms();
  return { ok: true, message: "Deleted" };
});

export const moveGalleryImage = guarded("gallery.edit", async (_u, f) => {
  await moveRow("galleryImage", fd.int(f, "id"), fd.str(f, "dir") === "up" ? "up" : "down");
  purgeCms();
  return { ok: true };
});

export const toggleGalleryImage = guarded("gallery.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const r = await db.galleryImage.findUniqueOrThrow({ where: { id } });
  await db.galleryImage.update({ where: { id }, data: { isActive: !r.isActive } });
  await audit(user, "gallery.toggle", "gallery", id, r.isActive ? "Hid image" : "Showed image");
  purgeCms();
  return { ok: true, message: r.isActive ? "Hidden" : "Activated" };
});
