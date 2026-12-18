"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import type { NavGroup } from "@/lib/admin-nav";
import { Toaster } from "./client";
import { NavProgress } from "./NavProgress";

type U = { name: string; email: string; roleName: string; avatar: string | null };
type BottomItem = { href: string; label: string; icon: string };

const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

export function AdminShell({
  nav,
  bottom,
  user,
  badges = {},
  canCreateBooking = false,
  preloader = true,
  children,
}: {
  nav: NavGroup[];
  bottom: BottomItem[];
  user: U;
  /** Counts shown next to nav items, keyed by href. */
  badges?: Record<string, number>;
  canCreateBooking?: boolean;
  /** Show the top loading bar while pages load (Settings → General → Admin panel preloader). */
  preloader?: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const [prevPath, setPrevPath] = useState(path);
  if (prevPath !== path) {
    setPrevPath(path);
    setOpen(false);
    setSearch(false);
  }
  const isActive = (href: string) => (href === "/admin/" ? path === "/admin" || path === "/admin/" : path.startsWith(href));
  const flat = nav.flatMap((g) => g.items.map((i) => ({ href: i.href, label: i.label, icon: i.icon, group: g.label })));
  const current = flat.find((i) => isActive(i.href));

  // ⌘K / Ctrl+K opens search; Esc closes overlays.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch((s) => !s);
      } else if (e.key === "Escape") {
        setOpen(false);
        setSearch(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Lock page scroll while the drawer or search is open.
  useEffect(() => {
    document.documentElement.style.overflow = open || search ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [open, search]);

  const totalAlerts = Object.values(badges).reduce((a, b) => a + b, 0);

  const Sidebar = (
    <nav className="flex h-full flex-col" aria-label="Admin">
      <div className="flex items-center justify-center px-5 pb-4 pt-6">
        <Link href="/admin/" aria-label="Marx Ayur — dashboard" className="rounded-full transition hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.png" alt="Marx Ayur" width={96} height={96} className="size-24 rounded-full bg-white shadow-[0_10px_30px_-10px_rgb(0_0_0/0.5)] ring-4 ring-white/15" />
        </Link>
      </div>
      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={() => setSearch(true)}
          className="flex h-11 w-full items-center gap-2.5 rounded-xl bg-white/[0.07] px-3 text-sm text-brand-100/80 ring-1 ring-white/10 transition hover:bg-white/[0.12] hover:text-white"
        >
          <Icon name="search" className="text-xl" />
          <span className="flex-1 text-left">Search…</span>
          <kbd className="rounded-md bg-white/10 px-1.5 py-0.5 font-sans text-[11px] text-brand-100">Ctrl K</kbd>
        </button>
      </div>
      <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 pb-6 pt-2">
        {nav.map((g) => (
          <div key={g.label}>
            <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-brand-300/70">{g.label}</p>
            <ul className="space-y-0.5">
              {g.items.map((i) => {
                const active = isActive(i.href);
                const n = badges[i.href];
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[14px] transition",
                        active ? "bg-white font-medium text-brand-800 shadow-sm" : "text-brand-100/90 hover:bg-white/[0.08] hover:text-white",
                      )}
                    >
                      <Icon name={i.icon} className={cn("text-[21px]", active ? "text-brand-700" : "text-brand-200/80 group-hover:text-white")} />
                      <span className="flex-1 truncate">{i.label}</span>
                      {n ? (
                        <span className={cn("min-w-6 rounded-full px-1.5 py-0.5 text-center text-[11px] font-medium leading-4", active ? "bg-brand-700 text-white" : "bg-gold-400 text-brand-900")}>
                          {n > 99 ? "99+" : n}
                          <span className="sr-only"> need attention</span>
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Link href="/" target="_blank" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-brand-100/90 hover:bg-white/[0.08] hover:text-white">
          <Icon name="open_in_new" className="text-xl" /> View website
        </Link>
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh bg-[#f3f6f4] text-ink">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:shadow-lift">
        Skip to content
      </a>
      {preloader && (
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
      )}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] bg-gradient-to-b from-brand-800 to-brand-900 lg:block">{Sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="drawer-in absolute inset-y-0 left-0 w-[300px] max-w-[86%] bg-gradient-to-b from-brand-800 to-brand-900 shadow-2xl">
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="absolute right-2 top-[max(0.5rem,env(safe-area-inset-top))] z-10 grid size-11 place-items-center rounded-full text-brand-100 hover:bg-white/10">
              <Icon name="close" />
            </button>
            {Sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-30 border-b border-line/80 bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
          <div className="flex h-16 items-center gap-2 px-3 sm:px-6 lg:px-8">
            <button className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-gray-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Icon name="menu" />
            </button>
            <div className="min-w-0">
              <p className="hidden text-xs text-muted sm:block">{current?.group ?? "Admin"}</p>
              <p className="truncate text-[15px] font-medium leading-tight sm:text-base">{current?.label ?? "Admin"}</p>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              <button onClick={() => setSearch(true)} className="grid size-11 place-items-center rounded-xl text-muted hover:bg-gray-100 hover:text-ink lg:hidden" aria-label="Search">
                <Icon name="search" />
              </button>
              {flat.some((i) => i.href === "/admin/enquiries/") && (
                <Link
                  href="/admin/enquiries/?status=NEW"
                  className="relative grid size-11 place-items-center rounded-xl text-muted hover:bg-gray-100 hover:text-ink"
                  aria-label={badges["/admin/enquiries/"] ? `${badges["/admin/enquiries/"]} new enquiries` : "Enquiries"}
                >
                  <Icon name={badges["/admin/enquiries/"] ? "notifications_active" : "notifications_none"} />
                  {badges["/admin/enquiries/"] ? <span className="absolute right-2.5 top-2.5 size-2.5 rounded-full bg-red-500 ring-2 ring-white" /> : null}
                </Link>
              )}
              {canCreateBooking && (
                <Link
                  href="/admin/bookings/new/"
                  className="hidden h-10 items-center gap-1.5 rounded-xl bg-brand-700 px-4 text-sm font-medium text-white shadow-[0_6px_16px_-6px_rgb(11_92_55/0.6)] transition hover:bg-brand-800 sm:inline-flex"
                >
                  <Icon name="add" className="text-xl" /> New booking
                </Link>
              )}
              <UserMenu user={user} />
            </div>
          </div>
        </header>
        <main id="admin-main" className="mx-auto max-w-[1600px] px-3 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden" aria-label="Quick navigation">
        <BottomBar items={bottom} isActive={isActive} onMore={() => setOpen(true)} fab={canCreateBooking} alerts={totalAlerts} />
      </nav>

      {search && <CommandPalette items={flat} canCreateBooking={canCreateBooking} onClose={() => setSearch(false)} />}
      <Toaster />
    </div>
  );
}

function BottomBar({ items, isActive, onMore, fab, alerts }: { items: BottomItem[]; isActive: (h: string) => boolean; onMore: () => void; fab: boolean; alerts: number }) {
  const left = items.slice(0, fab ? 2 : 3);
  const right = fab ? items.slice(2, 3) : [];
  const cell = (b: BottomItem) => {
    const active = isActive(b.href);
    return (
      <li key={b.href}>
        <Link href={b.href} aria-current={active ? "page" : undefined} className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", active ? "text-brand-700" : "text-muted")}>
          <span className={cn("grid h-7 w-12 place-items-center rounded-full transition", active && "bg-brand-50")}>
            <Icon name={b.icon} className="text-[22px]" />
          </span>
          {b.label}
        </Link>
      </li>
    );
  };
  const cols = left.length + right.length + 1 + (fab ? 1 : 0);
  return (
    <ul className="grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
      {left.map(cell)}
      {fab && (
        <li className="flex justify-center">
          <Link href="/admin/bookings/new/" aria-label="New booking" className="-mt-5 grid size-14 place-items-center rounded-full bg-brand-700 text-white shadow-[0_10px_24px_-8px_rgb(11_92_55/0.7)] ring-4 ring-white">
            <Icon name="add" className="text-[28px]" />
          </Link>
        </li>
      )}
      {right.map(cell)}
      <li>
        <button onClick={onMore} className="relative flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted">
          <span className="relative grid h-7 w-12 place-items-center rounded-full">
            <Icon name="apps" className="text-[22px]" />
            {alerts > 0 && <span className="absolute right-2 top-0.5 size-2.5 rounded-full bg-red-500 ring-2 ring-white" />}
          </span>
          More
        </button>
      </li>
    </ul>
  );
}

function UserMenu({ user }: { user: U }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="flex items-center gap-2 rounded-xl p-1 transition hover:bg-gray-100 sm:pr-2">
        {user.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatar} alt="" className="size-9 rounded-full object-cover" />
        ) : (
          <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-sm font-medium text-white">{initials(user.name)}</span>
        )}
        <span className="hidden max-w-40 text-left sm:block">
          <span className="block truncate text-sm font-medium leading-tight">{user.name}</span>
          <span className="block truncate text-xs text-muted">{user.roleName}</span>
        </span>
        <Icon name="expand_more" className={cn("hidden text-muted transition sm:block", open && "rotate-180")} />
        <span className="sr-only">Account menu</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-line bg-white py-1.5 shadow-lift">
          <div className="border-b border-line px-4 pb-3 pt-2">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <Link role="menuitem" href="/admin/profile/" onClick={() => setOpen(false)} className="mt-1 flex min-h-11 items-center gap-3 px-4 text-sm hover:bg-gray-50">
            <Icon name="person_outline" className="text-xl text-muted" /> My profile
          </Link>
          <Link role="menuitem" href="/" target="_blank" onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-3 px-4 text-sm hover:bg-gray-50">
            <Icon name="open_in_new" className="text-xl text-muted" /> View website
          </Link>
          <form action="/api/auth/logout/" method="post" className="mt-1 border-t border-line pt-1">
            <button role="menuitem" className="flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm text-red-600 hover:bg-red-50">
              <Icon name="logout" className="text-xl" /> Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

type PaletteItem = { href: string; label: string; icon: string; group: string };

function CommandPalette({ items, canCreateBooking, onClose }: { items: PaletteItem[]; canCreateBooking: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const all = useMemo<PaletteItem[]>(() => {
    const has = (h: string) => items.some((i) => i.href === h);
    return [
      ...(canCreateBooking ? [{ href: "/admin/bookings/new/", label: "New booking", icon: "add_circle_outline", group: "Actions" }] : []),
      ...(has("/admin/customers/") ? [{ href: "/admin/customers/new/", label: "Add customer", icon: "person_add_alt", group: "Actions" }] : []),
      ...(has("/admin/posts/") ? [{ href: "/admin/posts/new/", label: "Write a blog post", icon: "edit_note", group: "Actions" }] : []),
      ...items,
    ];
  }, [items, canCreateBooking]);
  const term = q.trim().toLowerCase();
  const results = term ? all.filter((i) => `${i.label} ${i.group}`.toLowerCase().includes(term)) : all;
  const canSearchBookings = items.some((i) => i.href === "/admin/bookings/") && term.length >= 2;
  const sel = Math.min(idx, Math.max(results.length - 1, 0));
  const go = (href: string) => {
    onClose();
    router.push(href);
  };
  const bookingSearch = `/admin/bookings/?q=${encodeURIComponent(q.trim())}`;
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-3 pt-[8vh] sm:p-6 sm:pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search admin">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-xl animate-fade-up overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Icon name="search" className="text-xl text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIdx((i) => Math.min(i + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIdx((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (results[sel]) go(results[sel].href);
                else if (canSearchBookings) go(bookingSearch);
              }
            }}
            placeholder="Search pages, actions or a booking…"
            aria-label="Search"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={results[sel] ? `pal-${sel}` : undefined}
            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-gray-400"
          />
          <button onClick={onClose} className="rounded-md border border-line px-1.5 py-0.5 text-[11px] text-muted hover:bg-gray-50">
            Esc
          </button>
        </div>
        <ul id="palette-list" role="listbox" className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
          {results.map((r, i) => (
            <li key={r.href + r.label} id={`pal-${i}`} role="option" aria-selected={i === sel}>
              <button
                onMouseEnter={() => setIdx(i)}
                onClick={() => go(r.href)}
                className={cn("flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm", i === sel ? "bg-brand-50 text-brand-800" : "hover:bg-gray-50")}
              >
                <Icon name={r.icon} className={cn("text-xl", i === sel ? "text-brand-700" : "text-muted")} />
                <span className="flex-1">{r.label}</span>
                <span className="text-xs text-muted">{r.group}</span>
              </button>
            </li>
          ))}
          {canSearchBookings && (
            <li>
              <button onClick={() => go(bookingSearch)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-brand-700 hover:bg-gray-50">
                <Icon name="manage_search" className="text-xl" />
                <span className="flex-1">Search bookings for “{q.trim()}”</span>
                <span className="text-xs text-muted">Name, mobile or ref</span>
              </button>
            </li>
          )}
          {results.length === 0 && !canSearchBookings && <li className="px-3 py-8 text-center text-sm text-muted">No matches for “{q}”</li>}
        </ul>
        <div className="hidden items-center gap-4 border-t border-line px-4 py-2.5 text-[11px] text-muted sm:flex">
          <span>
            <kbd className="rounded border border-line px-1">↑</kbd> <kbd className="rounded border border-line px-1">↓</kbd> to move
          </span>
          <span>
            <kbd className="rounded border border-line px-1">Enter</kbd> to open
          </span>
          <span>
            <kbd className="rounded border border-line px-1">Esc</kbd> to close
          </span>
        </div>
      </div>
    </div>
  );
}
