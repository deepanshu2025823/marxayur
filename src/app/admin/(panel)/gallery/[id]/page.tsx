import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { IdProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, Field, Input, PageHeader, Toggle } from "@/components/admin/ui";
import { ActionForm, ImageField } from "@/components/admin/client";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { saveGalleryImage } from "../actions";

export const metadata: Metadata = { title: "Gallery image" };

export default async function Page({ params }: IdProps) {
  const { id } = await params;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "gallery.create" : "gallery.view");
  const r = isNew ? null : await db.galleryImage.findUnique({ where: { id: Number(id) } });
  if (!isNew && !r) notFound();
  return (
    <ActionForm action={saveGalleryImage}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <PageHeader title={isNew ? "Add image" : "Edit image"} back="/admin/gallery/" />
      <Card className="max-w-2xl">
        <div className="space-y-4">
          <ImageField name="url" label="Image" defaultValue={r?.url} folder="gallery" />
          <Field label="Alt text" name="alt" hint="Describe the photo for accessibility and SEO.">
            <Input name="alt" defaultValue={r?.alt ?? ""} />
          </Field>
          <Field label="Caption" name="caption">
            <Input name="caption" defaultValue={r?.caption ?? ""} />
          </Field>
          <Field label="Category (filter tab)" name="category">
            <Input name="category" defaultValue={r?.category ?? "Our Centre"} />
          </Field>
          <Toggle name="isActive" label="Active" defaultChecked={r?.isActive ?? true} />
        </div>
      </Card>
      <FormFooter cancelHref="/admin/gallery/" canSave={can(user, isNew ? "gallery.create" : "gallery.edit")} />
    </ActionForm>
  );
}
