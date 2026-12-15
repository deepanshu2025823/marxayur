import "server-only";
import type { SeoMeta } from "@prisma/client";
import { db } from "@/lib/db";
import type { Section } from "@/lib/sections";
import { normalizePath, pageSlugToPath } from "@/lib/utils";
import { seoScore } from "./seo-score";
import { sectionsInfo } from "./section-info";

export type SeoEntry = {
  path: string;
  kind: "page" | "post" | "category" | "custom";
  label: string;
  row: SeoMeta | null;
  score: number;
  editHref: string;
  contentHref?: string;
  h1: string | null;
  fallbackTitle: string;
  fallbackDescription: string;
};

/** Every public URL the CMS knows about, joined with its SeoMeta row and score. */
export async function buildSeoIndex(): Promise<SeoEntry[]> {
  const [rows, pages, posts, cats, redirects] = await Promise.all([
    db.seoMeta.findMany(),
    db.page.findMany({ select: { id: true, slug: true, title: true, sections: true, status: true } }),
    db.post.findMany({ select: { id: true, slug: true, title: true, excerpt: true } }),
    db.category.findMany({ select: { id: true, slug: true, name: true, description: true } }),
    db.redirect.findMany({ where: { isActive: true }, select: { from: true } }),
  ]);
  // URLs that redirect elsewhere are not indexable pages — leave them out of the SEO index.
  const redirected = new Set(redirects.map((r) => normalizePath(r.from)));
  const byPath = new Map(rows.map((r) => [r.path, r]));
  const out = new Map<string, SeoEntry>();
  const add = (e: Omit<SeoEntry, "row" | "score" | "editHref"> & { images?: { alt: string | null }[] }) => {
    if (redirected.has(e.path)) return;
    const row = byPath.get(e.path) ?? null;
    const { score } = seoScore({
      path: e.path,
      title: row?.title || e.fallbackTitle,
      description: row?.description || e.fallbackDescription,
      focusKeyword: row?.focusKeyword,
      canonical: row?.canonical,
      robotsIndex: row?.robotsIndex ?? true,
      ogImage: row?.ogImage,
      ogImageAlt: row?.ogImageAlt,
      schemaType: row?.schemaType,
      h1: e.h1,
      images: e.images,
    });
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { images, ...rest } = e;
    out.set(e.path, { ...rest, row, score, editHref: row ? `/admin/seo/${row.id}/` : `/admin/seo/new/?path=${encodeURIComponent(e.path)}` });
  };
  for (const p of pages) {
    const info = sectionsInfo((Array.isArray(p.sections) ? p.sections : []) as unknown as Section[]);
    add({ path: pageSlugToPath(p.slug), kind: "page", label: p.title + (p.status !== "PUBLISHED" ? ` (${p.status.toLowerCase()})` : ""), h1: info.h1, images: info.images, fallbackTitle: p.title, fallbackDescription: "", contentHref: `/admin/pages/${p.id}/` });
  }
  for (const p of posts) add({ path: normalizePath(p.slug), kind: "post", label: p.title, h1: p.title, fallbackTitle: p.title, fallbackDescription: p.excerpt ?? "", contentHref: `/admin/posts/${p.id}/` });
  for (const c of cats) add({ path: `/category/${c.slug}/`, kind: "category", label: `Category: ${c.name}`, h1: c.name, fallbackTitle: c.name, fallbackDescription: c.description ?? "", contentHref: `/admin/categories/${c.id}/` });
  for (const r of rows) if (!out.has(r.path)) add({ path: r.path, kind: "custom", label: r.label || r.path, h1: null, fallbackTitle: "", fallbackDescription: "" });
  return [...out.values()].sort((a, b) => a.path.localeCompare(b.path));
}
