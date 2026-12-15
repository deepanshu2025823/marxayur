import type { Metadata } from "next";
import type { IdProps } from "@/components/admin/cms/types";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, Field, Input, PageHeader, Textarea, Toggle } from "@/components/admin/ui";
import { ActionForm, ImageField } from "@/components/admin/client";
import { IconPicker } from "@/components/admin/cms/IconPicker";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { saveSpeciality } from "../actions";

export const metadata: Metadata = { title: "Edit speciality" };

export default async function Page({ params }: IdProps) {
  const { id } = await params;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "specialities.create" : "specialities.view");
  const r = isNew ? null : await db.speciality.findUnique({ where: { id: Number(id) } });
  if (!isNew && !r) notFound();
  const canSave = can(user, isNew ? "specialities.create" : "specialities.edit");
  return (
    <ActionForm action={saveSpeciality}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <PageHeader title={isNew ? "New speciality" : r!.title} back="/admin/specialities/" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Details">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" name="title" required className="sm:col-span-2">
              <Input name="title" defaultValue={r?.title} required />
            </Field>
            <Field label="Subtitle" name="subtitle" hint="e.g. Bone, Joint & Muscle Care">
              <Input name="subtitle" defaultValue={r?.subtitle ?? ""} />
            </Field>
            <IconPicker name="icon" defaultValue={r?.icon ?? ""} />
            <Field label="Home page summary" name="summary" className="sm:col-span-2">
              <Textarea name="summary" rows={2} defaultValue={r?.summary ?? ""} />
            </Field>
            <Field label="Specialities page description" name="description" className="sm:col-span-2">
              <Textarea name="description" rows={3} defaultValue={r?.description ?? ""} />
            </Field>
            <Field label="Link URL" name="href" hint="/specialities/hair-and-skin/">
              <Input name="href" defaultValue={r?.href ?? ""} />
            </Field>
            <Field label="Link label (accessible text)" name="linkLabel">
              <Input name="linkLabel" defaultValue={r?.linkLabel ?? ""} />
            </Field>
          </div>
        </Card>
        <div className="space-y-6">
          <Card title="Image">
            <div className="space-y-4">
              <ImageField name="image" label="Card image" defaultValue={r?.image} folder="specialities" />
              <Field label="Image alt text" name="imageAlt">
                <Input name="imageAlt" defaultValue={r?.imageAlt ?? ""} />
              </Field>
            </div>
          </Card>
          <Card title="Visibility">
            <div className="space-y-2">
              <Toggle name="isActive" label="Active" defaultChecked={r?.isActive ?? true} />
              <Toggle name="showOnHome" label="Show on home page" defaultChecked={r?.showOnHome ?? true} />
            </div>
          </Card>
        </div>
      </div>
      <FormFooter cancelHref="/admin/specialities/" canSave={canSave} />
    </ActionForm>
  );
}
