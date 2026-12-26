import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getCurrentUser } from "@/lib/auth";
import { Icon } from "@/components/ui/Icon";
import { robotoScope } from "@/lib/fonts";
import { IdleGuard } from "@/components/admin/IdleGuard";
import { IDLE_MINUTES } from "@/lib/idle";

export const metadata: Metadata = { title: { default: "Doctor Panel", template: "%s · Doctor Panel" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function DoctorLayout({ children }: LayoutProps<"/doctor">) {
  const user = await getCurrentUser();
  if (!user) redirect("/doctor/login/");
  if (!can(user, "bookings.view_own")) redirect(user.roleKey === "DOCTOR" ? "/doctor/login/" : "/admin/");
  return (
    <div className={`${robotoScope} min-h-dvh bg-[#f3f6f4]`}>
      <IdleGuard minutes={IDLE_MINUTES} loginPath="/doctor/login/" />
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-4">
          <Link href="/doctor/" aria-label="Marx Ayur — Doctor Panel home" className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo.png" alt="Marx Ayur" width={48} height={48} className="size-12 rounded-full ring-1 ring-line" />
            <span className="hidden rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 sm:inline">Doctor Panel</span>
          </Link>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-right sm:block">
              <span className="block text-sm font-semibold leading-tight">{user.name}</span>
              <span className="block text-xs text-muted">{user.roleName} · read-only</span>
            </span>
            <form action="/doctor/logout/" method="post">
              <button className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-semibold hover:bg-gray-50" aria-label="Sign out">
                <Icon name="logout" /> <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] px-4 py-6">{children}</main>
    </div>
  );
}
