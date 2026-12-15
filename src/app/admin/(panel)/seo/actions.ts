"use server";

import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { upsertSeo } from "@/lib/seo-admin";
import { normalizePath } from "@/lib/utils";

export const saveSeoMeta = guarded("seo.edit", async (user, f) => {
  const raw = fd.str(f, "seo_path");
  if (!raw) return { ok: false, error: "Path is required" };
  const path = normalizePath(raw.replace(/^https?:\/\/[^/]+/i, "").split("?")[0]);
  const id = fd.optInt(f, "id");
  if (id) {
    const existing = await db.seoMeta.findUniqueOrThrow({ where: { id } });
    if (existing.path !== path) {
      const clash = await db.seoMeta.findUnique({ where: { path } });
      if (clash) return { ok: false, error: "Another SEO entry already uses that path." };
      await db.seoMeta.update({ where: { id }, data: { path } });
    }
  }
  const before = await db.seoMeta.findUnique({ where: { path } });
  const row = await upsertSeo(path, f);
  await audit(user, "seo.update", "seo", row?.id ?? null, `Updated SEO for ${path}`, before, row);
  purgeCms();
  return { ok: true, message: "SEO saved", redirectTo: row ? `/admin/seo/${row.id}/` : "/admin/seo/" };
});

export const deleteSeoMeta = guarded("seo.edit", async (user, f) => {
  const r = await db.seoMeta.delete({ where: { id: fd.int(f, "id") } });
  await audit(user, "seo.delete", "seo", r.id, `Removed SEO overrides for ${r.path}`, r);
  purgeCms();
  return { ok: true, message: "SEO entry removed (defaults will be used)", redirectTo: "/admin/seo/" };
});
