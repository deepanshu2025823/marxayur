export type SeoData = {
  label?: string | null;
  title?: string | null;
  description?: string | null;
  keywords?: string | null;
  focusKeyword?: string | null;
  canonical?: string | null;
  robotsIndex?: boolean;
  robotsFollow?: boolean;
  robotsAdvanced?: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ogImage?: string | null;
  ogImageAlt?: string | null;
  ogType?: string | null;
  twitterCard?: string | null;
  twitterTitle?: string | null;
  twitterDescription?: string | null;
  twitterImage?: string | null;
  schemaType?: string | null;
  jsonLd?: unknown;
  breadcrumbTitle?: string | null;
  sitemapInclude?: boolean;
  sitemapPriority?: number;
  sitemapChangefreq?: string | null;
  hreflang?: unknown;
  headScripts?: string | null;
};

/** Convert a Prisma SeoMeta row into a plain serialisable object for the client. */
export function toSeoData(row: Record<string, unknown> | null | undefined): SeoData | null {
  if (!row) return null;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, path, createdAt, updatedAt, ...rest } = row;
  return rest as SeoData;
}
