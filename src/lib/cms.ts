import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "./db";
import type { Section } from "./sections";
import { normalizePath } from "./utils";

const opts = { tags: ["cms"], revalidate: 3600 };

export const getPage = unstable_cache(
  async (slug: string) => {
    const p = await db.page.findUnique({ where: { slug } });
    if (!p || p.status !== "PUBLISHED") return null;
    return { ...p, sections: (Array.isArray(p.sections) ? p.sections : []) as unknown as Section[] };
  },
  ["page"],
  opts,
);

export const getPost = unstable_cache(
  async (slug: string) => {
    const p = await db.post.findUnique({ where: { slug }, include: { category: true } });
    if (!p || p.status !== "PUBLISHED") return null;
    return p;
  },
  ["post"],
  opts,
);

export const getPosts = unstable_cache(
  async ({ page = 1, perPage = 9, category }: { page?: number; perPage?: number; category?: string }) => {
    const where = { status: "PUBLISHED" as const, ...(category ? { category: { slug: category } } : {}) };
    const [items, total] = await Promise.all([
      db.post.findMany({
        where,
        orderBy: { publishedAt: "desc" },
        skip: (page - 1) * perPage,
        take: perPage,
        select: { id: true, slug: true, title: true, excerpt: true, coverImage: true, coverAlt: true, publishedAt: true, readMinutes: true, category: { select: { name: true, slug: true } } },
      }),
      db.post.count({ where }),
    ]);
    return { items, total, pages: Math.max(1, Math.ceil(total / perPage)) };
  },
  ["posts"],
  opts,
);

export const getRelatedPosts = unstable_cache(
  async (excludeId: number, take = 3) =>
    db.post.findMany({
      where: { status: "PUBLISHED", id: { not: excludeId } },
      orderBy: { publishedAt: "desc" },
      take,
      select: { id: true, slug: true, title: true, excerpt: true, coverImage: true, coverAlt: true, publishedAt: true, readMinutes: true, category: { select: { name: true, slug: true } } },
    }),
  ["related-posts"],
  opts,
);

export const getCategory = unstable_cache(async (slug: string) => db.category.findUnique({ where: { slug } }), ["category"], opts);

export const getMenus = unstable_cache(
  async () => {
    const items = await db.menuItem.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
    type M = (typeof items)[number] & { children: M[] };
    const build = (menu: string): M[] => {
      const list = items.filter((i) => i.menu === menu).map((i) => ({ ...i, children: [] as M[] }));
      const byId = new Map(list.map((i) => [i.id, i]));
      const roots: M[] = [];
      for (const i of list) (i.parentId && byId.get(i.parentId) ? byId.get(i.parentId)!.children : roots).push(i);
      return roots;
    };
    return { header: build("header"), footer: build("footer"), legal: build("legal"), bottom: build("bottom") };
  },
  ["menus"],
  opts,
);
export type MenuTree = Awaited<ReturnType<typeof getMenus>>["header"];

export const getLocations = unstable_cache(
  // calendar links are private (the iCal address is a secret) – never send them to the public site
  async () => db.location.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], omit: { gcalId: true, gcalIcalUrl: true } }),
  ["locations"],
  opts,
);

export const getServices = unstable_cache(
  async () => {
    const s = await db.service.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
    return s.map((x) => ({ ...x, price: x.price === null ? null : Number(x.price) }));
  },
  ["services"],
  opts,
);

export const getSpecialities = unstable_cache(
  async () => db.speciality.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
  ["specialities"],
  opts,
);

export const getTeam = unstable_cache(
  async () =>
    db.teamMember.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      omit: { notifyEmail: true, weekHours: true, userId: true },
      include: { location: { select: { id: true, name: true, shortName: true, slug: true, sortOrder: true } } },
    }),
  ["team"],
  opts,
);

export const getTestimonials = unstable_cache(
  async () => db.testimonial.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
  ["testimonials"],
  opts,
);

export const getGallery = unstable_cache(
  async () => db.galleryImage.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
  ["gallery"],
  opts,
);

export const getSeo = unstable_cache(async (path: string) => db.seoMeta.findUnique({ where: { path: normalizePath(path) } }), ["seo"], opts);

export const getRedirect = unstable_cache(
  async (path: string) => {
    const p = normalizePath(path);
    const noSlash = p.length > 1 ? p.slice(0, -1) : p;
    return db.redirect.findFirst({ where: { isActive: true, from: { in: [p, noSlash] } } });
  },
  ["redirect"],
  opts,
);

/** Everything needed for sitemap.xml */
export const getSitemapEntries = unstable_cache(
  async () => {
    const [pages, posts, cats, seo, redirects] = await Promise.all([
      db.page.findMany({ where: { status: "PUBLISHED", showInSitemap: true }, select: { slug: true, updatedAt: true } }),
      db.post.findMany({ where: { status: "PUBLISHED" }, select: { slug: true, updatedAt: true, coverImage: true } }),
      db.category.findMany({ select: { slug: true, posts: { where: { status: "PUBLISHED" }, select: { id: true }, take: 1 } } }),
      db.seoMeta.findMany({ select: { path: true, robotsIndex: true, sitemapInclude: true, sitemapPriority: true, sitemapChangefreq: true, canonical: true } }),
      db.redirect.findMany({ where: { isActive: true }, select: { from: true } }),
    ]);
    return { pages, posts, cats: cats.filter((c) => c.posts.length).map((c) => c.slug), seo, redirected: redirects.map((r) => r.from) };
  },
  ["sitemap"],
  opts,
);
