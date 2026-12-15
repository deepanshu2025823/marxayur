/** Pure SEO scoring — shared by the live editor panel (client) and the SEO list (server). */
export type SeoInput = {
  path: string;
  title?: string | null;
  description?: string | null;
  focusKeyword?: string | null;
  keywords?: string | null;
  canonical?: string | null;
  robotsIndex?: boolean;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ogImage?: string | null;
  ogImageAlt?: string | null;
  twitterCard?: string | null;
  schemaType?: string | null;
  breadcrumbTitle?: string | null;
  h1?: string | null; // null = unknown
  images?: { alt?: string | null }[];
};

export type SeoCheck = { key: string; label: string; ok: boolean; weight: number; hint?: string };

const has = (s?: string | null) => !!s && s.trim().length > 0;
const inc = (hay?: string | null, needle?: string | null) => !!hay && !!needle && hay.toLowerCase().includes(needle.toLowerCase().trim());

export function seoChecks(s: SeoInput): SeoCheck[] {
  const tl = (s.title ?? "").trim().length;
  const dl = (s.description ?? "").trim().length;
  const kw = (s.focusKeyword ?? "").trim();
  const slugText = s.path.replace(/[/-]+/g, " ").trim();
  const canonicalOk = !has(s.canonical) || /^(https?:\/\/[^\s]+|\/[^\s]*)$/.test(s.canonical!.trim());
  const imgs = s.images ?? [];
  return [
    { key: "title", label: "Meta title is set", ok: tl > 0, weight: 12 },
    { key: "titleLen", label: "Title length 30–60 characters", ok: tl >= 30 && tl <= 60, weight: 10, hint: `${tl} characters` },
    { key: "desc", label: "Meta description is set", ok: dl > 0, weight: 12 },
    { key: "descLen", label: "Description length 120–160 characters", ok: dl >= 120 && dl <= 160, weight: 10, hint: `${dl} characters` },
    { key: "kw", label: "Focus keyword defined", ok: has(kw), weight: 6 },
    { key: "kwTitle", label: "Focus keyword appears in title", ok: inc(s.title, kw), weight: 8 },
    { key: "kwDesc", label: "Focus keyword appears in description", ok: inc(s.description, kw), weight: 6 },
    {
      key: "kwSlug",
      label: "Focus keyword appears in URL",
      ok: s.path === "/" ? has(kw) : !!kw && kw.toLowerCase().split(/\s+/).some((w) => w.length > 2 && slugText.includes(w)),
      weight: 4,
    },
    { key: "h1", label: "Page has an H1 heading", ok: s.h1 === undefined || s.h1 === null ? true : has(s.h1), weight: 8 },
    { key: "og", label: "Social share (OG) image set", ok: has(s.ogImage), weight: 6 },
    { key: "ogAlt", label: "OG image has alt text", ok: !has(s.ogImage) || has(s.ogImageAlt), weight: 2 },
    { key: "canonical", label: "Canonical URL is valid", ok: canonicalOk, weight: 5 },
    { key: "index", label: "Page is indexable", ok: s.robotsIndex !== false, weight: 5, hint: s.robotsIndex === false ? "noindex is set" : undefined },
    { key: "schema", label: "Schema type selected", ok: has(s.schemaType), weight: 3 },
    { key: "alts", label: "All content images have alt text", ok: imgs.every((i) => has(i.alt)), weight: 3, hint: imgs.length ? `${imgs.filter((i) => !has(i.alt)).length} missing` : undefined },
  ];
}

export function seoScore(s: SeoInput) {
  const checks = seoChecks(s);
  const total = checks.reduce((a, c) => a + c.weight, 0);
  const got = checks.reduce((a, c) => a + (c.ok ? c.weight : 0), 0);
  return { score: Math.round((got / total) * 100), checks };
}

export function scoreTone(n: number) {
  return n >= 90 ? "green" : n >= 70 ? "amber" : "red";
}
