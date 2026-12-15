import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { IdProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { getSeo } from "@/lib/seo-admin";
import { Card, Field, Input, LinkBtn, PageHeader, Select, Textarea, Toggle } from "@/components/admin/ui";
import { ActionForm, ImageField, RichTextField } from "@/components/admin/client";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { JsonRepeater } from "@/components/admin/cms/inputs";
import { SeoFields } from "@/components/admin/cms/SeoFields";
import { toSeoData } from "@/components/admin/cms/seo-data";
import { savePost } from "../actions";

export const metadata: Metadata = { title: "Edit post" };

function localDT(d: Date) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 16);
}

export default async function Page({ params }: IdProps) {
  const { id } = await params;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "posts.create" : "posts.view");
  const [p, cats] = await Promise.all([isNew ? null : db.post.findUnique({ where: { id: Number(id) } }), db.category.findMany({ orderBy: { sortOrder: "asc" } })]);
  if (!isNew && !p) notFound();
  const seo = p ? await getSeo(`/${p.slug}/`) : null;
  const imgs = p ? [...p.content.matchAll(/<img[^>]*>/gi)].map((m) => ({ alt: /alt=["']([^"']*)["']/i.exec(m[0])?.[1] ?? null })) : [];
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://marxayur.com";
  return (
    <ActionForm action={savePost}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <PageHeader title={isNew ? "New post" : p!.title} back="/admin/posts/" actions={p && <LinkBtn href={`/${p.slug}/`} target="_blank" variant="secondary" icon="open_in_new">View</LinkBtn>} />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <div className="space-y-4">
              <Field label="Title (H1)" name="title" required>
                <Input name="title" defaultValue={p?.title} required className="text-base font-semibold" />
              </Field>
              <Field label="URL slug" name="slug" hint={`${site}/<slug>/ — leave blank to generate. Changing a published slug adds a 301 redirect.`}>
                <Input name="slug" defaultValue={p?.slug} />
              </Field>
              <Field label="Excerpt" name="excerpt" hint="Shown on blog cards; used as fallback meta description.">
                <Textarea name="excerpt" rows={3} defaultValue={p?.excerpt ?? ""} />
              </Field>
              <RichTextField name="content" label="Content" defaultValue={p?.content ?? ""} minHeight={420} />
            </div>
          </Card>
          <Card title="FAQs (adds FAQPage schema)">
            <JsonRepeater name="faqs" label="Questions" fields={[{ k: "q", label: "Question", wide: true }, { k: "a", label: "Answer", type: "textarea" }]} defaultValue={Array.isArray(p?.faqs) ? (p!.faqs as Record<string, unknown>[]) : []} addLabel="Add question" />
          </Card>
          {can(user, "seo.edit") && (
            <Card title="SEO">
              <SeoFields path={p ? `/${p.slug}/` : "/new-post/"} seo={toSeoData(seo)} h1={p?.title ?? ""} images={imgs} fallbackTitle={p?.title} fallbackDescription={p?.excerpt ?? ""} siteUrl={site} />
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card title="Publish">
            <div className="space-y-4">
              <Field label="Status" name="status">
                <Select name="status" defaultValue={p?.status ?? "DRAFT"}>
                  <option value="DRAFT">Draft</option>
                  <option value="PUBLISHED">Published</option>
                  <option value="ARCHIVED">Archived</option>
                </Select>
              </Field>
              <Field label="Publish date" name="publishedAt">
                <Input name="publishedAt" type="datetime-local" defaultValue={localDT(p?.publishedAt ?? new Date())} />
              </Field>
              <Toggle name="isFeatured" label="Featured post" defaultChecked={p?.isFeatured} />
            </div>
          </Card>
          <Card title="Cover image">
            <div className="space-y-4">
              <ImageField name="coverImage" label="Image" defaultValue={p?.coverImage} folder="blog" />
              <Field label="Alt text" name="coverAlt">
                <Input name="coverAlt" defaultValue={p?.coverAlt ?? ""} />
              </Field>
            </div>
          </Card>
          <Card title="Details">
            <div className="space-y-4">
              <Field label="Category" name="categoryId">
                <Select name="categoryId" defaultValue={p?.categoryId ? String(p.categoryId) : ""}>
                  <option value="">— none —</option>
                  {cats.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Tags" name="tags" hint="Comma separated">
                <Input name="tags" defaultValue={p?.tags ?? ""} />
              </Field>
              <Field label="Author" name="author">
                <Input name="author" defaultValue={p?.author ?? ""} />
              </Field>
              <Field label="Reading time (min)" name="readMinutes" hint="Blank = auto">
                <Input name="readMinutes" type="number" min={1} defaultValue={p?.readMinutes ?? ""} />
              </Field>
            </div>
          </Card>
        </div>
      </div>
      <FormFooter cancelHref="/admin/posts/" canSave={can(user, isNew ? "posts.create" : "posts.edit")} />
    </ActionForm>
  );
}
