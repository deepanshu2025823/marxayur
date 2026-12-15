"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { moveRow, need, nextSortOrder } from "@/components/admin/cms/server";

const schema = z.object({
  title: z.string().min(1, "Title is required").max(191),
  subtitle: z.string().max(191).nullable(),
  summary: z.string().nullable(),
  description: z.string().nullable(),
  image: z.string().max(500).nullable(),
  imageAlt: z.string().max(255).nullable(),
  href: z.string().max(255).nullable(),
  linkLabel: z.string().max(191).nullable(),
  icon: z.string().max(80).nullable(),
  showOnHome: z.boolean(),
  isActive: z.boolean(),
});

export const saveSpeciality = guarded(["specialities.create", "specialities.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  need(user, id ? "specialities.edit" : "specialities.create");
  const data = schema.parse({
    title: fd.str(f, "title"),
    subtitle: fd.opt(f, "subtitle"),
    summary: fd.opt(f, "summary"),
    description: fd.opt(f, "description"),
    image: fd.opt(f, "image"),
    imageAlt: fd.opt(f, "imageAlt"),
    href: fd.opt(f, "href"),
    linkLabel: fd.opt(f, "linkLabel"),
    icon: fd.opt(f, "icon"),
    showOnHome: fd.bool(f, "showOnHome"),
    isActive: fd.bool(f, "isActive"),
  });
  if (id) {
    const before = await db.speciality.findUnique({ where: { id } });
    await db.speciality.update({ where: { id }, data });
    await audit(user, "speciality.update", "speciality", id, `Updated speciality "${data.title}"`, before, data);
  } else {
    const row = await db.speciality.create({ data: { ...data, sortOrder: await nextSortOrder("speciality") } });
    await audit(user, "speciality.create", "speciality", row.id, `Created speciality "${data.title}"`, null, data);
  }
  purgeCms();
  return { ok: true, message: "Speciality saved", redirectTo: "/admin/specialities/" };
});

export const deleteSpeciality = guarded("specialities.delete", async (user, f) => {
  const id = fd.int(f, "id");
  const row = await db.speciality.delete({ where: { id } });
  await audit(user, "speciality.delete", "speciality", id, `Deleted speciality "${row.title}"`, row);
  purgeCms();
  return { ok: true, message: "Deleted" };
});

export const moveSpeciality = guarded("specialities.edit", async (user, f) => {
  await moveRow("speciality", fd.int(f, "id"), fd.str(f, "dir") === "up" ? "up" : "down");
  purgeCms();
  return { ok: true };
});

export const toggleSpeciality = guarded("specialities.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const row = await db.speciality.findUniqueOrThrow({ where: { id } });
  await db.speciality.update({ where: { id }, data: { isActive: !row.isActive } });
  await audit(user, "speciality.toggle", "speciality", id, `${row.isActive ? "Hid" : "Activated"} "${row.title}"`);
  purgeCms();
  return { ok: true, message: row.isActive ? "Hidden" : "Activated" };
});
