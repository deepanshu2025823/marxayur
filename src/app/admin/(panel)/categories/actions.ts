"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { slugify } from "@/lib/utils";
import { addRedirect, moveSeoPath, upsertSeo } from "@/lib/seo-admin";
import { canSeo, moveRow, need, nextSortOrder } from "@/components/admin/cms/server";

const schema = z.object({
  name: z.string().min(1, "Name is required").max(191),
  slug: z.string().min(1).max(191).regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and hyphens"),
  description: z.string().nullable(),
});

export const saveCategory = guarded(["categories.create", "categories.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  need(user, id ? "categories.edit" : "categories.create");
  const name = fd.str(f, "name");
  const data = schema.parse({ name, slug: slugify(fd.str(f, "slug") || name).replace(/\//g, "-"), description: fd.opt(f, "description") });
  if (id) {
    const before = await db.category.findUniqueOrThrow({ where: { id } });
    await db.category.update({ where: { id }, data });
    if (before.slug !== data.slug) {
      await addRedirect(`/category/${before.slug}/`, `/category/${data.slug}/`);
      await moveSeoPath(`/category/${before.slug}/`, `/category/${data.slug}/`);
    }
    await audit(user, "category.update", "category", id, `Updated category "${data.name}"`, before, data);
  } else {
    const r = await db.category.create({ data: { ...data, sortOrder: await nextSortOrder("category") } });
    await audit(user, "category.create", "category", r.id, `Created category "${data.name}"`);
  }
  if (canSeo(user)) await upsertSeo(`/category/${data.slug}/`, f);
  purgeCms();
  return { ok: true, message: "Category saved", redirectTo: "/admin/categories/" };
});

export const deleteCategory = guarded("categories.delete", async (user, f) => {
  const id = fd.int(f, "id");
  const count = await db.post.count({ where: { categoryId: id } });
  if (count) return { ok: false, error: `This category has ${count} post(s). Move them first.` };
  const r = await db.category.delete({ where: { id } });
  await audit(user, "category.delete", "category", id, `Deleted category "${r.name}"`, r);
  purgeCms();
  return { ok: true, message: "Deleted" };
});

export const moveCategory = guarded("categories.edit", async (_u, f) => {
  await moveRow("category", fd.int(f, "id"), fd.str(f, "dir") === "up" ? "up" : "down");
  purgeCms();
  return { ok: true };
});
