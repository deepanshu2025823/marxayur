import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <AuthShell icon="lock_reset" title="Forgot password?" subtitle="We'll email you a secure link to reset it." footer={<Link href="/admin/login/" className="font-semibold text-brand-700 hover:underline">Back to sign in</Link>}>
      <ForgotForm />
    </AuthShell>
  );
}
