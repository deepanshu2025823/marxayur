import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, Field, Input, PageHeader, Select, Textarea, Toggle } from "@/components/admin/ui";
import { ActionForm } from "@/components/admin/client";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { savePackagePlan } from "../actions";

export const metadata: Metadata = { title: "Package" };

export default async function PackagePlanPage({ params }: PageProps<"/admin/package-plans/[id]">) {
  const { id } = await params;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "services.create" : "services.view");
  const [p, services] = await Promise.all([
    isNew ? null : db.packagePlan.findUnique({ where: { id: Number(id) || 0 } }),
    db.service.findMany({ where: { isActive: true }, select: { id: true, name: true, durationMin: true, price: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ]);
  if (!isNew && !p) notFound();
  const num = (v: unknown) => (v == null ? "" : String(Number(v)));
  return (
    <ActionForm action={savePackagePlan}>
      <PageHeader back="/admin/package-plans/" title={isNew ? "New package" : p!.name} />
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Package">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" name="name" required>
                <Input name="name" defaultValue={p?.name ?? ""} placeholder="Gold Package" required />
              </Field>
              <Field label="What it includes" name="includes" hint="Short line under the name.">
                <Input name="includes" defaultValue={p?.includes ?? ""} placeholder="Full Body Massage + Herbal Bundles with Steam Bath" />
              </Field>
              <Field label="Treatment for each session" name="serviceId" required className="sm:col-span-2" hint="Sets the length of each session and what is booked in the calendar.">
                <Select name="serviceId" defaultValue={p?.serviceId ? String(p.serviceId) : ""} required>
                  <option value="">Choose a treatment…</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.durationMin} min{s.price != null ? ` · £${Number(s.price)} single` : ""}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Description (optional)" name="description" className="sm:col-span-2">
                <Textarea name="description" rows={3} defaultValue={p?.description ?? ""} />
              </Field>
            </div>
          </Card>
          <Card title="Sessions, validity & price">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Number of sessions" name="sessions" required>
                <Input name="sessions" type="number" min={1} max={50} defaultValue={p?.sessions ?? 4} required />
              </Field>
              <Field label="Valid for (months)" name="validityMonths" required hint="Counted from the first session.">
                <Input name="validityMonths" type="number" min={1} max={36} defaultValue={p?.validityMonths ?? 3} required />
              </Field>
              <Field label="For" name="persons">
                <Select name="persons" defaultValue={String(p?.persons ?? 1)}>
                  <option value="1">One person</option>
                  <option value="2">A couple</option>
                </Select>
              </Field>
              <Field label="Package price (£)" name="price" required hint="What the customer pays for the whole package.">
                <Input name="price" type="number" min={0} step="0.01" defaultValue={num(p?.price)} required />
              </Field>
              <Field label="Regular price (£)" name="regularPrice" hint="Optional, shown struck through.">
                <Input name="regularPrice" type="number" min={0} step="0.01" defaultValue={num(p?.regularPrice)} />
              </Field>
              <Field label="Order" name="sortOrder" hint="Lower shows first.">
                <Input name="sortOrder" type="number" defaultValue={p?.sortOrder ?? 0} />
              </Field>
            </div>
          </Card>
        </div>
        <div>
          <Card title="Online booking">
            <Toggle name="isActive" label="Offer in online booking" hint="Customers choose it on the Treatment step." defaultChecked={p?.isActive ?? true} />
          </Card>
        </div>
      </div>
      <FormFooter cancelHref="/admin/package-plans/" canSave={can(user, isNew ? "services.create" : "services.edit")} />
    </ActionForm>
  );
}
