import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, Field, Input, PageHeader, Textarea, Toggle } from "@/components/admin/ui";
import { ActionForm, ImageField, SubmitButton } from "@/components/admin/client";
import { saveService } from "../actions";

export const metadata: Metadata = { title: "Edit service" };

export default async function ServiceEdit({ params }: PageProps<"/admin/services/[id]">) {
  const { id: raw } = await params;
  const isNew = raw === "new";
  const user = await requireUser(isNew ? "services.create" : "services.view");
  const s = isNew ? null : await db.service.findUnique({ where: { id: Number(raw) || 0 } });
  if (!isNew && !s) notFound();
  const cats = await db.service.findMany({ distinct: ["category"], select: { category: true } });
  const editable = can(user, isNew ? "services.create" : "services.edit");
  return (
    <>
      <PageHeader back="/admin/services/" title={isNew ? "Add service" : s!.name} description="Changes appear on the website immediately. Existing bookings keep the price they were booked at." />
      <ActionForm action={saveService}>
        <>
          <fieldset disabled={!editable} className="grid gap-6 xl:grid-cols-3">
            {s && <input type="hidden" name="id" value={s.id} />}
            <div className="space-y-6 xl:col-span-2">
              <Card title="Details">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Service name" name="name" required>
                    <Input name="name" defaultValue={s?.name} required />
                  </Field>
                  <Field label="URL slug" name="slug" hint="Auto-generated from name if empty">
                    <Input name="slug" defaultValue={s?.slug} />
                  </Field>
                  <Field label="Subtitle" name="subtitle" hint='e.g. "Traditional Full Body Massage"'>
                    <Input name="subtitle" defaultValue={s?.subtitle ?? ""} />
                  </Field>
                  <Field label="Category" name="category" required>
                    <Input name="category" list="cats" defaultValue={s?.category ?? "Specialized Therapies"} required />
                    <datalist id="cats">
                      {["Signature Therapies", "Specialized Therapies", "Consultation", ...cats.map((c) => c.category)].filter((v, i, a) => a.indexOf(v) === i).map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </Field>
                  <Field label="Short description" name="shortDesc" className="sm:col-span-2">
                    <Textarea name="shortDesc" rows={2} defaultValue={s?.shortDesc ?? ""} />
                  </Field>
                  <Field label="Full description" name="fullDesc" className="sm:col-span-2">
                    <Textarea name="fullDesc" rows={5} defaultValue={s?.fullDesc ?? ""} />
                  </Field>
                  <Field label="Benefits" name="benefits" className="sm:col-span-2">
                    <Textarea name="benefits" rows={3} defaultValue={s?.benefits ?? ""} />
                  </Field>
                </div>
              </Card>
              <Card title="Duration & pricing">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Duration (minutes)" name="durationMin" required hint="Used for slot capacity checks">
                    <Input type="number" min={5} name="durationMin" defaultValue={s?.durationMin ?? 60} required />
                  </Field>
                  <Field label="Duration label" name="durationLabel" hint='e.g. "45–60 Min"'>
                    <Input name="durationLabel" defaultValue={s?.durationLabel ?? ""} />
                  </Field>
                  <Field label="Price (£)" name="price" hint="Leave empty for price on consultation">
                    <Input type="number" step="0.01" min={0} name="price" defaultValue={s?.price != null ? Number(s.price).toFixed(2) : ""} />
                  </Field>
                  <Field label="Price label" name="priceLabel" hint='Shown when no price, e.g. "Customized"'>
                    <Input name="priceLabel" defaultValue={s?.priceLabel ?? ""} />
                  </Field>
                </div>
              </Card>
            </div>
            <div className="space-y-6">
              <Card title="Visibility">
                <div className="space-y-2">
                  <Toggle name="isActive" label="Active" hint="Inactive services are hidden everywhere" defaultChecked={s?.isActive ?? true} />
                  <Toggle name="isBookable" label="Bookable online" defaultChecked={s?.isBookable ?? true} />
                  <Toggle name="isFeatured" label="Signature therapy" hint="Shown in Signature Therapies" defaultChecked={s?.isFeatured ?? false} />
                  <Toggle name="showOnHome" label="Show on home page" defaultChecked={s?.showOnHome ?? true} />
                </div>
                <Field label="Sort order" name="sortOrder" className="mt-4">
                  <Input type="number" name="sortOrder" defaultValue={s?.sortOrder ?? 0} />
                </Field>
              </Card>
              <Card title="Media & links">
                <div className="space-y-4">
                  <ImageField name="image" label="Image" defaultValue={s?.image} folder="services" />
                  <Field label="Image alt text" name="imageAlt">
                    <Input name="imageAlt" defaultValue={s?.imageAlt ?? ""} />
                  </Field>
                  <Field label="Detail page link" name="detailHref" hint="e.g. /abhyanga-massage-uk/">
                    <Input name="detailHref" defaultValue={s?.detailHref ?? ""} />
                  </Field>
                  <Field label="Badge" name="badge" hint='e.g. "Featured"'>
                    <Input name="badge" defaultValue={s?.badge ?? ""} />
                  </Field>
                </div>
              </Card>
              {editable && <SubmitButton className="w-full">{isNew ? "Create service" : "Save service"}</SubmitButton>}
            </div>
          </fieldset>
        </>
      </ActionForm>
    </>
  );
}
