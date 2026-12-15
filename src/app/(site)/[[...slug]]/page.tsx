import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getPage, getPost, getRedirect } from "@/lib/cms";
import { buildJsonLd, buildMetadata } from "@/lib/seo";
import { SectionRenderer, collectFaqs, firstImage, firstTitle } from "@/components/sections/Renderer";
import { Breadcrumbs, JsonLd } from "@/components/site/Breadcrumbs";
import { PostView } from "@/components/site/PostView";
import { InjectHtml } from "@/components/site/Widgets";
import { stripHtml, truncate } from "@/lib/utils";

export const revalidate = 3600;
export const dynamicParams = true;

type Resolved =
  | { kind: "page"; page: NonNullable<Awaited<ReturnType<typeof getPage>>>; path: string; pageNum: number; basePath: string }
  | { kind: "post"; post: NonNullable<Awaited<ReturnType<typeof getPost>>>; path: string }
  | null;

async function resolve(parts: string[] = []): Promise<Resolved> {
  const clean = parts.map((p) => decodeURIComponent(p).toLowerCase());
  let slug = clean.join("/");
  let pageNum = 1;
  const m = slug.match(/^(.*?)(?:\/)?page\/(\d+)$/);
  if (m) {
    slug = m[1];
    pageNum = Math.max(1, parseInt(m[2], 10));
  }
  const basePath = slug ? `/${slug}/` : "/";
  const page = await getPage(slug);
  if (page) return { kind: "page", page, path: pageNum > 1 ? `${basePath}page/${pageNum}/` : basePath, pageNum, basePath };
  if (clean.length === 1 && pageNum === 1) {
    const post = await getPost(clean[0]);
    if (post) return { kind: "post", post, path: `/${post.slug}/` };
  }
  return null;
}

export async function generateStaticParams() {
  try {
    const [pages, posts] = await Promise.all([
      db.page.findMany({ where: { status: "PUBLISHED" }, select: { slug: true } }),
      db.post.findMany({ where: { status: "PUBLISHED" }, select: { slug: true } }),
    ]);
    return [...pages.map((p) => ({ slug: p.slug ? p.slug.split("/") : [] })), ...posts.map((p) => ({ slug: [p.slug] }))];
  } catch {
    return [];
  }
}

function crumbsForPage(slug: string, title: string) {
  const items = [{ name: "Home", path: "/" }];
  if (!slug) return items;
  const parts = slug.split("/");
  let acc = "";
  parts.forEach((p, i) => {
    acc += `/${p}`;
    items.push({ name: i === parts.length - 1 ? title : p.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), path: `${acc}/` });
  });
  return items;
}

export async function generateMetadata({ params }: PageProps<"/[[...slug]]">): Promise<Metadata> {
  const { slug } = await params;
  const r = await resolve(slug);
  if (!r) return { title: "Page not found", robots: { index: false } };
  if (r.kind === "page") {
    const md = await buildMetadata(r.path, { title: r.page.title, image: firstImage(r.page.sections), description: undefined });
    if (r.pageNum > 1) md.title = { absolute: `${String((md.title as { absolute: string }).absolute)} – Page ${r.pageNum}` };
    return md;
  }
  const p = r.post;
  return buildMetadata(r.path, {
    title: p.title,
    description: p.excerpt || truncate(stripHtml(p.content), 160),
    image: p.coverImage,
    imageAlt: p.coverAlt,
    type: "article",
    publishedTime: new Date(p.publishedAt).toISOString(),
    modifiedTime: new Date(p.updatedAt).toISOString(),
    section: p.category?.name,
  });
}

export default async function CatchAll({ params }: PageProps<"/[[...slug]]">) {
  const { slug } = await params;
  const r = await resolve(slug);
  if (!r) {
    const path = "/" + (slug ?? []).join("/") + "/";
    const rd = await getRedirect(path);
    if (rd) {
      db.redirect.update({ where: { id: rd.id }, data: { hits: { increment: 1 } } }).catch(() => {});
      if (rd.statusCode === 410) notFound();
      if (rd.statusCode === 301 || rd.statusCode === 308) permanentRedirect(rd.to);
      redirect(rd.to);
    }
    notFound();
  }

  if (r.kind === "page") {
    const title = firstTitle(r.page.sections) || r.page.title;
    const crumbs = crumbsForPage(r.page.slug, title);
    const { data, headScripts } = await buildJsonLd(r.path, {
      title: r.page.title,
      image: firstImage(r.page.sections),
      breadcrumbs: r.page.slug ? crumbs : undefined,
      faqs: collectFaqs(r.page.sections),
    });
    return (
      <>
        <JsonLd data={data} />
        {headScripts && <InjectHtml html={headScripts} target="head" />}
        {r.page.slug && <Breadcrumbs items={crumbs} />}
        <SectionRenderer sections={r.page.sections} page={r.pageNum} basePath={r.basePath} />
      </>
    );
  }

  const p = r.post;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Blog", path: "/blog/" },
    { name: p.title, path: r.path },
  ];
  const faqs = Array.isArray(p.faqs) ? (p.faqs as { q: string; a: string }[]) : [];
  const { data, headScripts } = await buildJsonLd(r.path, {
    title: p.title,
    description: p.excerpt,
    image: p.coverImage,
    type: "BlogPosting",
    breadcrumbs: crumbs,
    faqs,
    article: { published: new Date(p.publishedAt).toISOString(), modified: new Date(p.updatedAt).toISOString(), author: p.author, section: p.category?.name },
  });
  return (
    <>
      <JsonLd data={data} />
      {headScripts && <InjectHtml html={headScripts} target="head" />}
      <Breadcrumbs items={crumbs} />
      <PostView post={p} />
    </>
  );
}
