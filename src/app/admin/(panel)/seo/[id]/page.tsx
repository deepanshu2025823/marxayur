import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { IdProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, PageHeader, sp1 } from "@/components/admin/ui";
import { ActionForm, DeleteButton } from "@/components/admin/client";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { SeoFields } from "@/components/admin/cms/SeoFields";
import { toSeoData } from "@/components/admin/cms/seo-data";
import { buildSeoIndex } from "@/components/admin/cms/seo-index";
import { normalizePath } from "@/lib/utils";
import { deleteSeoMeta, saveSeoMeta } from "../actions";

export const metadata: Metadata = { title: "Edit SEO" };

export default async function Page({ params, searchParams }: IdProps) {
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "seo.edit" : "seo.view");
  const row = isNew ? null : await db.seoMeta.findUnique({ where: { id: Number(id) } });
  if (!isNew && !row) notFound();
  const path = row?.path ?? (sp1(sp, "path") ? normalizePath(sp1(sp, "path")) : "");
  const entry = path ? (await buildSeoIndex()).find((e) => e.path === path) : undefined;
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://marxayur.com";
  return (
    <ActionForm action={saveSeoMeta}>
      {row && <input type="hidden" name="id" value={row.id} />}
      <PageHeader title={entry?.label ?? (path || "New SEO entry")} description={path ? `SEO for ${path}` : "Create SEO metadata for any URL"} back="/admin/seo/" actions={row && can(user, "seo.edit") && <DeleteButton action={deleteSeoMeta} id={row.id} confirm="Remove all SEO overrides for this URL?" />} />
      <div className="space-y-6">
        <Card title="Search & social metadata">
          <SeoFields path={path || ""} editablePath={!entry} seo={toSeoData(row)} h1={entry?.h1 ?? null} fallbackTitle={entry?.fallbackTitle} fallbackDescription={entry?.fallbackDescription} siteUrl={site} showLabel />
        </Card>
        {row && <p className="text-xs text-muted">Last updated {row.updatedAt.toISOString().slice(0, 16).replace("T", " ")} UTC</p>}
      </div>
      <FormFooter cancelHref="/admin/seo/" canSave={can(user, "seo.edit")} />
    </ActionForm>
  );
}
