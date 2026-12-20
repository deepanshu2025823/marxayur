import Link from "next/link";
import Image from "next/image";
import { Icon } from "@/components/ui/Icon";
import { NewsletterForm } from "./Widgets";
import { telHref, waHref } from "@/lib/utils";
import type { GeneralSettings } from "@/lib/settings";

type L = { slug: string; shortName: string; address: string; landline: string | null; mobile: string | null; whatsapp: string | null; email: string | null };
type M = { id: number; label: string; href: string; newTab: boolean };

export function Footer({ g, quick, legal, locations }: { g: GeneralSettings; quick: M[]; legal: M[]; locations: L[] }) {
  const year = new Date().getFullYear();
  const wa = locations.find((l) => l.whatsapp)?.whatsapp;
  return (
    <footer className="relative overflow-hidden bg-brand-900 text-brand-100">
      <div className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full bg-brand-700/40 blur-3xl" />
      <div className="container-x relative grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-12 lg:py-20">
        <div className="lg:col-span-4">
          <Link href="/" className="inline-block rounded-full" aria-label={`${g.siteName} – Home`}>
            <Image src={g.logo} alt="" width={112} height={112} className="size-24 rounded-full bg-white shadow-lift ring-4 ring-white/10 sm:size-28" />
          </Link>
          <p className="mt-5 text-sm leading-relaxed text-brand-200">{g.footerAbout}</p>
          <p className="mt-4 flex gap-2 rounded-xl bg-white/5 p-3 text-xs leading-relaxed text-brand-200 ring-1 ring-white/10">
            <Icon name="verified_user" className="text-gold-400" /> {g.footerNote}
          </p>
          {g.socials?.length > 0 && (
            <ul className="mt-5 flex gap-2">
              {g.socials.map((s) => (
                <li key={s.href}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label} className="grid size-10 place-items-center rounded-full bg-white/10 transition hover:bg-gold-500">
                    <Icon name={s.icon || "link"} />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-2">
          <h2 className="font-sans text-sm font-bold uppercase tracking-widest text-white">Quick Links</h2>
          <ul className="mt-5 space-y-1">
            {quick.map((m) => (
              <li key={m.id}>
                <Link href={m.href} target={m.newTab ? "_blank" : undefined} className="inline-flex min-h-9 items-center gap-1.5 text-sm transition hover:translate-x-1 hover:text-gold-300">
                  <Icon name="chevron_right" className="text-base text-gold-500" />
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
          <h2 className="mt-8 font-sans text-sm font-bold uppercase tracking-widest text-white">Policies</h2>
          <ul className="mt-5 space-y-1">
            {legal.map((m) => (
              <li key={m.id}>
                <Link href={m.href} className="inline-flex min-h-9 items-center gap-1.5 text-sm transition hover:translate-x-1 hover:text-gold-300">
                  <Icon name="chevron_right" className="text-base text-gold-500" />
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-3">
          <h2 className="font-sans text-sm font-bold uppercase tracking-widest text-white">Contact Us</h2>
          {wa && (
            <a href={waHref(wa)} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-white hover:text-gold-300">
              <Icon name="chat" className="text-[#4ade80]" /> WhatsApp {wa}
            </a>
          )}
          <ul className="mt-5 space-y-5">
            {locations.map((l) => (
              <li key={l.slug} className="text-sm">
                <p className="font-semibold text-white">{l.shortName}</p>
                <p className="mt-1 text-brand-200">{l.address}</p>
                <p className="mt-1 flex flex-wrap gap-x-2">
                  {l.landline && (
                    <a href={telHref(l.landline)} className="inline-flex min-h-8 items-center hover:text-gold-300">
                      {l.landline}
                    </a>
                  )}
                  {l.landline && l.mobile && <span aria-hidden="true" className="self-center">|</span>}
                  {l.mobile && (
                    <a href={telHref(l.mobile)} className="inline-flex min-h-8 items-center hover:text-gold-300">
                      {l.mobile}
                    </a>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </div>

        {g.newsletter.enabled && (
          <div className="lg:col-span-3">
            <h2 className="font-sans text-sm font-bold uppercase tracking-widest text-white">{g.newsletter.title}</h2>
            <p className="mt-5 text-sm text-brand-200">{g.newsletter.text}</p>
            <NewsletterForm />
            <Link href="/book/" className="btn mt-6 w-full bg-gold-600 text-white hover:bg-gold-700 sm:w-auto">
              <Icon name="event_available" /> Book an Appointment
            </Link>
          </div>
        )}
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col items-center gap-3 py-6 pb-28 text-xs text-brand-200 sm:flex-row sm:justify-between lg:pb-6">
          <p>{g.copyright.replace("{year}", String(year))}</p>
          <Link href="/account/" className="inline-flex min-h-8 items-center hover:text-gold-300">
            Manage my booking
          </Link>
          {g.credit?.label &&
            (g.credit.href ? (
              <a href={g.credit.href} target="_blank" rel="noopener noreferrer" className="hover:text-gold-300">
                {g.credit.label}
              </a>
            ) : (
              <p>{g.credit.label}</p>
            ))}
        </div>
      </div>
    </footer>
  );
}
