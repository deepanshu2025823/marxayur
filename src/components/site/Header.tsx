"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn, telHref } from "@/lib/utils";

export type NavNode = { id: number; label: string; href: string; icon: string | null; subtitle: string | null; newTab: boolean; highlight: boolean; children: NavNode[] };
export type Branch = { slug: string; shortName: string; shortAddress: string | null; address: string; landline: string | null; mobile: string | null; whatsapp: string | null; pageHref: string | null };

export function Header({
  nav,
  branches,
  logo,
  logoAlt,
  siteName,
  cta,
  consultTitle,
}: {
  nav: NavNode[];
  branches: Branch[];
  logo: string;
  logoAlt: string;
  siteName: string;
  cta: { label: string; href: string };
  consultTitle: string;
}) {
  const path = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  // Move focus into the drawer when it opens and back to the menu button when it closes,
  // so focus is never left inside the hidden (inert) drawer.
  useEffect(() => {
    if (open) closeBtn.current?.focus();
    else if (wasOpen.current) menuBtn.current?.focus();
    wasOpen.current = open;
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 12);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  const [prevPath, setPrevPath] = useState(path);
  if (prevPath !== path) {
    setPrevPath(path);
    setOpen(false);
  }
  useEffect(() => {
    document.documentElement.style.overflow = open ? "hidden" : "";
  }, [open]);
  useEffect(() => {
    const f = () => setOpen(true);
    window.addEventListener("ma:open-menu", f);
    return () => window.removeEventListener("ma:open-menu", f);
  }, []);

  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href.replace(/\/?$/, "/")));

  return (
    <>
      <header className={cn("sticky top-0 z-50 transition-all duration-300", scrolled ? "bg-cream/95 shadow-[0_4px_24px_-12px_rgb(44_35_24/0.25)] backdrop-blur-md" : "bg-cream")}>
        <div className={cn("container-x flex items-center gap-4 transition-[height] duration-300", scrolled ? "h-[4.5rem] lg:h-20" : "h-20 lg:h-24")}>
          <Link href="/" className="group flex shrink-0 items-center rounded-full" aria-label={`${siteName} – Home`}>
            <Image
              src={logo}
              alt=""
              width={96}
              height={96}
              priority
              className={cn(
                "rounded-full bg-white shadow-[0_6px_20px_-8px_rgb(0_0_0/0.25)] ring-1 ring-black/5 transition-all duration-300 group-hover:scale-[1.03]",
                scrolled ? "size-14 lg:size-16" : "size-16 lg:size-[5.25rem]",
              )}
            />
          </Link>

          <nav className="ml-auto hidden items-center gap-0.5 lg:flex xl:gap-1" aria-label="Main">
            {nav.map((item) =>
              item.children.length ? (
                <div key={item.id} className="group relative">
                  <Link
                    href={item.href}
                    className={cn("flex items-center gap-0.5 whitespace-nowrap rounded-full px-3 py-2 text-[15px] font-medium transition hover:text-brand-600", active(item.href) ? "text-brand-600" : "text-ink/80")}
                  >
                    {item.label}
                    <Icon name="expand_more" className="text-lg transition group-hover:rotate-180" />
                  </Link>
                  <div className="invisible absolute left-1/2 top-full w-80 -translate-x-1/2 translate-y-2 pt-3 opacity-0 transition-all duration-200 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
                    <ul className="rounded-2xl border border-line bg-white p-2 shadow-lift">
                      {item.children.map((c) => (
                        <li key={c.id}>
                          <Link href={c.href} className="flex items-center gap-3 rounded-xl p-3 transition hover:bg-brand-50">
                            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                              <Icon name={c.icon || "spa"} />
                            </span>
                            <span>
                              <span className="block text-sm font-semibold text-ink">{c.label}</span>
                              {c.subtitle && <span className="block text-xs text-muted">{c.subtitle}</span>}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active(item.href) ? "page" : undefined}
                  className={cn("whitespace-nowrap rounded-full px-3 py-2 text-[15px] font-medium transition hover:text-brand-600", active(item.href) ? "text-brand-600" : "text-ink/80")}
                >
                  {item.label}
                </Link>
              ),
            )}
          </nav>

          <div className="ml-auto flex items-center gap-2 lg:ml-2">
            {/* Client login / manage my booking */}
            <Link
              href="/account/"
              aria-current={active("/account/") ? "page" : undefined}
              title="Log in to view or manage your bookings"
              className={cn("hidden min-h-10 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-2.5 text-[15px] font-medium transition hover:text-brand-600 lg:flex", active("/account/") ? "text-brand-600" : "text-ink/80")}
            >
              <Icon name="account_circle" className="text-[22px] text-brand-600" />
              <span className="hidden xl:inline">My bookings</span>
              <span className="sr-only xl:hidden">My bookings</span>
            </Link>
            {/* Consultation phones */}
            <div className="group relative hidden 2xl:block">
              <button className="flex min-h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-line bg-white px-4 py-2 text-sm font-semibold text-ink shadow-soft transition hover:border-brand-600 hover:text-brand-600">
                <Icon name="call" className="text-brand-600" /> {consultTitle}
                <Icon name="expand_more" className="text-lg transition group-hover:rotate-180" />
              </button>
              <div className="invisible absolute right-0 top-full w-72 translate-y-2 pt-3 opacity-0 transition-all group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
                <ul className="rounded-2xl border border-line bg-white p-2 shadow-lift">
                  {branches.map((b) => (
                    <li key={b.slug}>
                      <a href={telHref(b.landline || b.mobile)} className="flex items-center gap-3 rounded-xl p-3 hover:bg-brand-50">
                        <Icon name="phone_in_talk" className="text-brand-600" />
                        <span>
                          <span className="block text-xs text-muted">{b.shortName}</span>
                          <span className="block text-sm font-semibold">{b.landline || b.mobile}</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <Link href={cta.href} className="btn hidden !min-h-10 whitespace-nowrap !rounded-[10px] bg-brand-600 !px-5 text-white shadow-soft hover:bg-brand-700 sm:inline-flex">
              <Icon name="event_available" /> {cta.label}
            </Link>
            <Link href="/account/" className="grid size-11 place-items-center rounded-full bg-white text-brand-600 shadow-soft ring-1 ring-line lg:hidden" aria-label="My bookings – log in">
              <Icon name="account_circle" />
            </Link>
            <a href={telHref(branches[0]?.landline || branches[0]?.mobile)} className="grid size-11 place-items-center rounded-full bg-white text-brand-600 shadow-soft ring-1 ring-line lg:hidden" aria-label="Call us">
              <Icon name="call" />
            </a>
            <button ref={menuBtn} onClick={() => setOpen(true)} className="grid size-11 place-items-center rounded-full text-ink hover:bg-black/5 lg:hidden" aria-label="Open menu" aria-expanded={open}>
              <Icon name="menu" className="text-[26px]" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      <div className={cn("fixed inset-0 z-[60] lg:hidden", open ? "visible" : "invisible")} inert={!open}>
        <div className={cn("absolute inset-0 bg-ink/40 backdrop-blur-sm transition-opacity", open ? "opacity-100" : "opacity-0")} onClick={() => setOpen(false)} />
        <aside
          className={cn("absolute inset-y-0 right-0 flex w-[88%] max-w-sm flex-col bg-white shadow-2xl transition-transform duration-300", open ? "translate-x-0" : "translate-x-full")}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <Image src={logo} alt={logoAlt || siteName} width={80} height={80} className="size-20 rounded-full shadow-soft ring-1 ring-black/5" />
            <button ref={closeBtn} onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-full hover:bg-gray-100" aria-label="Close menu">
              <Icon name="close" />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Mobile">
            <ul className="space-y-1">
              {nav.map((item) => (
                <li key={item.id}>
                  {item.children.length ? (
                    <details className="group" open={item.children.some((c) => active(c.href))}>
                      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-3 font-semibold hover:bg-brand-50">
                        <Icon name={item.icon || "info"} className="text-brand-600" />
                        {item.label}
                        <Icon name="expand_more" className="ml-auto transition group-open:rotate-180" />
                      </summary>
                      <ul className="ml-6 border-l border-line pl-3">
                        {item.children.map((c) => (
                          <li key={c.id}>
                            <Link href={c.href} className="block rounded-lg px-3 py-2.5 text-sm hover:bg-brand-50">
                              <span className="font-semibold">{c.label}</span>
                              {c.subtitle && <span className="block text-xs text-muted">{c.subtitle}</span>}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : (
                    <Link href={item.href} className={cn("flex items-center gap-3 rounded-xl px-3 py-3 font-semibold", active(item.href) ? "bg-brand-50 text-brand-700" : "hover:bg-brand-50")}>
                      <Icon name={item.icon || "chevron_right"} className="text-brand-600" />
                      {item.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <Link href="/account/" className="mt-4 flex items-center gap-3 rounded-xl border border-line px-3 py-3 font-semibold hover:bg-brand-50">
              <Icon name="account_circle" className="text-brand-600" />
              <span>
                My bookings
                <span className="block text-xs font-normal text-muted">Log in to view, reschedule or cancel</span>
              </span>
              <Icon name="chevron_right" className="ml-auto text-muted" />
            </Link>
            <div className="mt-6 rounded-2xl bg-cream p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-gold-600">{consultTitle}</p>
              <ul className="space-y-2">
                {branches.map((b) => (
                  <li key={b.slug}>
                    <a href={telHref(b.landline || b.mobile)} className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-soft">
                      <Icon name="call" className="text-brand-600" />
                      <span>
                        <span className="block text-xs text-muted">{b.shortName}</span>
                        <span className="block text-sm font-semibold">{b.landline || b.mobile}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
          <div className="pb-safe border-t border-line p-4">
            <Link href={cta.href} className="btn btn-primary w-full">
              <Icon name="event_available" /> {cta.label}
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
