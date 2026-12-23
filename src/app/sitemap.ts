import type { MetadataRoute } from "next";
import { getSitemapEntries } from "@/lib/cms";
import { siteUrl } from "@/lib/utils";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { pages, posts, cats, seo, redirected } = await getSitemapEntries();
  // A URL that redirects elsewhere must not be listed (Google reports it as a sitemap error).
  const moved = new Set(redirected.map((f) => "/" + f.replace(/^\/+|\/+$/g, "") + "/"));
  const meta = new Map(seo.map((s) => [s.path, s]));
  type Freq = NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  const entry = (path: string, lastModified: Date | string, defPriority: number, images?: string[]) => {
    if (moved.has(path)) return null;
    const m = meta.get(path);
    if (m && (!m.sitemapInclude || !m.robotsIndex)) return null;
    if (m?.canonical && m.canonical !== path && !/^https?:/.test(m.canonical)) return null; // canonicalised elsewhere
    return {
      url: siteUrl(path),
      lastModified: new Date(lastModified),
      changeFrequency: (m?.sitemapChangefreq as Freq) || "weekly",
      priority: m?.sitemapPriority ?? defPriority,
      ...(images?.length ? { images: images.map((i) => (/^https?:/.test(i) ? i : siteUrl("/").replace(/\/$/, "") + i)) } : {}),
    };
  };
  const list = [
    ...pages.map((p) => entry(p.slug ? `/${p.slug}/` : "/", p.updatedAt, p.slug ? 0.8 : 1)),
    ...posts.map((p) => entry(`/${p.slug}/`, p.updatedAt, 0.6, p.coverImage ? [p.coverImage] : undefined)),
    ...cats.map((c) => entry(`/category/${c}/`, new Date(), 0.4)),
  ];
  return list.filter(Boolean) as MetadataRoute.Sitemap;
}
