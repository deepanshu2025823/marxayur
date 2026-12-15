import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { IdProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, Field, Input, PageHeader, Textarea, Toggle } from "@/components/admin/ui";
import { ActionForm, ListField } from "@/components/admin/client";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { jsonArr } from "@/components/admin/cms/server";
import { saveLocation } from "../actions";

export const metadata: Metadata = { title: "Clinic" };

export default async function Page({ params }: IdProps) {
  const { id } = await params;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "locations.create" : "locations.view");
  const r = isNew ? null : await db.location.findUnique({ where: { id: Number(id) } });
  if (!isNew && !r) notFound();
  const t = (name: keyof NonNullable<typeof r>, label: string, hint?: string, req?: boolean, cls?: string) => (
    <Field label={label} name={name as string} hint={hint} required={req} className={cls}>
      <Input name={name as string} defaultValue={(r?.[name] as string | number | null | undefined) ?? ""} required={req} />
    </Field>
  );
  return (
    <ActionForm action={saveLocation}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <PageHeader title={isNew ? "New clinic" : r!.name} back="/admin/locations/" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Identity">
            <div className="grid gap-4 sm:grid-cols-2">
              {t("name", "Branch name", "e.g. Walsall Branch", true)}
              {t("shortName", "Short name", "e.g. Walsall, Birmingham", true)}
              {t("slug", "Slug", "Auto from name if blank")}
              {t("pageHref", "Branch page URL", "/indian-ayurvedic-massage-in-walsall-uk/")}
            </div>
          </Card>
          <Card title="Address">
            <div className="grid gap-4 sm:grid-cols-2">
              {t("address", "Full address", undefined, true, "sm:col-span-2")}
              {t("shortAddress", "Short address", "114 Lichfield Street, WS1 1SZ", false, "sm:col-span-2")}
              {t("city", "City")}
              {t("postcode", "Postcode")}
              {t("lat", "Latitude")}
              {t("lng", "Longitude")}
            </div>
          </Card>
          <Card title="Map">
            <div className="space-y-4">
              <Field label="Google Maps embed" name="mapEmbed" hint="Paste the full <iframe> code or just its src URL.">
                <Textarea name="mapEmbed" rows={3} defaultValue={r?.mapEmbed ?? ""} className="font-mono text-xs" />
              </Field>
              {t("mapLink", "Directions link", "https://maps.google.com/…")}
              {r?.mapEmbed && <iframe src={r.mapEmbed} title="Map preview" className="h-56 w-full rounded-xl border border-line" loading="lazy" />}
            </div>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Contact">
            <div className="space-y-4">
              {t("landline", "Landline")}
              {t("mobile", "Mobile")}
              {t("whatsapp", "WhatsApp number", "Used for Book Appointment buttons")}
              {t("email", "Email")}
              {t("hoursText", "Opening hours text", "Mon–Sun: 10:00 AM – 8:00 PM")}
              <p className="text-xs text-muted">Bookable hours and slot capacity are managed in Hours & Availability.</p>
            </div>
          </Card>
          <Card title="Facilities">
            <ListField name="facilities" label="Facilities" defaultValue={jsonArr(r?.facilities)} placeholder="Free Car Parking" />
          </Card>
          <Card title="Status">
            <Toggle name="isActive" label="Active" defaultChecked={r?.isActive ?? true} hint="Inactive clinics are hidden and can't take bookings." />
          </Card>
        </div>
      </div>
      <FormFooter cancelHref="/admin/locations/" canSave={can(user, isNew ? "locations.create" : "locations.edit")} />
    </ActionForm>
  );
}
