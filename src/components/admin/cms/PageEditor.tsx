"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import type { Section } from "@/lib/sections";
import { cn } from "@/lib/utils";
import { inputCls } from "../ui";
import { SectionBuilder, type BuilderSection } from "./SectionBuilder";
import { SeoFields, type SeoData } from "./SeoFields";
import { sectionsInfo } from "./section-info";

type P = { id?: number; title: string; slug: string; status: string; template: string; showInSitemap: boolean; sections: Section[] };

export function PageEditor({ page, seo, canSeo, siteUrl, isHome }: { page: P; seo: SeoData | null; canSeo: boolean; siteUrl: string; isHome: boolean }) {
  const [sections, setSections] = useState<BuilderSection[]>(page.sections as unknown as BuilderSection[]);
  const [title, setTitle] = useState(page.title);
  const [slug, setSlug] = useState(page.slug);
  const [tab, setTab] = useState<"content" | "seo" | "settings">("content");
  const info = useMemo(() => sectionsInfo(sections as unknown as Section[]), [sections]);
  const path = isHome ? "/" : `/${slug.replace(/^\/+|\/+$/g, "")}/`;

  const tabs = [
    ["content", "Content", "dashboard_customize"],
    ...(canSeo ? [["seo", "SEO", "travel_explore"]] : []),
    ["settings", "Page settings", "settings"],
  ] as [typeof tab, string, string][];

  return (
    <div className="space-y-5">
      <input type="hidden" name="sections" value={JSON.stringify(sections)} />
      <div className="grid gap-4 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium">Page name <span className="text-red-600">*</span></span>
          <input name="title" value={title} required onChange={(e) => setTitle(e.target.value)} className={inputCls} />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium">URL</span>
          <div className="flex items-center overflow-hidden rounded-xl border border-line focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
            <span className="shrink-0 bg-gray-50 px-3 py-2.5 text-xs text-muted">{siteUrl.replace(/^https?:\/\//, "")}/</span>
            <input name="slug" value={slug} disabled={isHome} placeholder={isHome ? "(home page)" : "about or specialities/ent-care"} onChange={(e) => setSlug(e.target.value)} className="min-w-0 flex-1 px-2 py-2.5 text-sm outline-none disabled:bg-gray-50" />
          </div>
          {!info.h1 && <span className="flex items-center gap-1 text-xs font-medium text-amber-700"><Icon name="warning" className="text-sm" /> Add a Hero section so the page has an H1.</span>}
        </label>
      </div>

      <div className="flex gap-1 rounded-xl bg-gray-100 p-1 text-sm font-semibold">
        {tabs.map(([k, l, i]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2", tab === k ? "bg-white text-brand-700 shadow-sm" : "text-muted")}>
            <Icon name={i} className="text-lg" /> {l}
          </button>
        ))}
      </div>

      <div hidden={tab !== "content"}>
        <SectionBuilder value={sections} onChange={setSections} />
      </div>
      {canSeo && (
        <div hidden={tab !== "seo"} className="rounded-2xl border border-line bg-white p-4 sm:p-5">
          <SeoFields path={path} seo={seo} h1={info.h1 ?? ""} images={info.images} fallbackTitle={title} siteUrl={siteUrl} />
        </div>
      )}
      <div hidden={tab !== "settings"} className="grid gap-4 rounded-2xl border border-line bg-white p-4 sm:grid-cols-3">
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium">Status</span>
          <select name="status" defaultValue={page.status} className={inputCls}>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium">Template</span>
          <select name="template" defaultValue={page.template} className={inputCls}>
            <option value="default">Default</option>
            <option value="landing">Landing (no breadcrumbs)</option>
            <option value="legal">Legal / long-form</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pt-7 text-sm font-medium">
          <input type="checkbox" name="showInSitemap" defaultChecked={page.showInSitemap} className="size-4 accent-brand-600" /> Include in sitemap
        </label>
      </div>
    </div>
  );
}
