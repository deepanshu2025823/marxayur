"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { moveRow, need, nextSortOrder } from "@/components/admin/cms/server";

import { MENUS } from "./constants";

const schema = z.object({
  menu: z.enum(MENUS),
  label: z.string().min(1, "Label is required").max(160),
  href: z.string().min(1, "Link is required").max(500),
  icon: z.string().max(80).nullable(),
  subtitle: z.string().max(191).nullable(),
  parentId: z.number().int().nullable(),
  isActive: z.boolean(),
  newTab: z.boolean(),
  highlight: z.boolean(),
});

export const saveMenuItem = guarded(["menus.create", "menus.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  need(user, id ? "menus.edit" : "menus.create");
  const data = schema.parse({
    menu: fd.str(f, "menu"),
    label: fd.str(f, "label"),
    href: fd.str(f, "href"),
    icon: fd.opt(f, "icon"),
    subtitle: fd.opt(f, "subtitle"),
    parentId: fd.optInt(f, "parentId"),
    isActive: fd.bool(f, "isActive"),
    newTab: fd.bool(f, "newTab"),
    highlight: fd.bool(f, "highlight"),
  });
  if (data.parentId) {
    if (data.parentId === id) return { ok: false, error: "An item can't be its own parent." };
    const parent = await db.menuItem.findUnique({ where: { id: data.parentId } });
    if (!parent || parent.menu !== data.menu) return { ok: false, error: "Parent must be in the same menu." };
    if (parent.parentId) return { ok: false, error: "Only two menu levels are supported." };
  }
  if (id) {
    const before = await db.menuItem.findUnique({ where: { id } });
    await db.menuItem.update({ where: { id }, data });
    await audit(user, "menu.update", "menu", id, `Updated ${data.menu} menu item "${data.label}"`, before, data);
  } else {
    const r = await db.menuItem.create({ data: { ...data, sortOrder: await nextSortOrder("menuItem", { menu: data.menu, parentId: data.parentId }) } });
    await audit(user, "menu.create", "menu", r.id, `Added ${data.menu} menu item "${data.label}"`);
  }
  purgeCms();
  return { ok: true, message: "Menu item saved", redirectTo: `/admin/menus/?menu=${data.menu}` };
});

export const deleteMenuItem = guarded("menus.delete", async (user, f) => {
  const id = fd.int(f, "id");
  await db.menuItem.deleteMany({ where: { parentId: id } });
  const r = await db.menuItem.delete({ where: { id } });
  await audit(user, "menu.delete", "menu", id, `Deleted ${r.menu} menu item "${r.label}"`, r);
  purgeCms();
  return { ok: true, message: "Deleted" };
});

export const moveMenuItem = guarded("menus.edit", async (_u, f) => {
  const id = fd.int(f, "id");
  const m = await db.menuItem.findUniqueOrThrow({ where: { id } });
  await moveRow("menuItem", id, fd.str(f, "dir") === "up" ? "up" : "down", { menu: m.menu, parentId: m.parentId });
  purgeCms();
  return { ok: true };
});

export const toggleMenuItem = guarded("menus.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const r = await db.menuItem.findUniqueOrThrow({ where: { id } });
  await db.menuItem.update({ where: { id }, data: { isActive: !r.isActive } });
  await audit(user, "menu.toggle", "menu", id, `${r.isActive ? "Hid" : "Showed"} "${r.label}"`);
  purgeCms();
  return { ok: true, message: r.isActive ? "Hidden" : "Shown" };
});
