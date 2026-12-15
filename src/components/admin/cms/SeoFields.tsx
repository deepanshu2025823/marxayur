"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { inputCls } from "../ui";
import { seoScore } from "./seo-score";
import { MiniImage } from "./inputs";

import type { SeoData } from "./seo-data";
export type { SeoData } from "./seo-data";


const SCHEMA_TYPES = ["WebPage", "AboutPage", "ContactPage", "CollectionPage", "Article", "BlogPosting", "MedicalWebPage", "MedicalClinic", "HealthAndBeautyBusiness", "LocalBusiness", "FAQPage", "ItemPage", "Service", "MedicalTherapy", "ProfilePage"];
const CHANGEFREQ = ["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"];

export function SeoFields({
  path: initialPath,
  editablePath = false,
  seo,
  h1,
  images,
  fallbackTitle,
  fallbackDescription,
  siteUrl = "https://marxayur.com",
  showLabel = false,
}: {
  path: string;
  editablePath?: boolean;
  seo: SeoData | null;
  h1?: string | null;
  images?: { alt?: string | null }[];
  fallbackTitle?: string;
  fallbackDescription?: string;
  siteUrl?: string;
  showLabel?: boolean;
}) {
  const [editPath, setEditPath] = useState(initialPath);
  const path = editablePath ? editPath || "/" : initialPath;
  const [v, setV] = useState<SeoData>(() => ({
    robotsIndex: true,
    robotsFollow: true,
    sitemapInclude: true,
    sitemapPriority: 0.7,
    sitemapChangefreq: "weekly",
    ogType: "website",
    twitterCard: "summary_large_image",
    schemaType: "WebPage",
    ...(seo ?? {}),
  }));
  const [jsonLdText, setJsonLdText] = useState(() => (v.jsonLd ? JSON.stringify(v.jsonLd, null, 2) : ""));
  const [hreflang, setHreflang] = useState<{ lang: string; href: string }[]>(() => (Array.isArray(v.hreflang) ? (v.hreflang as { lang: string; href: string }[]) : []));
  const [tab, setTab] = useState<"basic" | "social" | "advanced">("basic");
  const set = <K extends keyof SeoData>(k: K, val: SeoData[K]) => setV((x) => ({ ...x, [k]: val }));

  let jsonLdError = "";
  if (jsonLdText.trim()) {
    try {
      JSON.parse(jsonLdText);
    } catch {
      jsonLdError = "Invalid JSON";
    }
  }

  const effTitle = v.title || fallbackTitle || "";
  const effDesc = v.description || fallbackDescription || "";
  const { score, checks } = useMemo(
    () =>
      seoScore({
        path,
        title: effTitle,
        description: effDesc,
        focusKeyword: v.focusKeyword,
        canonical: v.canonical,
        robotsIndex: v.robotsIndex,
        ogImage: v.ogImage,
        ogImageAlt: v.ogImageAlt,
        schemaType: v.schemaType,
        h1: h1 === undefined ? null : h1,
        images,
      }),
    [path, effTitle, effDesc, v, h1, images],
  );
  const tone = score >= 90 ? "text-brand-700 bg-brand-50 ring-brand-200" : score >= 70 ? "text-amber-800 bg-amber-50 ring-amber-200" : "text-red-700 bg-red-50 ring-red-200";
  const url = (siteUrl.replace(/\/$/, "") + path).replace(/([^:])\/\/+/g, "$1/");

  const text = (k: keyof SeoData, label: string, opts: { area?: boolean; placeholder?: string; hint?: string; counter?: [number, number] } = {}) => {
    const val = (v[k] as string | null | undefined) ?? "";
    const len = val.length;
    return (
      <label className="block space-y-1.5">
        <span className="flex items-center justify-between text-sm font-medium text-ink">
          {label}
          {opts.counter && (
            <span className={cn("text-xs font-semibold", len === 0 ? "text-muted" : len >= opts.counter[0] && len <= opts.counter[1] ? "text-brand-700" : "text-amber-700")}>
              {len} / {opts.counter[1]}
            </span>
          )}
        </span>
        {opts.area ? (
          <textarea name={`seo_${k}`} rows={3} value={val} placeholder={opts.placeholder} onChange={(e) => set(k, e.target.value as never)} className={inputCls} />
        ) : (
          <input name={`seo_${k}`} value={val} placeholder={opts.placeholder} onChange={(e) => set(k, e.target.value as never)} className={inputCls} />
        )}
        {opts.hint && <span className="block text-xs text-muted">{opts.hint}</span>}
      </label>
    );
  };
  const check = (k: "robotsIndex" | "robotsFollow" | "sitemapInclude", label: string, hint?: string) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 hover:bg-gray-50">
      <input type="checkbox" name={`seo_${k}`} checked={!!v[k]} onChange={(e) => set(k, e.target.checked)} className="mt-0.5 size-4 accent-brand-600" />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );

  return (
    <div className="space-y-5">
      <input type="hidden" name="seo_present" value="1" />
      {editablePath ? (
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium text-ink">URL path <span className="text-red-600">*</span></span>
          <input name="seo_path" value={editPath} required placeholder="/my-url/" onChange={(e) => setEditPath(e.target.value)} className={inputCls} />
          <span className="block text-xs text-muted">Relative path starting with “/”, e.g. /book/</span>
        </label>
      ) : (
        <input type="hidden" name="seo_path" value={path} />
      )}
      <input type="hidden" name="seo_jsonLd" value={jsonLdText} />
      <input type="hidden" name="seo_hreflang" value={JSON.stringify(hreflang.filter((h) => h.lang && h.href))} />

      {/* Score + SERP preview */}
      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <div className={cn("flex flex-col items-center justify-center rounded-2xl p-5 ring-1", tone)}>
          <div className="relative grid size-28 place-items-center">
            <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="currentColor" strokeOpacity=".15" strokeWidth="3" />
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray={`${score} 100`} strokeLinecap="round" />
            </svg>
            <span className="text-3xl font-bold">{score}</span>
          </div>
          <p className="mt-2 text-sm font-semibold">SEO score</p>
          <p className="text-xs opacity-80">{score === 100 ? "Perfect!" : `${checks.filter((c) => !c.ok).length} improvement(s)`}</p>
        </div>
        <div className="space-y-3">
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Google preview</p>
            <p className="truncate text-xs text-[#202124]">{url}</p>
            <p className="mt-1 line-clamp-1 text-lg leading-snug text-[#1a0dab]">{effTitle || "Add a meta title"}</p>
            <p className="mt-1 line-clamp-2 text-sm text-[#4d5156]">{effDesc || "Add a meta description to control the snippet shown in search results."}</p>
          </div>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {checks.map((c) => (
              <li key={c.key} className="flex items-start gap-2 text-xs">
                <Icon name={c.ok ? "check_circle" : "error_outline"} className={cn("text-base", c.ok ? "text-brand-600" : "text-amber-600")} />
                <span className={c.ok ? "text-ink" : "text-amber-800"}>
                  {c.label}
                  {c.hint && <span className="text-muted"> · {c.hint}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex gap-1 rounded-xl bg-gray-100 p-1 text-sm font-semibold">
        {(
          [
            ["basic", "Search", "search"],
            ["social", "Social", "share"],
            ["advanced", "Advanced", "tune"],
          ] as const
        ).map(([k, l, i]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2", tab === k ? "bg-white text-brand-700 shadow-sm" : "text-muted")}>
            <Icon name={i} className="text-lg" /> {l}
          </button>
        ))}
      </div>

      <div hidden={tab !== "basic"} className="space-y-4">
        {showLabel && text("label", "Internal label", { hint: "Shown in the SEO list only." })}
        {text("title", "Meta title", { counter: [30, 60], placeholder: fallbackTitle })}
        {text("description", "Meta description", { area: true, counter: [120, 160], placeholder: fallbackDescription })}
        <div className="grid gap-4 sm:grid-cols-2">
          {text("focusKeyword", "Focus keyword", { placeholder: "e.g. ayurvedic massage london" })}
          {text("keywords", "Meta keywords", { placeholder: "comma, separated" })}
        </div>
        {text("canonical", "Canonical URL", { placeholder: url, hint: "Leave empty to use this page's own URL." })}
        <div className="grid gap-3 sm:grid-cols-2">
          {check("robotsIndex", "Allow search engines to index", "Unchecked = noindex")}
          {check("robotsFollow", "Allow following links", "Unchecked = nofollow")}
        </div>
      </div>

      <div hidden={tab !== "social"} className="space-y-4">
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            {text("ogTitle", "Open Graph title", { placeholder: effTitle })}
            {text("ogDescription", "Open Graph description", { area: true, placeholder: effDesc })}
            <MiniImage name="seo_ogImage" label="Open Graph image (1200×630)" value={v.ogImage ?? ""} onChange={(x) => set("ogImage", x)} />
            {text("ogImageAlt", "OG image alt text")}
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">OG type</span>
              <select name="seo_ogType" value={v.ogType ?? "website"} onChange={(e) => set("ogType", e.target.value)} className={inputCls}>
                {["website", "article", "profile", "business.business"].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-line">
              <div className="aspect-[1200/630] bg-gray-100">
                {(v.ogImage || v.twitterImage) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.ogImage || v.twitterImage || ""} alt="" className="size-full object-cover" />
                )}
              </div>
              <div className="bg-[#f0f2f5] p-3">
                <p className="truncate text-[11px] uppercase text-[#65676b]">{url.replace(/^https?:\/\//, "").split("/")[0]}</p>
                <p className="line-clamp-1 font-semibold text-[#050505]">{v.ogTitle || effTitle}</p>
                <p className="line-clamp-1 text-sm text-[#65676b]">{v.ogDescription || effDesc}</p>
              </div>
            </div>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Twitter card</span>
              <select name="seo_twitterCard" value={v.twitterCard ?? "summary_large_image"} onChange={(e) => set("twitterCard", e.target.value)} className={inputCls}>
                <option value="summary_large_image">summary_large_image</option>
                <option value="summary">summary</option>
              </select>
            </label>
            {text("twitterTitle", "Twitter title", { placeholder: v.ogTitle || effTitle })}
            {text("twitterDescription", "Twitter description", { area: true, placeholder: v.ogDescription || effDesc })}
            <MiniImage name="seo_twitterImage" label="Twitter image" value={v.twitterImage ?? ""} onChange={(x) => set("twitterImage", x)} />
          </div>
        </div>
      </div>

      <div hidden={tab !== "advanced"} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Schema type</span>
            <select name="seo_schemaType" value={v.schemaType ?? ""} onChange={(e) => set("schemaType", e.target.value)} className={inputCls}>
              <option value="">— none —</option>
              {SCHEMA_TYPES.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
          {text("breadcrumbTitle", "Breadcrumb title", { placeholder: fallbackTitle })}
          {text("robotsAdvanced", "Advanced robots directives", { placeholder: "max-image-preview:large, max-snippet:-1" })}
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Sitemap priority</span>
              <input type="number" name="seo_sitemapPriority" min={0} max={1} step={0.1} value={v.sitemapPriority ?? 0.7} onChange={(e) => set("sitemapPriority", Number(e.target.value))} className={inputCls} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Change freq.</span>
              <select name="seo_sitemapChangefreq" value={v.sitemapChangefreq ?? "weekly"} onChange={(e) => set("sitemapChangefreq", e.target.value)} className={inputCls}>
                {CHANGEFREQ.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {check("sitemapInclude", "Include in XML sitemap")}

        <div className="space-y-2">
          <span className="block text-sm font-medium">hreflang alternates</span>
          {hreflang.map((h, i) => (
            <div key={i} className="flex gap-2">
              <input value={h.lang} placeholder="en-GB" onChange={(e) => setHreflang((x) => x.map((y, j) => (j === i ? { ...y, lang: e.target.value } : y)))} className={cn(inputCls, "w-28")} aria-label="Language" />
              <input value={h.href} placeholder="https://…" onChange={(e) => setHreflang((x) => x.map((y, j) => (j === i ? { ...y, href: e.target.value } : y)))} className={inputCls} aria-label="URL" />
              <button type="button" onClick={() => setHreflang((x) => x.filter((_, j) => j !== i))} className="grid size-10 shrink-0 place-items-center rounded-xl text-red-600 hover:bg-red-50" aria-label="Remove">
                <Icon name="delete" />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setHreflang((x) => [...x, { lang: "", href: "" }])} className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700">
            <Icon name="add" /> Add alternate
          </button>
        </div>

        <label className="block space-y-1.5">
          <span className="flex items-center justify-between text-sm font-medium">
            Custom JSON-LD (object or array)
            {jsonLdError && <span className="text-xs font-semibold text-red-600">{jsonLdError}</span>}
          </span>
          <textarea rows={7} value={jsonLdText} onChange={(e) => setJsonLdText(e.target.value)} placeholder='{"@context":"https://schema.org","@type":"FAQPage", ...}' className={cn(inputCls, "font-mono text-xs", jsonLdError && "border-red-400")} />
          <span className="block text-xs text-muted">Added in addition to the automatic Organization / Breadcrumb / Article schema.</span>
        </label>
        {text("headScripts", "Extra <head> HTML for this page", { area: true, hint: "Meta tags or scripts injected only on this URL." })}
      </div>
    </div>
  );
}
