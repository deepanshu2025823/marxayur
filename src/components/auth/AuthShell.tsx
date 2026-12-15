import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { robotoScope } from "@/lib/fonts";
import hero from "../../../public/uploads/2026/10/Shirodhara.webp";


const FEATURES = [
  { icon: "event_available", title: "Bookings & calendar", text: "Day, week and month views across all clinics." },
  { icon: "admin_panel_settings", title: "Role-based access", text: "Admins, receptionists, doctors and staff — each sees only what they need." },
  { icon: "travel_explore", title: "Content & SEO", text: "Pages, blogs and every SEO field, edited live." },
];

type Panel = "admin" | "doctor";

/** Shared, fully responsive shell for every sign-in / password screen. Typeset in Roboto. */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  panel,
  icon = "lock",
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Shows the Admin / Doctor switch when set. */
  panel?: Panel;
  icon?: string;
}) {
  return (
    <main
      className={cn(robotoScope, "relative min-h-dvh bg-[#f4f7f5] text-ink lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]")}
    >
      {/* ── Brand panel (lg+) ── */}
      <aside className="relative hidden overflow-hidden lg:block">
        <Image src={hero} alt="" fill priority sizes="(min-width: 1024px) 55vw, 16px" placeholder="blur" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-br from-brand-900/95 via-brand-800/85 to-brand-700/60" />
        <div className="relative flex h-full min-h-dvh flex-col justify-between gap-10 p-10 text-white xl:p-14">
          <Link href="/" aria-label="Marx Ayur — back to website" className="block w-fit rounded-full transition hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo.png" alt="Marx Ayur" width={144} height={144} className="size-28 rounded-full bg-white shadow-[0_12px_40px_-8px_rgb(0_0_0/0.45)] ring-4 ring-white/25 xl:size-36" />
          </Link>

          <div className="max-w-lg">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-gold-400/20 px-3 py-1 text-xs font-medium uppercase tracking-[0.14em] text-gold-100 ring-1 ring-gold-300/30">
              <Icon name="spa" className="text-base" /> Management suite
            </p>
            <h2 className="mt-5 max-w-md text-[1.75rem] font-bold leading-tight tracking-tight xl:text-[2rem]">Towards perfect health — run every clinic from one place.</h2>
            <ul className="mt-8 space-y-4">
              {FEATURES.map((f) => (
                <li key={f.icon} className="flex gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/15">
                    <Icon name={f.icon} className="text-[22px] text-gold-300" />
                  </span>
                  <span>
                    <span className="block font-medium">{f.title}</span>
                    <span className="block text-sm text-brand-100/90">{f.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-brand-100/90">
            <span className="inline-flex items-center gap-1.5"><Icon name="location_on" className="text-base" /> Walsall · Northampton · Southall</span>
            <span className="inline-flex items-center gap-1.5"><Icon name="verified_user" className="text-base" /> Secure staff access</span>
          </div>
        </div>
      </aside>

      {/* ── Form side ── */}
      <section className="relative flex min-h-dvh flex-col">
        {/* Mobile / tablet brand header */}
        <div className="relative overflow-hidden bg-brand-800 px-5 pb-24 pt-[max(1.75rem,env(safe-area-inset-top))] text-white sm:pb-28 sm:pt-10 lg:hidden">
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,#1f8b56_0,transparent_55%),radial-gradient(circle_at_90%_90%,#c8923a55_0,transparent_50%)]" />
          <div aria-hidden className="absolute -right-16 -top-16 size-56 rounded-full border border-white/10" />
          <div aria-hidden className="absolute -right-6 -top-6 size-36 rounded-full border border-white/10" />
          <Link
            href="/"
            aria-label="Back to website"
            className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 grid size-11 place-items-center rounded-full text-brand-100 transition hover:bg-white/10"
          >
            <Icon name="public" className="text-[22px]" />
          </Link>
          <div className="relative flex justify-center">
            <Link href="/" aria-label="Marx Ayur — back to website" className="rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/logo.png" alt="Marx Ayur" width={128} height={128} className="size-24 rounded-full bg-white shadow-[0_12px_32px_-8px_rgb(0_0_0/0.45)] ring-4 ring-white/20 sm:size-32" />
            </Link>
          </div>
        </div>

        <div className="relative -mt-16 flex flex-1 items-start justify-center px-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:-mt-20 sm:px-6 lg:mt-0 lg:items-center lg:px-10 lg:py-12">
          <div className="w-full max-w-[440px] animate-fade-up">
            <div className="rounded-[28px] bg-white p-6 shadow-[0_2px_4px_rgb(16_40_28/0.04),0_24px_60px_-20px_rgb(16_40_28/0.25)] ring-1 ring-black/[0.04] sm:p-9 lg:shadow-none lg:ring-0 lg:bg-transparent lg:p-0">
              {panel && <PanelSwitch active={panel} />}

              <span className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                <Icon name={icon} className="text-[28px]" />
              </span>
              <h1 className="mt-5 text-[1.75rem] font-bold leading-tight tracking-tight sm:text-3xl">{title}</h1>
              {subtitle && <p className="mt-2 text-[15px] leading-relaxed text-muted">{subtitle}</p>}

              <div className="mt-7">{children}</div>

              {footer && <div className="mt-8 border-t border-line pt-5 text-center text-sm text-muted">{footer}</div>}
            </div>

            <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-muted">
              <Icon name="shield" className="text-sm" /> Encrypted session · Authorised staff only
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

function PanelSwitch({ active }: { active: Panel }) {
  const items: { key: Panel; label: string; href: string; icon: string }[] = [
    { key: "admin", label: "Admin & staff", href: "/admin/login/", icon: "dashboard" },
    { key: "doctor", label: "Doctor", href: "/doctor/login/", icon: "medical_services" },
  ];
  return (
    <nav aria-label="Choose panel" className="mb-7 grid grid-cols-2 gap-1 rounded-2xl bg-[#eef2ef] p-1">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          aria-current={i.key === active ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-medium transition",
            i.key === active ? "bg-white text-brand-800 shadow-sm ring-1 ring-black/5" : "text-muted hover:text-ink",
          )}
        >
          <Icon name={i.icon} className="text-lg" />
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
