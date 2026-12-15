import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { IdProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, Field, Input, PageHeader, Textarea } from "@/components/admin/ui";
import { ActionForm } from "@/components/admin/client";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { SeoFields } from "@/components/admin/cms/SeoFields";
import { toSeoData } from "@/components/admin/cms/seo-data";
import { getSeo } from "@/lib/seo-admin";
import { saveCategory } from "../actions";

export const metadata: Metadata = { title: "Category" };

export default async function Page({ params }: IdProps) {
  const { id } = await params;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "categories.create" : "categories.view");
  const r = isNew ? null : await db.category.findUnique({ where: { id: Number(id) } });
  if (!isNew && !r) notFound();
  const seo = r ? await getSeo(`/category/${r.slug}/`) : null;
  return (
    <ActionForm action={saveCategory}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <PageHeader title={isNew ? "New category" : r!.name} back="/admin/categories/" />
      <div className="space-y-6">
        <Card title="Details" className="max-w-3xl">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" name="name" required>
              <Input name="name" defaultValue={r?.name} required />
            </Field>
            <Field label="Slug" name="slug" hint="Leave blank to generate from name">
              <Input name="slug" defaultValue={r?.slug} />
            </Field>
            <Field label="Description" name="description" className="sm:col-span-2">
              <Textarea name="description" defaultValue={r?.description ?? ""} />
            </Field>
          </div>
        </Card>
        {can(user, "seo.edit") && r && (
          <Card title="SEO">
            <SeoFields path={`/category/${r.slug}/`} seo={toSeoData(seo)} fallbackTitle={r.name} fallbackDescription={r.description ?? ""} h1={r.name} />
          </Card>
        )}
      </div>
      <FormFooter cancelHref="/admin/categories/" canSave={can(user, isNew ? "categories.create" : "categories.edit")} />
    </ActionForm>
  );
}
