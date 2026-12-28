import Link from "next/link";
import Image from "next/image";
import { Icon } from "@/components/ui/Icon";
import { NewsletterForm } from "./Widgets";
import { telHref } from "@/lib/utils";
import type { GeneralSettings } from "@/lib/settings";

type L = {
  slug: string;
  shortName: string;
  address: string;
  landline: string | null;
  mobile: string | null;
  whatsapp: string | null;
  email: string | null;
  pageHref?: string | null;
  mapLink?: string | null;
};
type M = { id: number; label: string; href: string; newTab: boolean };

const heading = "font-sans text-xs font-bold uppercase tracking-[0.18em] text-gold-300";
const linkCls = "group inline-flex min-h-9 items-center gap-1.5 text-sm text-brand-100 transition hover:text-white";

function LinkList({ items }: { items: M[] }) {
  return (
    <ul className="mt-4 space-y-0.5">
      {items.map((m) => (
        <li key={m.id}>
          <Link href={m.href} target={m.newTab ? "_blank" : undefined} className={linkCls}>
            <Icon name="chevron_right" className="text-base text-gold-500 transition group-hover:translate-x-0.5" />
            {m.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Footer({ g, quick, legal, locations }: { g: GeneralSettings; quick: M[]; legal: M[]; locations: L[] }) {
  const year = new Date().getFullYear();
  return (
    <footer className="relative overflow-hidden bg-brand-900 text-brand-100">
      <div className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full bg-brand-700/40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -left-40 size-96 rounded-full bg-gold-500/10 blur-3xl" />

      <div className="container-x relative">
        {/* Booking strip */}
        <div className="flex flex-col items-start gap-5 border-b border-white/10 py-10 sm:flex-row sm:items-center sm:justify-between lg:py-12">
          <div>
            <p className="font-serif text-2xl text-white sm:text-3xl">Ready to begin your healing journey?</p>
            <p className="mt-1.5 text-sm text-brand-200">Book online in a minute at any of our {locations.length || ""} clinics.</p>
          </div>
          <Link href="/book/" className="btn shrink-0 bg-gold-600 text-white hover:bg-gold-700">
            <Icon name="event_available" /> Book an Appointment
          </Link>
        </div>

        {/* Main grid */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-12 lg:gap-8 lg:py-14">
          <div className="col-span-2 lg:col-span-4">
            <Link href="/" className="inline-flex items-center gap-4 rounded-full" aria-label={`${g.siteName} – Home`}>
              <Image src={g.logo} alt="" width={80} height={80} className="size-16 rounded-full bg-white shadow-lift ring-4 ring-white/10 sm:size-20" />
              <span className="font-serif text-2xl text-white">{g.siteName}</span>
            </Link>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-brand-200">{g.footerAbout}</p>
            {g.footerNote && (
              <p className="mt-4 flex max-w-md items-start gap-2 text-xs leading-relaxed text-brand-200">
                <Icon name="verified_user" className="text-base text-gold-400" /> {g.footerNote}
              </p>
            )}
            {g.socials?.length > 0 && (
              <ul className="mt-6 flex gap-2">
                {g.socials.map((s) => (
                  <li key={s.href}>
                    <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label} className="grid size-10 place-items-center rounded-full bg-white/10 ring-1 ring-white/10 transition hover:bg-gold-500 hover:ring-gold-500">
                      <Icon name={s.icon || "link"} />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <nav aria-label="Quick links" className="lg:col-span-2">
            <h2 className={heading}>Quick Links</h2>
            <LinkList items={quick} />
          </nav>

          <nav aria-label="Policies" className="lg:col-span-2">
            <h2 className={heading}>Policies</h2>
            <LinkList items={legal} />
            <Link href="/account/" className={`${linkCls} mt-3`}>
              <Icon name="manage_accounts" className="text-base text-gold-500" />
              Manage my booking
            </Link>
          </nav>

          {g.newsletter.enabled && (
            <div className="col-span-2 lg:col-span-4">
              <h2 className={heading}>{g.newsletter.title}</h2>
              <p className="mt-4 text-sm leading-relaxed text-brand-200">{g.newsletter.text}</p>
              <NewsletterForm />
            </div>
          )}
        </div>

        {/* Clinics */}
        {locations.length > 0 && (
          <div className="border-t border-white/10 py-12 lg:py-14">
            <h2 className={heading}>Our Clinics</h2>
            <ul className={`mt-6 grid gap-4 sm:grid-cols-2 ${locations.length >= 3 ? "md:grid-cols-3" : ""}`}>
              {locations.map((l) => (
                <li key={l.slug} className="flex flex-col rounded-2xl bg-white/5 p-5 ring-1 ring-white/10 transition hover:bg-white/[0.08]">
                  <p className="flex items-center gap-2 font-semibold text-white">
                    <Icon name="location_on" className="text-lg text-gold-400" />
                    {l.pageHref ? (
                      <Link href={l.pageHref} className="hover:text-gold-300">
                        {l.shortName}
                      </Link>
                    ) : (
                      l.shortName
                    )}
                  </p>
                  {l.mapLink ? (
                    <a href={l.mapLink} target="_blank" rel="noopener noreferrer" className="mt-2 text-sm leading-relaxed text-brand-200 hover:text-white">
                      {l.address}
                    </a>
                  ) : (
                    <p className="mt-2 text-sm leading-relaxed text-brand-200">{l.address}</p>
                  )}
                  <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-3 text-sm">
                    {l.landline && (
                      <a href={telHref(l.landline)} className="inline-flex min-h-8 items-center gap-1.5 hover:text-gold-300">
                        <Icon name="call" className="text-base text-gold-500" />
                        {l.landline}
                      </a>
                    )}
                    {l.mobile && (
                      <a href={telHref(l.mobile)} className="inline-flex min-h-8 items-center gap-1.5 hover:text-gold-300">
                        <Icon name="smartphone" className="text-base text-gold-500" />
                        {l.mobile}
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Bottom bar — right padding on desktop keeps it clear of the floating WhatsApp button */}
      <div className="relative border-t border-white/10">
        <div className="container-x flex flex-col items-center gap-2 py-6 pb-28 text-xs text-brand-200 sm:flex-row sm:justify-between lg:pb-6 lg:pr-28">
          <p>{g.copyright.replace("{year}", String(year))}</p>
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
