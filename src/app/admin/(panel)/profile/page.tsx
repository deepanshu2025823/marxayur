import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { CalendarFeedCard } from "@/components/calendar/CalendarFeedCard";
import { Badge, Card, Field, Input, PageHeader } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/client";
import { fmtDate } from "@/lib/utils";
import QRCode from "qrcode";
import { encrypt } from "@/lib/crypto";
import { newTotpSecret, otpauthUrl } from "@/lib/totp";
import { changePassword, disableTwoFactor, enableTwoFactor, updateProfile } from "./actions";

export const metadata: Metadata = { title: "My profile" };

export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await requireUser();
  const u = await db.user.findUniqueOrThrow({ where: { id: me.id }, include: { role: true, location: true } });
  // A fresh secret for the "turn on" form; it is only saved once the user proves it with a code.
  const secret = u.totpEnabledAt ? null : newTotpSecret();
  const qr = secret ? await QRCode.toDataURL(otpauthUrl(secret, u.email), { margin: 1, width: 200 }) : null;
  return (
    <>
      <PageHeader title="My profile" icon="person" description="Update your details, password and two-factor sign-in." />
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
        <Card
          title="Two-factor sign-in"
          className="lg:col-span-2"
          actions={u.totpEnabledAt ? <Badge tone="green">On since {fmtDate(u.totpEnabledAt, { dateStyle: "medium" })}</Badge> : <Badge>Off</Badge>}
        >
          {u.totpEnabledAt ? (
            <ActionForm action={disableTwoFactor} resetOnSuccess className="max-w-md space-y-4">
              <p className="text-sm text-muted">Every sign-in asks for the 6-digit code from your authenticator app. To turn it off, confirm your password.</p>
              <Field label="Current password" name="current" required>
                <Input name="current" type="password" autoComplete="current-password" required />
              </Field>
              <SubmitButton icon="gpp_bad">Turn off two-factor sign-in</SubmitButton>
            </ActionForm>
          ) : (
            <div className="grid gap-6 md:grid-cols-[auto_1fr] md:items-start">
              <div className="text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr!} alt="QR code for your authenticator app" width={200} height={200} className="mx-auto rounded-xl ring-1 ring-line" />
                <p className="mt-2 max-w-[220px] text-xs text-muted">
                  Can&apos;t scan? Key: <span className="select-all break-all font-mono text-ink">{secret!.replace(/(.{4})/g, "$1 ").trim()}</span>
                </p>
              </div>
              <ActionForm action={enableTwoFactor} className="max-w-md space-y-4">
                <p className="text-sm text-muted">
                  Optional, but recommended: after this, signing in needs your password <span className="font-semibold text-ink">and</span> a code from your phone.
                </p>
                <ol className="space-y-1.5 text-sm text-ink">
                  <li>1. Install Google Authenticator or Microsoft Authenticator on your phone.</li>
                  <li>2. In the app, tap + and scan this QR code.</li>
                  <li>3. Enter the 6-digit code the app shows.</li>
                </ol>
                <input type="hidden" name="setup" value={encrypt(secret!) ?? ""} />
                <Field label="6-digit code" name="code" required>
                  <Input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required placeholder="123456" />
                </Field>
                <SubmitButton icon="verified_user">Turn on two-factor sign-in</SubmitButton>
              </ActionForm>
            </div>
          )}
        </Card>
        <CalendarFeedCard userId={me.id} className="lg:col-span-2" />
      </div>
    </>
  );
}
