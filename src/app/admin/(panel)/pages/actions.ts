"use server";

import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { SECTION_LIBRARY, newSectionId } from "@/lib/sections";
import { pageSlugToPath, slugify } from "@/lib/utils";
import { addRedirect, moveSeoPath, upsertSeo } from "@/lib/seo-admin";
import { canSeo, need } from "@/components/admin/cms/server";

const RESERVED = ["admin", "doctor", "api", "_next", "uploads", "brand", "icons", "book", "booking-status", "sitemap.xml", "robots.txt", "manifest.webmanifest", "sw.js"];

function cleanSlug(raw: string) {
  return raw
    .split("/")
    .map((seg) => slugify(seg).replace(/\//g, ""))
    .filter(Boolean)
    .join("/");
}

const sectionSchema = z
  .object({ id: z.string().optional(), type: z.string().refine((t) => t in SECTION_LIBRARY, "Unknown section type") })
  .passthrough();

const schema = z.object({
  title: z.string().min(1, "Page name is required").max(255),
  template: z.string().max(40),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
  showInSitemap: z.boolean(),
  sections: z.array(sectionSchema),
});

export const savePage = guarded(["pages.create", "pages.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  need(user, id ? "pages.edit" : "pages.create");
  const before = id ? await db.page.findUniqueOrThrow({ where: { id } }) : null;
  const isHome = before?.slug === "";
  const slug = isHome ? "" : cleanSlug(fd.str(f, "slug") || fd.str(f, "title"));
  if (!isHome && !slug) return { ok: false, error: "A URL slug is required." };
  if (RESERVED.includes(slug.split("/")[0])) return { ok: false, error: `“/${slug}/” is reserved by the system.` };
  if (!slug.includes("/") && slug && (await db.post.findUnique({ where: { slug } }))) return { ok: false, error: `The URL /${slug}/ is already used by a blog post.` };

  const data = schema.parse({
    title: fd.str(f, "title"),
    template: fd.str(f, "template") || "default",
    status: fd.str(f, "status") || "DRAFT",
    showInSitemap: fd.bool(f, "showInSitemap"),
    sections: fd.json(f, "sections", []),
  });
  // guarantee unique section ids
  const seen = new Set<string>();
  const sections = data.sections.map((s) => {
    let sid = typeof s.id === "string" && s.id ? s.id : newSectionId();
    while (seen.has(sid)) sid = newSectionId();
    seen.add(sid);
    return { ...s, id: sid };
  });
  const payload = { ...data, sections: sections as unknown as Prisma.InputJsonValue, slug };

  let pageId = id;
  if (before) {
    await db.page.update({ where: { id: before.id }, data: payload });
    if (before.slug !== slug) {
      await moveSeoPath(pageSlugToPath(before.slug), pageSlugToPath(slug));
      if (before.status === "PUBLISHED") await addRedirect(pageSlugToPath(before.slug), pageSlugToPath(slug));
    }
    await audit(user, "page.update", "page", before.id, `Updated page "${data.title}" (${sections.length} sections)`, { title: before.title, slug: before.slug, status: before.status }, { title: data.title, slug, status: data.status });
  } else {
    const r = await db.page.create({ data: payload });
    pageId = r.id;
    await audit(user, "page.create", "page", r.id, `Created page "${data.title}"`);
  }
  if (canSeo(user)) await upsertSeo(pageSlugToPath(slug), f);
  purgeCms();
  return { ok: true, message: "Page saved", redirectTo: `/admin/pages/${pageId}/` };
});

export const deletePage = guarded("pages.delete", async (user, f) => {
  const id = fd.int(f, "id");
  const p = await db.page.findUniqueOrThrow({ where: { id } });
  if (p.slug === "") return { ok: false, error: "The home page can't be deleted." };
  await db.page.delete({ where: { id } });
  await db.seoMeta.deleteMany({ where: { path: pageSlugToPath(p.slug) } });
  await audit(user, "page.delete", "page", id, `Deleted page "${p.title}"`, { title: p.title, slug: p.slug, sections: p.sections });
  purgeCms();
  return { ok: true, message: "Page deleted", redirectTo: "/admin/pages/" };
});

export const duplicatePage = guarded("pages.create", async (user, f) => {
  const src = await db.page.findUniqueOrThrow({ where: { id: fd.int(f, "id") } });
  const base = src.slug ? `${src.slug}-copy` : "home-copy";
  let slug = base;
  for (let i = 2; await db.page.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`;
  const r = await db.page.create({ data: { slug, title: `${src.title} (copy)`, template: src.template, sections: src.sections as Prisma.InputJsonValue, status: "DRAFT", showInSitemap: false } });
  await audit(user, "page.duplicate", "page", r.id, `Duplicated "${src.title}"`);
  return { ok: true, message: "Draft copy created", redirectTo: `/admin/pages/${r.id}/` };
});
