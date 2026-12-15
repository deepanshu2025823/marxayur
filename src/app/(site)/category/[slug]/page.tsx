import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { getCategory, getRedirect } from "@/lib/cms";
import { buildJsonLd, buildMetadata } from "@/lib/seo";
import { Hero } from "@/components/sections/Static";
import { Posts } from "@/components/sections/Live";
import { Breadcrumbs, JsonLd } from "@/components/site/Breadcrumbs";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/category/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCategory(slug);
  if (!c) return { title: "Not found", robots: { index: false } };
  return buildMetadata(`/category/${c.slug}/`, { title: `${c.name} Archives - Marx Ayur`, description: c.description || `Articles in ${c.name} from Marx Ayur.` });
}

export default async function CategoryPage({ params }: PageProps<"/category/[slug]">) {
  const { slug } = await params;
  const rd = await getRedirect(`/category/${slug}/`);
  if (rd) {
    if (rd.statusCode === 410) notFound();
    if (rd.statusCode === 301 || rd.statusCode === 308) permanentRedirect(rd.to);
    redirect(rd.to);
  }
  const c = await getCategory(slug);
  if (!c) notFound();
  const path = `/category/${c.slug}/`;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Blog", path: "/blog/" },
    { name: c.name, path },
  ];
  const { data } = await buildJsonLd(path, { title: c.name, type: "CollectionPage", breadcrumbs: crumbs });
  return (
    <>
      <JsonLd data={data} />
      <Breadcrumbs items={crumbs} />
      <Hero s={{ id: "cat", type: "hero", variant: "center", eyebrow: "Category", title: c.name, text: c.description || undefined }} ctx={{ isFirst: true }} />
      <Posts s={{ id: "cat-posts", type: "posts", category: c.slug, limit: 48, showPagination: false }} basePath={path} />
    </>
  );
}
