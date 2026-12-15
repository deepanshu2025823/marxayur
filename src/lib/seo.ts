import "server-only";
import type { Metadata } from "next";
import { getLocations, getSeo } from "./cms";
import { getSetting } from "./settings";
import { normalizePath, siteUrl, stripHtml, truncate } from "./utils";

export type SeoFallback = {
  title: string;
  description?: string | null;
  image?: string | null;
  imageAlt?: string | null;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
  section?: string;
  noindex?: boolean;
};

const ORIGIN = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const abs = (u?: string | null) => (!u ? undefined : /^https?:\/\//.test(u) ? u : ORIGIN + (u.startsWith("/") ? u : "/" + u));

/** Merge per-path SeoMeta (admin-editable) with global defaults and content fallbacks. */
export async function buildMetadata(path: string, fb: SeoFallback): Promise<Metadata> {
  const p = normalizePath(path);
  const [seo, g] = await Promise.all([getSeo(p), getSetting("seo.global")]);
  const title = seo?.title || fb.title || g.defaultTitle;
  const description = truncate(stripHtml(seo?.description || fb.description || g.defaultDescription), 300);
  const image = seo?.ogImage || fb.image || g.defaultOgImage;
  const canonical = seo?.canonical ? (/^https?:/.test(seo.canonical) ? seo.canonical : siteUrl(seo.canonical)) : siteUrl(p);
  const index = !g.noindexSite && !fb.noindex && (seo?.robotsIndex ?? true);
  const follow = seo?.robotsFollow ?? true;
  const ogType = (seo?.ogType as "website" | "article") || fb.type || "website";
  const languages: Record<string, string> = {};
  if (Array.isArray(seo?.hreflang)) for (const h of seo.hreflang as { lang: string; href: string }[]) if (h?.lang && h?.href) languages[h.lang] = abs(h.href)!;

  const robotsExtra: Record<string, string | number | boolean> = {};
  for (const part of (seo?.robotsAdvanced || "max-image-preview:large, max-snippet:-1, max-video-preview:-1").split(",")) {
    const [k, v] = part.split(":").map((s) => s.trim());
    if (k) robotsExtra[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v === undefined ? true : isNaN(Number(v)) ? v : Number(v);
  }

  return {
    title: { absolute: title },
    description,
    keywords: seo?.keywords || g.defaultKeywords || undefined,
    alternates: { canonical, languages: Object.keys(languages).length ? languages : undefined },
    robots: { index, follow, googleBot: { index, follow, ...robotsExtra } },
    openGraph: {
      type: ogType,
      url: canonical,
      siteName: "Marx Ayur",
      locale: g.locale || "en_GB",
      title: seo?.ogTitle || title,
      description: seo?.ogDescription || description,
      images: image ? [{ url: abs(image)!, alt: seo?.ogImageAlt || fb.imageAlt || title, width: 1200, height: 630 }] : undefined,
      ...(ogType === "article" ? { publishedTime: fb.publishedTime, modifiedTime: fb.modifiedTime, section: fb.section } : {}),
    },
    twitter: {
      card: (seo?.twitterCard as "summary_large_image" | "summary") || "summary_large_image",
      title: seo?.twitterTitle || seo?.ogTitle || title,
      description: seo?.twitterDescription || seo?.ogDescription || description,
      images: seo?.twitterImage || image ? [abs(seo?.twitterImage || image)!] : undefined,
      site: g.twitterHandle || undefined,
    },
    verification: {
      google: g.googleVerification || undefined,
      yandex: g.yandexVerification || undefined,
      other: {
        ...(g.bingVerification ? { "msvalidate.01": g.bingVerification } : {}),
        ...(g.pinterestVerification ? { "p:domain_verify": g.pinterestVerification } : {}),
      },
    },
  };
}

/** JSON-LD graph for a path: Organization/MedicalClinics + WebSite + WebPage/Article + Breadcrumbs + FAQ + custom. */
export async function buildJsonLd(
  path: string,
  opts: {
    title: string;
    description?: string | null;
    image?: string | null;
    type?: string;
    breadcrumbs?: { name: string; path: string }[];
    faqs?: { q: string; a: string }[];
    article?: { published: string; modified: string; author?: string | null; section?: string | null };
  },
) {
  const p = normalizePath(path);
  const [seo, g, locations] = await Promise.all([getSeo(p), getSetting("seo.global"), getLocations()]);
  const org = g.organization;
  const base = siteUrl("/");
  const orgId = base + "#organization";
  const graph: Record<string, unknown>[] = [];

  graph.push({
    "@type": ["MedicalOrganization", "Organization"],
    "@id": orgId,
    name: org.name,
    legalName: org.legalName,
    url: org.url || base,
    logo: abs(org.logo),
    email: org.email || undefined,
    telephone: org.phone || undefined,
    medicalSpecialty: org.medicalSpecialty || undefined,
    sameAs: org.sameAs?.length ? org.sameAs : undefined,
    department: locations.map((l) => ({ "@id": base + `#clinic-${l.slug}` })),
  });
  graph.push({ "@type": "WebSite", "@id": base + "#website", url: base, name: org.name, publisher: { "@id": orgId }, inLanguage: "en-GB" });

  const type = seo?.schemaType || opts.type || "WebPage";
  if (p === "/" || type === "MedicalClinic") {
    for (const l of locations) {
      graph.push({
        "@type": ["MedicalClinic", "LocalBusiness"],
        "@id": base + `#clinic-${l.slug}`,
        name: `${org.name} – ${l.shortName}`,
        url: l.pageHref ? siteUrl(l.pageHref) : base,
        image: abs(opts.image || g.defaultOgImage),
        telephone: l.landline || l.mobile || undefined,
        email: l.email || undefined,
        priceRange: org.priceRange || undefined,
        medicalSpecialty: "Ayurveda",
        parentOrganization: { "@id": orgId },
        address: { "@type": "PostalAddress", streetAddress: l.address, addressLocality: l.city || undefined, postalCode: l.postcode || undefined, addressCountry: "GB" },
        ...(l.lat && l.lng ? { geo: { "@type": "GeoCoordinates", latitude: l.lat, longitude: l.lng } } : {}),
        openingHoursSpecification: [{ "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], opens: "10:00", closes: "20:00" }],
      });
    }
  }

  const pageUrl = siteUrl(p);
  const isArticle = type === "Article" || type === "BlogPosting" || !!opts.article;
  const page: Record<string, unknown> = {
    "@type": isArticle ? "WebPage" : type === "MedicalClinic" ? "WebPage" : type,
    "@id": pageUrl + "#webpage",
    url: pageUrl,
    name: seo?.title || opts.title,
    description: seo?.description || opts.description || undefined,
    isPartOf: { "@id": base + "#website" },
    about: { "@id": orgId },
    inLanguage: "en-GB",
    primaryImageOfPage: opts.image ? { "@type": "ImageObject", url: abs(opts.image) } : undefined,
  };
  graph.push(page);

  if (opts.article) {
    graph.push({
      "@type": type === "Article" ? "Article" : "BlogPosting",
      "@id": pageUrl + "#article",
      headline: opts.title,
      description: opts.description || undefined,
      image: opts.image ? [abs(opts.image)] : undefined,
      datePublished: opts.article.published,
      dateModified: opts.article.modified,
      author: { "@type": opts.article.author ? "Person" : "Organization", name: opts.article.author || org.name },
      publisher: { "@id": orgId },
      mainEntityOfPage: { "@id": pageUrl + "#webpage" },
      articleSection: opts.article.section || undefined,
      inLanguage: "en-GB",
    });
  }

  if (g.breadcrumbs && opts.breadcrumbs?.length) {
    graph.push({
      "@type": "BreadcrumbList",
      "@id": pageUrl + "#breadcrumb",
      itemListElement: opts.breadcrumbs.map((b, i) => ({ "@type": "ListItem", position: i + 1, name: b.name, item: siteUrl(b.path) })),
    });
    page.breadcrumb = { "@id": pageUrl + "#breadcrumb" };
  }

  if (opts.faqs?.length) {
    graph.push({
      "@type": "FAQPage",
      "@id": pageUrl + "#faq",
      mainEntity: opts.faqs.map((f) => ({ "@type": "Question", name: stripHtml(f.q), acceptedAnswer: { "@type": "Answer", text: stripHtml(f.a) } })),
    });
  }

  const data: unknown[] = [{ "@context": "https://schema.org", "@graph": graph }];
  if (seo?.jsonLd) {
    const extra = seo.jsonLd as unknown;
    if (Array.isArray(extra)) data.push(...extra);
    else if (extra && typeof extra === "object") data.push(extra);
  }
  return { data, headScripts: seo?.headScripts || "" };
}

/** Safe JSON for <script type="application/ld+json"> */
export function ldJson(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
