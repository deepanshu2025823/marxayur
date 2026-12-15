"use server";

import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { slugify, stripHtml } from "@/lib/utils";
import { addRedirect, moveSeoPath, upsertSeo } from "@/lib/seo-admin";
import { canSeo, need } from "@/components/admin/cms/server";

const schema = z.object({
  title: z.string().min(1, "Title is required").max(255),
  slug: z.string().min(1).max(191).regex(/^[a-z0-9-]+$/, "Slug may only contain lowercase letters, numbers and hyphens"),
  excerpt: z.string().nullable(),
  content: z.string(),
  coverImage: z.string().max(500).nullable(),
  coverAlt: z.string().max(255).nullable(),
  author: z.string().max(160).nullable(),
  readMinutes: z.number().int().min(1).max(240).nullable(),
  categoryId: z.number().int().nullable(),
  tags: z.string().max(500).nullable(),
  faqs: z.array(z.object({ q: z.string(), a: z.string() })),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
  isFeatured: z.boolean(),
  publishedAt: z.date(),
});

/** Remove script/style/iframe(non-YouTube/Maps)/event handlers from editor HTML. */
function sanitize(html: string) {
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<iframe(?![^>]*src=["']https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com|google\.com\/maps|player\.vimeo\.com))[^>]*>[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
}

export const savePost = guarded(["posts.create", "posts.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  need(user, id ? "posts.edit" : "posts.create");
  const title = fd.str(f, "title");
  const content = sanitize(fd.str(f, "content"));
  const words = stripHtml(content).split(/\s+/).filter(Boolean).length;
  const pub = fd.str(f, "publishedAt");
  const data = schema.parse({
    title,
    slug: slugify(fd.str(f, "slug") || title).replace(/\//g, "-"),
    excerpt: fd.opt(f, "excerpt"),
    content,
    coverImage: fd.opt(f, "coverImage"),
    coverAlt: fd.opt(f, "coverAlt"),
    author: fd.opt(f, "author"),
    readMinutes: fd.optInt(f, "readMinutes") ?? (words ? Math.max(1, Math.round(words / 220)) : null),
    categoryId: fd.optInt(f, "categoryId"),
    tags: fd.opt(f, "tags"),
    faqs: fd.json<{ q?: string; a?: string }[]>(f, "faqs", []).filter((x) => x.q && x.a).map((x) => ({ q: String(x.q), a: String(x.a) })),
    status: fd.str(f, "status") || "DRAFT",
    isFeatured: fd.bool(f, "isFeatured"),
    publishedAt: pub ? new Date(pub) : new Date(),
  });
  if (await db.page.findUnique({ where: { slug: data.slug } })) return { ok: false, error: `The URL /${data.slug}/ is already used by a page.` };
  const payload = { ...data, faqs: data.faqs.length ? data.faqs : Prisma.DbNull };
  let postId = id;
  if (id) {
    const before = await db.post.findUniqueOrThrow({ where: { id } });
    await db.post.update({ where: { id }, data: payload });
    if (before.slug !== data.slug) {
      await moveSeoPath(`/${before.slug}/`, `/${data.slug}/`);
      if (before.status === "PUBLISHED") await addRedirect(`/${before.slug}/`, `/${data.slug}/`);
    }
    await audit(user, "post.update", "post", id, `Updated post "${data.title}"`, { title: before.title, slug: before.slug, status: before.status }, { title: data.title, slug: data.slug, status: data.status });
  } else {
    const r = await db.post.create({ data: payload });
    postId = r.id;
    await audit(user, "post.create", "post", r.id, `Created post "${data.title}"`);
  }
  if (canSeo(user)) await upsertSeo(`/${data.slug}/`, f);
  purgeCms();
  return { ok: true, message: "Post saved", redirectTo: `/admin/posts/${postId}/` };
});

export const deletePost = guarded("posts.delete", async (user, f) => {
  const id = fd.int(f, "id");
  const r = await db.post.delete({ where: { id } });
  await db.seoMeta.deleteMany({ where: { path: `/${r.slug}/` } });
  await audit(user, "post.delete", "post", id, `Deleted post "${r.title}"`, { title: r.title, slug: r.slug });
  purgeCms();
  return { ok: true, message: "Post deleted", redirectTo: "/admin/posts/" };
});

export const duplicatePost = guarded("posts.create", async (user, f) => {
  const src = await db.post.findUniqueOrThrow({ where: { id: fd.int(f, "id") } });
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, createdAt, updatedAt, ...rest } = src;
  let slug = `${src.slug}-copy`;
  for (let i = 2; await db.post.findUnique({ where: { slug } }); i++) slug = `${src.slug}-copy-${i}`;
  const r = await db.post.create({ data: { ...rest, faqs: rest.faqs ?? Prisma.DbNull, slug, title: `${src.title} (copy)`, status: "DRAFT", isFeatured: false } });
  await audit(user, "post.duplicate", "post", r.id, `Duplicated "${src.title}"`);
  return { ok: true, message: "Draft copy created", redirectTo: `/admin/posts/${r.id}/` };
});
