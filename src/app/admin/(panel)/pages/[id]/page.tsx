import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { IdProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { getSeo } from "@/lib/seo-admin";
import type { Section } from "@/lib/sections";
import { pageSlugToPath } from "@/lib/utils";
import { LinkBtn, PageHeader } from "@/components/admin/ui";
import { ActionForm } from "@/components/admin/client";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { PageEditor } from "@/components/admin/cms/PageEditor";
import { toSeoData } from "@/components/admin/cms/seo-data";
import { savePage } from "../actions";

export const metadata: Metadata = { title: "Edit page" };

export default async function Page({ params }: IdProps) {
  const { id } = await params;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "pages.create" : "pages.view");
  const p = isNew ? null : await db.page.findUnique({ where: { id: Number(id) } });
  if (!isNew && !p) notFound();
  const path = p ? pageSlugToPath(p.slug) : null;
  const seo = path ? await getSeo(path) : null;
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://marxayur.com";
  return (
    <ActionForm action={savePage}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <PageHeader
        title={isNew ? "New page" : p!.title}
        description={path ?? "Build the page from sections"}
        back="/admin/pages/"
        actions={path && <LinkBtn href={path} target="_blank" variant="secondary" icon="open_in_new">View page</LinkBtn>}
      />
      <PageEditor
        page={{
          id: p?.id,
          title: p?.title ?? "",
          slug: p?.slug ?? "",
          status: p?.status ?? "DRAFT",
          template: p?.template ?? "default",
          showInSitemap: p?.showInSitemap ?? true,
          sections: (Array.isArray(p?.sections) ? p!.sections : []) as unknown as Section[],
        }}
        seo={toSeoData(seo)}
        canSeo={can(user, "seo.edit")}
        siteUrl={site}
        isHome={p?.slug === ""}
      />
      <FormFooter cancelHref="/admin/pages/" canSave={can(user, isNew ? "pages.create" : "pages.edit")} label="Save page" />
    </ActionForm>
  );
}
