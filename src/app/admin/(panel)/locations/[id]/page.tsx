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
import { apiConfigured, serviceAccountEmail } from "@/lib/gcal";
import { CalendarTest } from "./CalendarTest";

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
          <Card title="Google Calendar sync">
            <div className="space-y-4 text-sm">
              <p className="text-muted">
                Link this clinic&apos;s Google Calendar so appointments booked elsewhere (Justdial, phone, walk-ins) block those times online, and website
                bookings appear in the same calendar.
              </p>
              <Field label="Google Calendar ID" name="gcalId" hint="Two-way sync. Google Calendar → Settings → this calendar → “Integrate calendar” → Calendar ID (often the Gmail address).">
                <Input name="gcalId" defaultValue={r?.gcalId ?? ""} placeholder="clinic@gmail.com" />
              </Field>
              {apiConfigured() ? (
                <p className="rounded-xl bg-brand-50 px-3 py-2 text-brand-800">
                  Share the calendar with <strong className="select-all break-all">{serviceAccountEmail()}</strong> and choose “Make changes to events”.
                </p>
              ) : (
                <p className="rounded-xl bg-gold-50 px-3 py-2 text-gold-600">Two-way sync needs the Google service account to be set up on the server. Until then, use the read-only iCal address below.</p>
              )}
              <Field label="Secret address in iCal format (read-only)" name="gcalIcalUrl" hint="Alternative when two-way sync isn't set up: existing appointments block those times online. Google Calendar → Settings → this calendar → “Secret address in iCal format”. Keep it private.">
                <Input name="gcalIcalUrl" defaultValue={r?.gcalIcalUrl ?? ""} placeholder="https://calendar.google.com/calendar/ical/…/private-…/basic.ics" className="font-mono text-xs" />
              </Field>
              {r && (r.gcalId || r.gcalIcalUrl) && <CalendarTest id={r.id} />}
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
              <p className="text-xs text-muted">Bookable hours and slot capacity are managed in Hours, Leave & Blocks.</p>
            </div>
          </Card>
          <Card title="Facilities">
            <ListField name="facilities" label="Facilities" defaultValue={jsonArr(r?.facilities)} placeholder="Free Car Parking" />
          </Card>
          <Card title="Status">
            <Toggle name="isActive" label="Active" defaultChecked={r?.isActive ?? true} hint="Inactive clinics are hidden and can't take bookings." />
            <Toggle name="bookingEnabled" label="Takes online bookings" defaultChecked={r?.bookingEnabled ?? true} hint="Turn off to remove this clinic from the booking form (the clinic page stays on the website)." />
            <Field label="Last date for bookings" name="bookingUntil" hint="Leave empty for no end date. No bookings (online or from admin) can be made for any day after this date.">
              <Input type="date" name="bookingUntil" defaultValue={r?.bookingUntil ? r.bookingUntil.toISOString().slice(0, 10) : ""} />
            </Field>
            <Field label="Booking note" name="bookingNote" hint="Shown on the booking form next to this clinic (or, when online booking is off, as the reason). Max 500 characters.">
              <Textarea name="bookingNote" rows={3} maxLength={500} defaultValue={r?.bookingNote ?? ""} placeholder="e.g. Closed for refurbishment until 10 January – please book at Northampton." />
            </Field>
          </Card>
        </div>
      </div>
      <FormFooter cancelHref="/admin/locations/" canSave={can(user, isNew ? "locations.create" : "locations.edit")} />
    </ActionForm>
  );
}
