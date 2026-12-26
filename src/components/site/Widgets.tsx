"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/ui/Icon";
import { cn, waHref } from "@/lib/utils";
import { subscribe, type PublicState } from "@/app/(site)/actions";
import { CONSENT } from "@/lib/consent";

/* Newsletter form (footer) */
export function NewsletterForm() {
  const [state, action] = useActionState(subscribe, {} as PublicState);
  return (
    <form action={action} className="mt-4">
      <label htmlFor="nl-email" className="sr-only">Email address</label>
      <div className="flex overflow-hidden rounded-full bg-white/10 ring-1 ring-white/20 focus-within:ring-gold-400">
        <input id="nl-email" name="email" type="email" required placeholder="Your email address" className="min-w-0 flex-1 bg-transparent px-4 py-3 text-sm text-white placeholder:text-brand-200 outline-none" />
        <NlBtn />
      </div>
      <label className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-brand-100">
        <input type="checkbox" name="consent" required className="mt-0.5 size-4 shrink-0 accent-[var(--color-gold-500)]" />
        <span>
          {CONSENT.marketing}{" "}
          <Link href="/privacy-policy/" className="underline hover:text-white">Privacy Policy</Link>
        </span>
      </label>
      {state.message && <p className="mt-2 text-sm text-gold-300" role="status">{state.message}</p>}
      {state.error && <p className="mt-2 text-sm text-red-300" role="alert">{state.error}</p>}
    </form>
  );
}
function NlBtn() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-label="Subscribe" className="m-1 grid size-10 shrink-0 place-items-center rounded-full bg-gold-500 text-white transition hover:bg-gold-600">
      <Icon name={pending ? "hourglass_top" : "send"} />
    </button>
  );
}

const WhatsAppMark = ({ small }: { small?: boolean }) => (
  <svg viewBox="0 0 32 32" className={small ? "size-5" : "size-7"} fill="currentColor" aria-hidden="true">
    <path d="M16.04 3C9.4 3 4 8.36 4 14.97c0 2.11.56 4.17 1.62 5.98L4 29l8.27-1.58a12.1 12.1 0 0 0 3.77.6C22.66 28.02 28 22.66 28 16.04 28 9.42 22.66 3 16.04 3Zm0 22.86c-1.22 0-2.42-.2-3.56-.6l-.25-.09-4.9.94.97-4.75-.16-.25a9.73 9.73 0 0 1-1.5-5.14c0-5.4 4.4-9.8 9.4-9.8 5.5 0 9.84 4.4 9.84 9.87 0 5.46-4.4 9.82-9.84 9.82Zm5.4-7.33c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.6.13-.14.3-.35.44-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.48.71.31 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
  </svg>
);

/* WhatsApp numbers: the main number (shared by every branch) first, then each branch's own mobile. */
export type WaBranch = { slug: string; shortName: string; whatsapp: string | null; mobile?: string | null };
type WaOption = { key: string; title: string; sub: string; number: string };
const WA_TEXT = "Hello Marx Ayur, I would like to book an appointment.";
function waOptions(branches: WaBranch[]): WaOption[] {
  const out: WaOption[] = [];
  const seen = new Set<string>();
  const add = (o: WaOption) => {
    const k = waHref(o.number);
    if (k === "#" || seen.has(k)) return;
    seen.add(k);
    out.push(o);
  };
  const mains = [...new Set(branches.map((b) => b.whatsapp).filter(Boolean))] as string[];
  if (mains.length === 1) add({ key: "main", title: "Main WhatsApp", sub: `All branches · ${mains[0]}`, number: mains[0] });
  for (const b of branches) {
    const n = mains.length === 1 ? b.mobile : b.whatsapp || b.mobile;
    if (n) add({ key: b.slug, title: b.shortName, sub: n, number: n });
  }
  return out;
}

