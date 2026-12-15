import Link from "next/link";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: PageProps<"/admin/reset-password">) {
  const sp = await searchParams;
  return (
    <AuthShell icon="password" title="Choose a new password" subtitle="Use a strong password you don't use anywhere else." footer={<Link href="/admin/login/" className="font-medium text-brand-700 hover:underline">Back to sign in</Link>}>
      <ResetForm token={typeof sp.token === "string" ? sp.token : ""} />
    </AuthShell>
  );
}
