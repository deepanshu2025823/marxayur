import "server-only";
import { Prisma, type SeoMeta } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { normalizePath } from "./utils";

/**
 * Every SeoMeta column is posted by <SeoFields> with a "seo_" prefix.
 * Call `upsertSeo(path, fd)` from any server action whose form embeds the panel.
 */
const s = (fd: FormData, k: string) => {
  const v = fd.get(`seo_${k}`);
  const t = typeof v === "string" ? v.trim() : "";
  return t === "" ? null : t;
};
const b = (fd: FormData, k: string) => {
  const v = fd.get(`seo_${k}`);
  return v === "on" || v === "true" || v === "1";
};

const hreflangSchema = z.array(z.object({ lang: z.string().min(2), href: z.string().min(1) }));

export function parseSeoForm(fd: FormData): Omit<Prisma.SeoMetaCreateInput, "path"> {
  let jsonLd: Prisma.InputJsonValue | typeof Prisma.DbNull = Prisma.DbNull;
  const raw = s(fd, "jsonLd");
  if (raw) {
    try {
      jsonLd = JSON.parse(raw);
    } catch {
      throw new Error("Custom JSON-LD is not valid JSON.");
    }
  }
  let hreflang: Prisma.InputJsonValue | typeof Prisma.DbNull = Prisma.DbNull;
  const hr = s(fd, "hreflang");
  if (hr) {
    let arr: unknown;
    try {
      arr = JSON.parse(hr);
    } catch {
      throw new Error("hreflang list is invalid.");
    }
    const parsed = hreflangSchema.safeParse(arr);
    if (!parsed.success) throw new Error("hreflang entries need a language code and URL.");
    hreflang = parsed.data.length ? parsed.data : Prisma.DbNull;
  }
  const prio = Number(s(fd, "sitemapPriority") ?? 0.7);
  return {
    label: s(fd, "label"),
    title: s(fd, "title"),
    description: s(fd, "description"),
    keywords: s(fd, "keywords"),
    focusKeyword: s(fd, "focusKeyword"),
    canonical: s(fd, "canonical"),
    robotsIndex: b(fd, "robotsIndex"),
    robotsFollow: b(fd, "robotsFollow"),
    robotsAdvanced: s(fd, "robotsAdvanced"),
    ogTitle: s(fd, "ogTitle"),
    ogDescription: s(fd, "ogDescription"),
    ogImage: s(fd, "ogImage"),
    ogImageAlt: s(fd, "ogImageAlt"),
    ogType: s(fd, "ogType"),
    twitterCard: s(fd, "twitterCard"),
    twitterTitle: s(fd, "twitterTitle"),
    twitterDescription: s(fd, "twitterDescription"),
    twitterImage: s(fd, "twitterImage"),
    schemaType: s(fd, "schemaType"),
    jsonLd,
    breadcrumbTitle: s(fd, "breadcrumbTitle"),
    sitemapInclude: b(fd, "sitemapInclude"),
    sitemapPriority: Number.isFinite(prio) ? Math.min(1, Math.max(0, prio)) : 0.7,
    sitemapChangefreq: s(fd, "sitemapChangefreq") ?? "weekly",
    hreflang,
    headScripts: s(fd, "headScripts"),
  };
}

/** Upserts SEO for `path` if the form contains the SEO panel. Returns the row or null. */
export async function upsertSeo(path: string, fd: FormData): Promise<SeoMeta | null> {
  if (fd.get("seo_present") !== "1") return null;
  const p = normalizePath(path);
  const clean = parseSeoForm(fd);
  return db.seoMeta.upsert({ where: { path: p }, update: clean, create: { path: p, ...clean } });
}


/** Move SEO row when a URL changes (keeps all metadata). */
export async function moveSeoPath(from: string, to: string) {
  const f = normalizePath(from);
  const t = normalizePath(to);
  if (f === t) return;
  const exists = await db.seoMeta.findUnique({ where: { path: t } });
  if (exists) return;
  await db.seoMeta.updateMany({ where: { path: f }, data: { path: t } });
}

export async function getSeo(path: string) {
  return db.seoMeta.findUnique({ where: { path: normalizePath(path) } });
}

/** Create a 301 redirect (and remove loops). */
export async function addRedirect(from: string, to: string) {
  const f = normalizePath(from);
  const t = normalizePath(to);
  if (f === t) return;
  await db.redirect.deleteMany({ where: { from: t } }); // avoid loop if we're moving back
  await db.redirect.upsert({ where: { from: f }, update: { to: t, isActive: true, statusCode: 301 }, create: { from: f, to: t, statusCode: 301 } });
  await db.redirect.updateMany({ where: { to: f }, data: { to: t } }); // collapse chains
}