function WaList({ options, onPick }: { options: WaOption[]; onPick?: () => void }) {
  return (
    <ul className="p-2">
      {options.map((o, i) => (
        <li key={o.key} className={cn(i === 1 && options[0].key === "main" && "mt-1 border-t border-line pt-1")}>
          <a href={waHref(o.number, WA_TEXT)} target="_blank" rel="noopener noreferrer" onClick={onPick} className="flex items-center gap-3 rounded-xl p-2.5 text-left text-ink hover:bg-brand-50">
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", o.key === "main" ? "bg-[#1faa53] text-white" : "bg-[#e7f7ed] text-[#1faa53]")}>
              <WhatsAppMark small />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{o.title}</span>
              <span className="block text-xs text-muted">{o.sub}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/* Floating WhatsApp: opens a chooser with the main number and each branch's number */
export function WhatsAppFloat({ branches }: { branches: WaBranch[] }) {
  const [open, setOpen] = useState(false);
  const options = waOptions(branches);
  if (!options.length) return null;
  if (options.length === 1)
    return (
      <a
        href={waHref(options[0].number, WA_TEXT)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="fixed bottom-24 right-4 z-40 grid size-14 place-items-center rounded-full bg-[#1faa53] text-white shadow-lift transition hover:scale-105 lg:bottom-6 lg:right-6"
      >
        <WhatsAppMark />
      </a>
    );
  return (
    <div className="fixed bottom-24 right-4 z-40 lg:bottom-6 lg:right-6">
      {open && (
        <div className="mb-3 w-72 animate-fade-up overflow-hidden rounded-2xl bg-white shadow-lift ring-1 ring-line">
          <p className="bg-[#1faa53] px-4 py-3 text-sm font-semibold text-white">Chat with us on WhatsApp</p>
          <WaList options={options} onPick={() => setOpen(false)} />
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Close WhatsApp chooser" : "Chat on WhatsApp"}
        className="ml-auto grid size-14 place-items-center rounded-full bg-[#1faa53] text-white shadow-lift transition hover:scale-105"
      >
        {open ? <Icon name="close" className="text-[26px]" /> : <WhatsAppMark />}
      </button>
    </div>
  );
}

/* "WhatsApp Us" button with a dropdown of numbers, for call-to-action sections */
export function WhatsAppMenu({ branches }: { branches: WaBranch[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  /* Like the old site: just the branches, each with its own number */
  const all = waOptions(branches);
  const options = all.length > 1 ? all.filter((o) => o.key !== "main") : all;
  if (!options.length) return null;
  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="btn btn-whatsapp"
      >
        <WhatsAppMark small /> WhatsApp Us <Icon name="expand_more" className={cn("transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute left-1/2 top-full z-30 mt-2 w-72 -translate-x-1/2 animate-fade-up overflow-hidden rounded-2xl bg-white text-left shadow-lift ring-1 ring-line">
          <WaList options={options} onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

/* Hides the preloader once the page has loaded (with a hard cap so it never blocks). */
export function PreloaderOff() {
  useEffect(() => {
    const el = document.getElementById("ma-preloader");
    if (!el) return;
    const done = () => el.classList.add("is-done");
    if (document.readyState === "complete") done();
    else window.addEventListener("load", done, { once: true });
    const t = setTimeout(done, 500);
    return () => clearTimeout(t);
  }, []);
  return null;
}

/* PWA: register service worker + install prompt (Android) / instructions (iOS) */
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
export function PwaInstall({ enabled, appName }: { enabled: boolean; appName: string }) {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
    if (!enabled) return;
    const dismissed = localStorage.getItem("ma-pwa-dismissed");
    if (dismissed && Date.now() - Number(dismissed) < 1000 * 60 * 60 * 24 * 14) return;
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
    if (standalone) return;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const h = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
      setTimeout(() => setShow(true), 15000);
    };
    window.addEventListener("beforeinstallprompt", h);
    let t: ReturnType<typeof setTimeout> | undefined;
    if (isIos) {
      t = setTimeout(() => {
        setIos(true);
        setShow(true);
      }, 15000);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", h);
      if (t) clearTimeout(t);
    };
  }, [enabled]);
  if (!show) return null;
  const close = () => {
    localStorage.setItem("ma-pwa-dismissed", String(Date.now()));
    setShow(false);
  };
  return (
    <div className="fixed inset-x-3 bottom-24 z-50 animate-fade-up rounded-2xl bg-white p-4 shadow-lift ring-1 ring-line sm:left-auto sm:right-6 sm:w-96 lg:bottom-6" role="dialog" aria-label="Install app">
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="size-12 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Install {appName}</p>
          {ios && !evt ? (
            <p className="mt-1 text-sm text-muted">
              Tap <Icon name="ios_share" className="text-brand-600" /> <b>Share</b>, then <b>Add to Home Screen</b> <Icon name="add_box" className="text-brand-600" /> to book faster.
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted">Add to your home screen for quick, app-like booking.</p>
          )}
        </div>
        <button onClick={close} aria-label="Dismiss" className="grid size-8 place-items-center rounded-full text-muted hover:bg-gray-100">
          <Icon name="close" />
        </button>
      </div>
      {evt && (
        <button
          className={cn("btn btn-primary mt-3 w-full")}
          onClick={async () => {
            await evt.prompt();
            await evt.userChoice;
            close();
          }}
        >
          <Icon name="install_mobile" /> Install app
        </button>
      )}
    </div>
  );
}

/** Injects admin-provided HTML snippets (verification tags, pixels) and executes their <script>s. */
export function InjectHtml({ html, target = "body" }: { html: string; target?: "head" | "body" }) {
  useEffect(() => {
    if (!html) return;
    const host = target === "head" ? document.head : document.body;
    const frag = document.createRange().createContextualFragment(html);
    const added = Array.from(frag.childNodes);
    host.appendChild(frag);
    return () => added.forEach((n) => n.parentNode?.removeChild(n));
  }, [html, target]);
  return null;
}

/* Announcement popup (e.g. holiday closure) — once per visit, hidden after its last day */
const londonToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
export function AnnouncementPopup({ image, alt, link, until }: { image: string; alt: string; link: string; until: string }) {
  const [open, setOpen] = useState(false);
  const key = `ma-popup:${image}`;
  useEffect(() => {
    if (until && londonToday() > until) return;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {}
    // open only once the image has loaded (never an empty box), and not before the preloader is gone
    let alive = true;
    const start = Date.now();
    const pre = new window.Image();
    pre.onload = () => alive && setTimeout(() => alive && setOpen(true), Math.max(0, 900 - (Date.now() - start)));
    pre.src = image;
    return () => {
      alive = false;
    };
  }, [key, until, image]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  function close() {
    setOpen(false);
    try {
      sessionStorage.setItem(key, "1");
    } catch {}
  }
  if (!open) return null;
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img src={image} alt={alt || "Announcement"} width={864} height={1152} className="block h-auto max-h-[78vh] w-auto max-w-full rounded-2xl object-contain" />;
  return (
    <div role="dialog" aria-modal="true" aria-label={alt || "Announcement"} className="fixed inset-0 z-[90] grid place-items-center bg-ink/60 p-4 backdrop-blur-sm" onClick={close}>
      <div className="relative max-w-[min(92vw,30rem)] rounded-3xl bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {link ? (
          <a href={link} onClick={close}>
            {img}
          </a>
        ) : (
          img
        )}
        <button
          type="button"
          autoFocus
          onClick={close}
          aria-label="Close"
          className="absolute -right-3 -top-3 grid size-10 place-items-center rounded-full bg-white text-ink shadow-lg ring-1 ring-line transition hover:bg-brand-50"
        >
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}
