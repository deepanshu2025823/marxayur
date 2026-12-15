import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Badge, Card, Field, Input, PageHeader } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/client";
import { fmtDate } from "@/lib/utils";
import { changePassword, updateProfile } from "./actions";

export const metadata: Metadata = { title: "My profile" };

export default async function Page() {
  const me = await requireUser();
  const u = await db.user.findUniqueOrThrow({ where: { id: me.id }, include: { role: true, location: true } });
  return (
    <>
      <PageHeader title="My profile" icon="person" description="Update your details and password." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Details">
          <ActionForm action={updateProfile} className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone="green">{u.role.name}</Badge>
              {u.location && <Badge tone="blue">{u.location.name}</Badge>}
              {u.lastLoginAt && <Badge>Last sign-in {fmtDate(u.lastLoginAt, { dateStyle: "medium", timeStyle: "short" })}</Badge>}
            </div>
            <Field label="Email" name="email" hint="Contact a Super Admin to change your sign-in email.">
              <Input name="email" defaultValue={u.email} disabled />
            </Field>
            <Field label="Full name" name="name" required>
              <Input name="name" defaultValue={u.name} required autoComplete="name" />
            </Field>
            <Field label="Phone" name="phone">
              <Input name="phone" defaultValue={u.phone ?? ""} autoComplete="tel" />
            </Field>
            <SubmitButton>Save details</SubmitButton>
          </ActionForm>
        </Card>
        <Card title="Change password">
          <ActionForm action={changePassword} resetOnSuccess className="space-y-4">
                <Field label="Current password" name="current" required>
                  <Input name="current" type="password" autoComplete="current-password" required />
                </Field>
                <Field label="New password" name="password" hint="At least 8 characters, with letters and a number." required>
                  <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
                </Field>
                <Field label="Confirm new password" name="confirm" required>
                  <Input name="confirm" type="password" autoComplete="new-password" minLength={8} required />
                </Field>
                <SubmitButton icon="lock_reset">Update password</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
