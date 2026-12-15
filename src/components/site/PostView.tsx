import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { fmtDate } from "@/lib/utils";
import { sanitizeHtml } from "@/lib/html";
import { getLocations, getRelatedPosts } from "@/lib/cms";
import { Faq } from "@/components/sections/Static";
import { PostGrid } from "@/components/sections/Live";
import type { getPost } from "@/lib/cms";

type P = NonNullable<Awaited<ReturnType<typeof getPost>>>;

/** Adds ids to h2/h3 for in-page TOC. */
function withAnchors(html: string) {
  const toc: { id: string; text: string; level: number }[] = [];
  const used = new Set<string>();
  const out = html.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi, (m, lvl, attrs, inner) => {
    const text = inner.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();
    let id = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "section";
    while (used.has(id)) id += "-x";
    used.add(id);
    toc.push({ id, text, level: Number(lvl) });
    if (/\sid=/.test(attrs)) return m;
    return `<h${lvl}${attrs} id="${id}">${inner}</h${lvl}>`;
  });
  return { html: out, toc };
}

export async function PostView({ post }: { post: P }) {
  const [related, locs] = await Promise.all([getRelatedPosts(post.id, 3), getLocations()]);
  const { html, toc } = withAnchors(sanitizeHtml(post.content));
  const faqs = Array.isArray(post.faqs) ? (post.faqs as { q: string; a: string }[]) : [];
  return (
    <>
      <header className="relative overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-brand-900 text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-gold-400/20 blur-3xl" />
        <div className="container-x relative py-12 sm:py-16">
          <div className="mx-auto max-w-3xl text-center">
            {post.category && (
              <Link href={`/category/${post.category.slug}/`} className="inline-flex rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-gold-200 ring-1 ring-white/20 hover:bg-white/20">
                {post.category.name}
              </Link>
            )}
            <h1 className="mt-4 font-display text-3xl font-bold leading-tight sm:text-5xl">{post.title}</h1>
            <p className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-brand-100">
              {post.author && (
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="person" /> {post.author}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Icon name="calendar_today" />
                <time dateTime={new Date(post.publishedAt).toISOString()}>{fmtDate(post.publishedAt, { day: "numeric", month: "long", year: "numeric" })}</time>
              </span>
              {post.readMinutes ? (
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="schedule" /> {post.readMinutes} min read
                </span>
              ) : null}
            </p>
          </div>
        </div>
      </header>

      <div className="container-x grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:py-16">
        <article className="min-w-0">
          {post.coverImage && (
            <div className="relative mb-8 aspect-[16/9] overflow-hidden rounded-[1.75rem] shadow-lift">
              <Image src={post.coverImage} alt={post.coverAlt || post.title} fill priority fetchPriority="high" sizes="(min-width:1024px) 800px, 100vw" className="object-cover" />
            </div>
          )}
          {toc.length > 3 && (
            <details className="mb-8 rounded-2xl bg-cream p-5 ring-1 ring-line lg:hidden">
              <summary className="cursor-pointer font-semibold">Table of contents</summary>
              <TocList toc={toc} />
            </details>
          )}
          <div className="prose-ma" dangerouslySetInnerHTML={{ __html: html }} />
        </article>

        <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start">
          {toc.length > 3 && (
            <nav className="hidden rounded-2xl bg-cream p-5 ring-1 ring-line lg:block" aria-label="Table of contents">
              <p className="font-semibold text-ink">In this article</p>
              <TocList toc={toc} />
            </nav>
          )}
          <div className="rounded-2xl bg-brand-800 p-6 text-white">
            <Icon name="spa" className="text-3xl text-gold-400" />
            <p className="mt-2 font-display text-xl font-semibold">Book an Ayurvedic consultation</p>
            <p className="mt-2 text-sm text-brand-100">Personalised care from Kerala-trained practitioners at {locs.map((l) => l.shortName.split(",")[0]).join(", ")}.</p>
            <Link href="/book/" className="btn mt-5 w-full bg-gold-600 text-white hover:bg-gold-700">
              <Icon name="event_available" /> Book Now
            </Link>
          </div>
        </aside>
      </div>

      {faqs.length > 0 && <Faq s={{ id: "post-faq", type: "faq", title: "Frequently Asked Questions", items: faqs, bg: "muted" }} />}

      {related.length > 0 && (
        <section className="bg-cream py-14 sm:py-20">
          <div className="container-x">
            <h2 className="h-section mb-10 text-center">More from our blog</h2>
            <PostGrid items={related} />
          </div>
        </section>
      )}
    </>
  );
}

function TocList({ toc }: { toc: { id: string; text: string; level: number }[] }) {
  return (
    <ol className="mt-3 space-y-1 text-sm">
      {toc.map((t) => (
        <li key={t.id} className={t.level === 3 ? "pl-4" : ""}>
          <a href={`#${t.id}`} className="block rounded-md py-1 text-muted hover:text-brand-700">
            {t.text}
          </a>
        </li>
      ))}
    </ol>
  );
}
