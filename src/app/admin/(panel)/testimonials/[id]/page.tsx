import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { IdProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, Field, Input, PageHeader, Select, Textarea, Toggle } from "@/components/admin/ui";
import { ActionForm, ImageField } from "@/components/admin/client";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { saveTestimonial } from "../actions";

export const metadata: Metadata = { title: "Edit testimonial" };

export default async function Page({ params }: IdProps) {
  const { id } = await params;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "testimonials.create" : "testimonials.view");
  const r = isNew ? null : await db.testimonial.findUnique({ where: { id: Number(id) } });
  if (!isNew && !r) notFound();
  return (
    <ActionForm action={saveTestimonial}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <PageHeader title={isNew ? "New testimonial" : `Review by ${r!.name}`} back="/admin/testimonials/" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Review">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Client name" name="name" required>
              <Input name="name" defaultValue={r?.name} required />
            </Field>
            <Field label="Rating" name="rating">
              <Select name="rating" defaultValue={String(r?.rating ?? 5)}>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>
                ))}
              </Select>
            </Field>
            <Field label="Source" name="source">
              <Input name="source" defaultValue={r?.source ?? "Google"} />
            </Field>
            <Field label="Date label" name="dateLabel" hint="e.g. 2 months ago">
              <Input name="dateLabel" defaultValue={r?.dateLabel ?? ""} />
            </Field>
            <Field label="Review text" name="text" required className="sm:col-span-2">
              <Textarea name="text" rows={6} defaultValue={r?.text} required />
            </Field>
          </div>
        </Card>
        <div className="space-y-6">
          <Card title="Avatar">
            <ImageField name="avatar" label="Photo" defaultValue={r?.avatar} folder="testimonials" />
          </Card>
          <Card title="Visibility">
            <Toggle name="isActive" label="Active" defaultChecked={r?.isActive ?? true} />
          </Card>
        </div>
      </div>
      <FormFooter cancelHref="/admin/testimonials/" canSave={can(user, isNew ? "testimonials.create" : "testimonials.edit")} />
    </ActionForm>
  );
}
