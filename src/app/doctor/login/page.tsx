import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/AuthForms";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Doctor Panel – Sign in", robots: { index: false, follow: false } };

export default async function DoctorLogin({ searchParams }: PageProps<"/doctor/login">) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(user.roleKey === "DOCTOR" ? "/doctor/" : "/admin/");
  return (
    <AuthShell panel="doctor" icon="medical_services" title="Doctor sign in" subtitle="Sign in to view your assigned appointments." footer={<Link href="/" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"><span className="mi text-base" aria-hidden>arrow_back</span> Back to website</Link>}>
      <LoginForm panel="doctor" next={typeof sp.next === "string" ? sp.next : "/doctor/"} notice={sp.timeout ? "You were signed out after 30 minutes without activity. Please sign in again." : undefined} />
    </AuthShell>
  );
}
