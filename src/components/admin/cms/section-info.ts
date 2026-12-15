import type { Section } from "@/lib/sections";

/** Derive the H1 (first hero title) and image/alt pairs from page sections, for SEO scoring. */
export function sectionsInfo(sections: Section[]): { h1: string | null; images: { src: string; alt: string | null }[] } {
  const visible = sections.filter((s) => !s.hidden);
  const hero = visible.find((s) => s.type === "hero") as Extract<Section, { type: "hero" }> | undefined;
  const images: { src: string; alt: string | null }[] = [];
  for (const s of visible) {
    const r = s as unknown as Record<string, unknown>;
    if (typeof r.image === "string" && r.image) images.push({ src: r.image, alt: (r.imageAlt as string) || null });
    if (Array.isArray(r.items))
      for (const it of r.items as Record<string, unknown>[]) if (it && typeof it.image === "string" && it.image) images.push({ src: it.image, alt: (it.imageAlt as string) || null });
  }
  return { h1: hero?.title?.trim() || null, images };
}
