import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/AuthForms";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(user.roleKey === "DOCTOR" ? "/doctor/" : "/admin/");
  return (
    <AuthShell panel="admin" icon="dashboard" title="Welcome back" subtitle="Sign in to the Marx Ayur management panel." footer={<Link href="/" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"><span className="mi text-base" aria-hidden>arrow_back</span> Back to website</Link>}>
      <LoginForm panel="admin" next={typeof sp.next === "string" ? sp.next : undefined} notice={sp.reset ? "Password updated. Please sign in." : sp.timeout ? "You were signed out after 30 minutes without activity. Please sign in again." : undefined} />
    </AuthShell>
  );
}
