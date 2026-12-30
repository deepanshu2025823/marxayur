import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { IdProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, Field, Input, PageHeader, Select, Textarea, Toggle } from "@/components/admin/ui";
import { ActionForm, ImageField, ListField } from "@/components/admin/client";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { jsonArr } from "@/components/admin/cms/server";
import { saveTeamMember } from "../actions";
import { PractitionerHours, type Hours } from "./PractitionerHours";

export const metadata: Metadata = { title: "Team member" };

export default async function Page({ params }: IdProps) {
  const { id } = await params;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "team.create" : "team.view");
  const [r, locations, users] = await Promise.all([
    isNew ? null : db.teamMember.findUnique({ where: { id: Number(id) } }),
    db.location.findMany({ orderBy: { sortOrder: "asc" } }),
    db.user.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true, role: { select: { name: true } } } }),
  ]);
  if (!isNew && !r) notFound();
  return (
    <ActionForm action={saveTeamMember}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <PageHeader title={isNew ? "New team member" : r!.name} back="/admin/team/" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Profile">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" name="name" required>
                <Input name="name" defaultValue={r?.name} required />
              </Field>
              <Field label="Slug" name="slug" hint="Auto from name if blank">
                <Input name="slug" defaultValue={r?.slug} />
              </Field>
              <Field label="Role / title" name="role" required hint="e.g. Ayurveda Physician">
                <Input name="role" defaultValue={r?.role} required />
              </Field>
              <Field label="Experience" name="experience" hint="e.g. 16+ years">
                <Input name="experience" defaultValue={r?.experience ?? ""} />
              </Field>
              <Field label="Biography" name="bio" className="sm:col-span-2">
                <Textarea name="bio" rows={5} defaultValue={r?.bio ?? ""} />
              </Field>
            </div>
          </Card>
          <Card title="Working days, hours & bookings" subtitle="Untick a day for a regular day off; set times if they start late or leave early. Used by online booking and the calendar.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Male or female" name="gender" hint="Male customers are booked with male practitioners, female customers with female practitioners.">
                <Select name="gender" defaultValue={r?.gender ?? ""}>
                  <option value="">Not set</option>
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                </Select>
              </Field>
              <Field label="Email for appointments" name="notifyEmail" hint="New, moved and cancelled appointments are sent here. Empty = the linked login's email.">
                <Input name="notifyEmail" type="email" defaultValue={r?.notifyEmail ?? ""} />
              </Field>
              <Toggle name="isBookable" label="Takes bookings" hint="Also needs “Show on website”." defaultChecked={r?.isBookable ?? true} />
            </div>
            <PractitionerHours value={(r?.weekHours as Hours) ?? null} />
            <p className="mt-3 text-xs text-muted">For leave and single days off, use Hours, Leave &amp; Blocks → Block dates / times.</p>
          </Card>
          <Card title="Credentials">
            <div className="grid gap-5 sm:grid-cols-2">
              <ListField name="qualifications" label="Qualifications (short)" defaultValue={jsonArr(r?.qualifications)} placeholder="BAMS" />
              <ListField name="specialisations" label="Specialisation tags" defaultValue={jsonArr(r?.specialisations)} placeholder="Panchakarma" />
              <ListField name="education" label="Education (detailed)" defaultValue={jsonArr(r?.education)} placeholder="BAMS — College name" />
              <ListField name="expertise" label="Areas of expertise" defaultValue={jsonArr(r?.expertise)} placeholder="Women's health" />
            </div>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Photo">
            <ImageField name="photo" label="Portrait" defaultValue={r?.photo} folder="team" />
          </Card>
          <Card title="Clinic & login">
            <div className="space-y-4">
              <Field label="Clinic / branch" name="locationId">
                <Select name="locationId" defaultValue={r?.locationId ? String(r.locationId) : ""}>
                  <option value="">— none —</option>
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Linked user account" name="userId" hint="Link a Doctor login so this practitioner sees their calendar in the Doctor Panel.">
                <Select name="userId" defaultValue={r?.userId ? String(r.userId) : ""}>
                  <option value="">— none —</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>{u.name} · {u.role.name} ({u.email})</option>
                  ))}
                </Select>
              </Field>
              <Toggle name="isActive" label="Show on website" defaultChecked={r?.isActive ?? true} />
            </div>
          </Card>
        </div>
      </div>
      <FormFooter cancelHref="/admin/team/" canSave={can(user, isNew ? "team.create" : "team.edit")} />
    </ActionForm>
  );
}
