import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { AuthShell } from "@/components/auth/AuthShell";
import { TwoFactorForm } from "@/components/auth/AuthForms";
import { readPendingLogin } from "@/lib/auth";
import { db } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { newTotpSecret, otpauthUrl } from "@/lib/totp";

export const metadata: Metadata = { title: "Two-factor sign-in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function TwoFactorPage() {
  const pending = await readPendingLogin();
  if (!pending) redirect("/admin/login/");
  const user = await db.user.findUnique({ where: { id: pending.uid }, select: { email: true, totpEnabledAt: true } });
  if (!user) redirect("/admin/login/");
  const panel = pending.panel === "doctor" ? "doctor" : "admin";
  const back = (
    <Link href={panel === "doctor" ? "/doctor/login/" : "/admin/login/"} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
      <span className="mi text-base" aria-hidden>arrow_back</span> Use a different account
    </Link>
  );

  if (user.totpEnabledAt)
    return (
      <AuthShell panel={panel} icon="verified_user" title="Enter your code" subtitle="Open your authenticator app and enter the 6-digit code for Marx Ayur." footer={back}>
        <TwoFactorForm />
      </AuthShell>
    );

  // Only reached when REQUIRE_2FA=1 makes two-factor compulsory: set it up now.
  const secret = newTotpSecret();
  const qr = await QRCode.toDataURL(otpauthUrl(secret, user.email), { margin: 1, width: 220 });
  return (
    <AuthShell panel={panel} icon="verified_user" title="Turn on two-factor sign-in" subtitle="Adds a code from your phone to every sign-in, to keep client health records safe." footer={back}>
      <ol className="mb-6 space-y-3 text-sm text-ink">
        <li>
          <span className="font-semibold">1.</span> Install <span className="font-semibold">Google Authenticator</span> or <span className="font-semibold">Microsoft Authenticator</span> on your phone.
        </li>
        <li>
          <span className="font-semibold">2.</span> In the app, tap <span className="font-semibold">+</span> and scan this QR code:
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code for your authenticator app" width={220} height={220} className="mx-auto mt-3 rounded-xl ring-1 ring-line" />
          <span className="mt-2 block text-center text-xs text-muted">
            Can&apos;t scan? Enter this key: <span className="select-all break-all font-mono text-ink">{secret.replace(/(.{4})/g, "$1 ").trim()}</span>
          </span>
        </li>
        <li>
          <span className="font-semibold">3.</span> Enter the 6-digit code the app shows.
        </li>
      </ol>
      <TwoFactorForm setup={encrypt(secret) ?? ""} />
    </AuthShell>
  );
}
