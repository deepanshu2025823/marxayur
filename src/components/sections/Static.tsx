import Image from "next/image";
import { Icon } from "@/components/ui/Icon";
import { cn, telHref, waHref } from "@/lib/utils";
import type {
  CardsSection,
  ChecklistSection,
  CtaSection,
  FaqSection,
  HeroSection,
  Item,
  ProseSection,
  RichTextSection,
  StatsSection,
  StepsSection,
  TableSection,
} from "@/lib/sections";
import { Buttons, Heading, Html, Shell, SmartLink } from "./shared";
import { getLocations } from "@/lib/cms";
import { WhatsAppMenu } from "@/components/site/Widgets";

async function CtaWhatsApp() {
  const locs = await getLocations();
  return <WhatsAppMenu branches={locs.map((l) => ({ slug: l.slug, shortName: l.shortName, whatsapp: l.whatsapp, mobile: l.mobile }))} />;
}

type Ctx = { isFirst: boolean };

/* ───────── Phone chips (used by hero & CTA) ───────── */
async function Phones({ kind, dark }: { kind: "landline" | "mobile" | "whatsapp"; dark?: boolean }) {
  const all = await getLocations();
  // One WhatsApp number for every branch: show it once.
  const shared = kind === "whatsapp" && all.length > 1 && !!all[0].whatsapp && all.every((l) => l.whatsapp === all[0].whatsapp);
  const locs = shared ? all.slice(0, 1) : all;
  return (
    <ul className={cn("mt-6 grid gap-2", shared ? "max-w-xs" : "sm:grid-cols-3")}>
      {locs.map((l) => {
        const num = kind === "landline" ? l.landline || l.mobile : kind === "mobile" ? l.mobile : l.whatsapp || l.mobile;
        if (!num) return null;
        const href = kind === "whatsapp" ? waHref(num) : telHref(num);
        return (
          <li key={l.slug}>
            <a
              href={href}
              target={kind === "whatsapp" ? "_blank" : undefined}
              rel={kind === "whatsapp" ? "noopener noreferrer" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-2xl p-3 transition",
                dark ? "bg-white/10 ring-1 ring-white/15 hover:bg-white/20" : "bg-white shadow-soft ring-1 ring-line hover:ring-brand-300",
              )}
            >
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", kind === "whatsapp" ? "bg-[#1faa53] text-white" : dark ? "bg-gold-600 text-white" : "bg-brand-50 text-brand-700")}>
                <Icon name={kind === "whatsapp" ? "chat" : "call"} />
              </span>
              <span className="min-w-0 text-left">
                <span className={cn("block truncate text-xs", dark ? "text-brand-200" : "text-muted")}>{shared ? "WhatsApp, all branches" : l.shortName}</span>
                <span className="block font-semibold">{num}</span>
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

async function AddressChips() {
  const locs = await getLocations();
  return (
    <ul className="mt-6 flex flex-wrap gap-2">
      {locs.map((l) => (
        <li key={l.slug}>
          <SmartLink href={l.pageHref || "/contact/"} className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-xs font-medium text-ink shadow-soft ring-1 ring-line backdrop-blur hover:ring-brand-300">
            <Icon name="location_on" className="text-brand-600" />
            <span>
              <b>{l.shortName}</b> · {l.shortAddress || l.address}
            </span>
          </SmartLink>
        </li>
      ))}
    </ul>
  );
}

/* ───────── HERO ───────── */
export function Hero({ s, ctx }: { s: HeroSection; ctx: Ctx }) {
  const T = ctx.isFirst ? "h1" : "h2";
  const variant = s.variant || "page";

  if (variant === "cover" && s.image) {
    // Full-width photo with a cream fade from the left (the old marxayur.com hero).
    const [lead, rest] = s.title.includes(" & ") ? [s.title.split(" & ")[0] + " &", s.title.split(" & ").slice(1).join(" & ")] : [s.title, ""];
    return (
      <section id={s.anchor} className="relative isolate flex min-h-[calc(100svh-8rem)] items-center overflow-hidden bg-cream lg:min-h-[calc(100svh-8.25rem)]">
        <Image src={s.image} alt={s.imageAlt || ""} fill priority fetchPriority="high" sizes="100vw" quality={78} className="-z-20 object-cover object-[70%_center] lg:object-right" />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgb(240_237_230/0.94)_0%,rgb(240_237_230/0.8)_60%,rgb(240_237_230/0.35)_100%)] lg:bg-[linear-gradient(to_right,rgb(240_237_230/0.92)_0%,rgb(240_237_230/0.75)_40%,rgb(240_237_230/0.25)_65%,rgb(240_237_230/0)_100%)]" />
        <div className="container-x w-full py-14 sm:py-20 lg:py-24">
          <div className="max-w-[40rem] animate-fade-up">
            {s.eyebrow && (
              <p className="mb-6 inline-flex items-center gap-2 rounded-full bg-[rgb(214_232_216/0.85)] px-4 py-2 text-[13px] font-medium text-[#3a6b40] backdrop-blur-sm sm:mb-7">
                <Icon name="eco" className="text-base" />
                {s.eyebrow}
              </p>
            )}
            <T className="font-display text-[3.25rem] font-bold leading-[1.05] text-ink sm:text-7xl lg:text-[5.5rem]">
              {lead}
              {rest && (
                <>
                  <br />
                  <span className="text-brand-600">{rest}</span>
                </>
              )}
            </T>
            {s.subtitle && <p className="mt-5 text-lg font-semibold text-brand-800">{s.subtitle}</p>}
            {s.text && <Html html={s.text} className="mt-6 max-w-[30rem] text-[15px] font-light leading-[1.75] text-muted sm:text-[17px]" />}
            <Buttons
              buttons={s.buttons}
              className="mt-9 gap-4 [&_.btn]:min-h-[3.25rem] [&_.btn]:rounded-[10px] [&_.btn]:px-8 [&_.btn]:text-[15px] [&_.btn]:hover:-translate-y-0.5 [&_.btn-outline]:border-2 [&_.btn-outline]:text-brand-600"
            />
            {s.showAddresses && <AddressChips />}
            {s.showPhones && <Phones kind={s.showPhones} />}
          </div>
        </div>
      </section>
    );
  }

  if (variant === "split") {
    return (
      <section id={s.anchor} className="relative overflow-hidden bg-gradient-to-br from-grass-50 via-grass-100 to-grass-200 [&_.btn-outline]:bg-white/90 [&_.btn-outline:hover]:bg-brand-700 [&_.btn-outline:hover]:text-white">
        <div className="pointer-events-none absolute -left-40 top-0 size-[32rem] rounded-full bg-white/60 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 bottom-0 size-80 rounded-full bg-grass-200/40 blur-3xl" />
        <div className="container-x relative grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-2 lg:gap-16 lg:py-24">
          <div className="animate-fade-up">
            {s.eyebrow && <p className="eyebrow !text-brand-900">{s.eyebrow}</p>}
            <T className="mt-3 font-display text-[2.6rem] font-bold leading-[1.05] text-ink sm:text-6xl lg:text-7xl">
              {s.title.split(" & ").length > 1 ? (
                <>
                  {s.title.split(" & ")[0]} <span className="text-brand-800">&amp;</span> <span className="italic text-brand-800">{s.title.split(" & ")[1]}</span>
                </>
              ) : (
                s.title
              )}
            </T>
            {s.subtitle && <p className="mt-4 text-lg font-semibold text-brand-900">{s.subtitle}</p>}
            {s.text && <Html html={s.text} className="lead mt-5 max-w-xl !text-ink/85" />}
            <Buttons buttons={s.buttons} className="mt-8" />
            {s.showAddresses && <AddressChips />}
            {s.showPhones && <Phones kind={s.showPhones} />}
          </div>
          {s.image && (
            <div className="relative mx-auto w-full max-w-xl lg:max-w-none">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] shadow-lift sm:aspect-[5/5] lg:rounded-[2.5rem]">
                <Image src={s.image} alt={s.imageAlt || ""} fill priority fetchPriority="high" sizes="(min-width:1024px) 45vw, 100vw" className="object-cover" quality={75} />
              </div>
              {s.stat && (
                <div className="absolute -bottom-5 left-4 flex items-center gap-3 rounded-2xl bg-white p-4 shadow-lift ring-1 ring-line sm:-left-6">
                  <span className="grid size-12 place-items-center rounded-xl bg-gold-50 text-gold-600">
                    <Icon name="workspace_premium" className="text-3xl" />
                  </span>
                  <span>
                    <span className="block font-display text-3xl font-bold text-brand-700">{s.stat.value}</span>
                    <span className="block text-xs font-semibold uppercase tracking-wide text-muted">{s.stat.label}</span>
                  </span>
                </div>
              )}
              <div className="absolute -right-3 -top-3 hidden size-24 rounded-full border-2 border-dashed border-grass-400/70 sm:block" />
            </div>
          )}
        </div>
      </section>
    );
  }

  if (variant === "image-bg" && s.image) {
    return (
      <section id={s.anchor} className="relative isolate overflow-hidden bg-brand-900 text-white">
        <Image src={s.image} alt={s.imageAlt || ""} fill priority sizes="100vw" className="-z-10 object-cover opacity-40" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-brand-900 via-brand-900/80 to-transparent" />
        <div className="container-x py-20 sm:py-28 lg:py-36">
          <div className="max-w-2xl">
            {s.eyebrow && <p className="eyebrow !text-gold-300">{s.eyebrow}</p>}
            <T className="mt-3 font-display text-4xl font-bold leading-tight sm:text-6xl">{s.title}</T>
            {s.subtitle && <p className="mt-4 text-lg text-gold-200">{s.subtitle}</p>}
            {s.text && <Html html={s.text} className="mt-5 text-lg text-brand-100" />}
            <Buttons buttons={s.buttons} className="mt-8" dark />
            {s.showPhones && <Phones kind={s.showPhones} dark />}
          </div>
        </div>
      </section>
    );
  }

  // "page" banner & "center"
  const plain = (s.text || "").replace(/<[^>]+>/g, "");
  // Long intro copy without an image reads badly as one centred block – lay it out in two columns.
  if (!s.image && variant !== "center" && plain.length > 320) {
    return (
      <section id={s.anchor} className="relative overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-brand-900 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:22px_22px]" />
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-gold-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 size-96 rounded-full bg-brand-400/20 blur-3xl" />
        <div className="container-x relative grid gap-8 py-12 sm:py-16 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-14 lg:py-20">
          <div className="animate-fade-up">
            {s.eyebrow && <p className="eyebrow !text-gold-300">{s.eyebrow}</p>}
            <T className="mt-3 font-display text-[2.25rem] font-bold leading-[1.1] sm:text-5xl lg:text-[3.4rem]">{s.title}</T>
            {s.subtitle && <p className="mt-4 text-lg font-medium text-gold-200 sm:text-xl">{s.subtitle}</p>}
            <Buttons buttons={s.buttons} className="mt-8" dark />
            {s.showPhones && <Phones kind={s.showPhones} dark />}
          </div>
          <div className="relative rounded-3xl bg-white/[0.07] p-6 ring-1 ring-white/15 backdrop-blur-sm sm:p-8">
            <span aria-hidden="true" className="absolute -top-5 left-6 grid size-10 place-items-center rounded-full bg-gold-500 text-white shadow-lift">
              <Icon name="format_quote" className="text-2xl" />
            </span>
            <Html html={s.text} className="text-[15px] leading-[1.8] text-brand-50 sm:text-base" />
          </div>
        </div>
        <svg className="relative block h-6 w-full text-white sm:h-10" viewBox="0 0 1440 48" preserveAspectRatio="none" aria-hidden="true">
          <path fill="currentColor" d="M0 48h1440V0c-240 32-480 48-720 48S240 32 0 0v48Z" />
        </svg>
      </section>
    );
  }
  const center = variant === "center" || !s.image;
  return (
    <section id={s.anchor} className="relative overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-brand-900 text-white">
      <div className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:22px_22px]" />
      <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-gold-400/20 blur-3xl" />
      <div className={cn("container-x relative grid items-center gap-10 py-14 sm:py-20", !center && "lg:grid-cols-[1.1fr_0.9fr]")}>
        <div className={cn("animate-fade-up", center && "mx-auto max-w-3xl text-center")}>
          {s.eyebrow && <p className={cn("eyebrow !text-gold-300", center && "justify-center")}>{s.eyebrow}</p>}
          <T className="mt-3 font-display text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">{s.title}</T>
          {s.subtitle && <p className="mt-4 text-lg font-medium text-gold-200 sm:text-xl">{s.subtitle}</p>}
          {s.text && <Html html={s.text} className="mt-5 text-base leading-relaxed text-brand-100 sm:text-lg" />}
          <Buttons buttons={s.buttons} className="mt-8" center={center} dark />
          {s.showPhones && <Phones kind={s.showPhones} dark />}
        </div>
        {!center && s.image && (
          <div className="relative">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem] shadow-2xl ring-4 ring-white/10">
              <Image src={s.image} alt={s.imageAlt || ""} fill priority fetchPriority="high" sizes="(min-width:1024px) 40vw, 100vw" className="object-cover" />
            </div>
            {s.stat && (
              <div className="absolute -bottom-5 left-5 rounded-2xl bg-white px-5 py-3 text-ink shadow-lift">
                <span className="block font-display text-3xl font-bold text-brand-700">{s.stat.value}</span>
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">{s.stat.label}</span>
              </div>
            )}
          </div>
        )}
      </div>
      <svg className="relative block h-6 w-full text-white sm:h-10" viewBox="0 0 1440 48" preserveAspectRatio="none" aria-hidden="true">
        <path fill="currentColor" d="M0 48h1440V0c-240 32-480 48-720 48S240 32 0 0v48Z" />
      </svg>
    </section>
  );
}

/* ───────── RICH TEXT (+image, aside, bullets) ───────── */
export function RichText({ s }: { s: RichTextSection }) {
  const T = s.titleTag || "h2";
  const hasImg = !!s.image;
  const aside = s.aside && (
    <figure className="relative mt-8 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-800 to-brand-900 p-6 text-white shadow-lift sm:p-8">
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:20px_20px]" />
      <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-gold-400/20 blur-3xl" />
      <Icon name="format_quote" className="pointer-events-none absolute -bottom-4 right-4 text-[7rem] text-white/[0.06] sm:text-[9rem]" />
      <div className="relative flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gold-500 text-white shadow-lift ring-4 ring-white/10">
          <Icon name="spa" className="text-2xl" />
        </span>
        {s.aside.title && <h3 className="font-display text-xl font-semibold text-white sm:text-2xl">{s.aside.title}</h3>}
      </div>
      <Html html={s.aside.html} className="relative mt-4 text-[15px] leading-[1.8] text-brand-50 sm:text-base" />
    </figure>
  );
  const bullets = s.bullets?.length ? (
    <ul className="mt-6 grid gap-3 sm:grid-cols-2">
      {s.bullets.map((b, i) => (
        <li key={i} className="flex items-start gap-2.5">
          <Icon name="check_circle" className="mt-0.5 text-brand-600" />
          <span>{b}</span>
        </li>
      ))}
    </ul>
  ) : null;

  // No image: editorial two-column layout – heading on the left, copy + feature card on the right.
  if (!hasImg && s.title) {
    return (
      <Shell id={s.anchor} bg={s.bg}>
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-32">
              {s.eyebrow && <p className="eyebrow">{s.eyebrow}</p>}
              <T className="h-section mt-3 text-balance">{s.title}</T>
              <div aria-hidden="true" className="mt-6 flex items-center gap-3 text-gold-500">
                <span className="h-px w-12 bg-gradient-to-r from-transparent to-gold-400" />
                <Icon name="spa" className="text-xl" />
                <span className="h-px w-12 bg-gradient-to-l from-transparent to-gold-400" />
              </div>
              <Buttons buttons={s.buttons} className="mt-8" />
            </div>
          </div>
          <div className="lg:col-span-7">
            <Html html={s.html} className="prose-ma [&>p:first-child]:text-lg [&>p:first-child]:text-ink sm:[&>p:first-child]:text-xl sm:[&>p:first-child]:leading-[1.7]" />
            {aside}
            {bullets}
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell id={s.anchor} bg={s.bg}>
      <div className={cn("grid items-center gap-10 lg:gap-16", hasImg && "lg:grid-cols-2")}>
        {hasImg && (
          <div className={cn("relative", s.imagePosition === "right" && "lg:order-2")}>
            <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem] shadow-lift">
              <Image src={s.image!} alt={s.imageAlt || s.title || ""} fill sizes="(min-width:1024px) 45vw, 100vw" className="object-cover" loading="lazy" />
            </div>
            {s.badge && (
              <div className="absolute -bottom-6 right-4 rounded-2xl bg-brand-700 px-6 py-4 text-white shadow-lift sm:right-8">
                <span className="block font-display text-4xl font-bold">{s.badge.value}</span>
                <span className="text-xs font-semibold uppercase tracking-wide text-brand-100">{s.badge.label}</span>
              </div>
            )}
            <div className="absolute -left-4 -top-4 -z-0 hidden size-28 rounded-3xl bg-gold-100 lg:block" style={{ zIndex: -1 }} />
          </div>
        )}
        <div className={cn(!hasImg && "mx-auto max-w-3xl")}>
          {s.eyebrow && <p className="eyebrow">{s.eyebrow}</p>}
          {s.title && <T className="h-section mt-3">{s.title}</T>}
          <Html html={s.html} className="prose-ma mt-5" />
          {aside}
          {bullets}
          <Buttons buttons={s.buttons} className="mt-8" />
        </div>
      </div>
    </Shell>
  );
}

/* ───────── CARDS ───────── */
const colsCls: Record<number, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
  5: "sm:grid-cols-2 lg:grid-cols-5",
  6: "sm:grid-cols-3 lg:grid-cols-6",
};

/** Line-art icons (white on transparent) live in /uploads/icons/ and are shown on the brand icon tile, not as photos. */
export const isLineIcon = (src?: string | null) => !!src && src.startsWith("/uploads/icons/");

function IconTile({ src, alt, size = "md" }: { src: string; alt: string; size?: "md" | "sm" }) {
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-800 shadow-[0_10px_24px_-10px_rgb(11_92_55/0.7)] ring-4 ring-brand-50 transition duration-300 group-hover:scale-105",
        size === "md" ? "size-14 sm:mb-6 sm:size-16" : "size-11",
      )}
    >
      <Image src={src} alt={alt} width={64} height={64} className={size === "md" ? "size-9 sm:size-10" : "size-7"} loading="lazy" unoptimized />
    </span>
  );
}

function CardItem({ it, variant, idx, dark }: { it: Item; variant: CardsSection["variant"]; idx: number; dark?: boolean }) {
  const title = it.title && <h3 className={cn("font-display text-xl font-semibold leading-snug", dark ? "text-white" : "text-ink")}>{it.title}</h3>;
  const link = it.href && (
    <SmartLink href={it.href} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:gap-2">
      {it.linkLabel || "Learn more"} <Icon name="arrow_forward" className="text-base transition-all" />
    </SmartLink>
  );
  const list = it.list?.length ? (
    <ul className="mt-3 space-y-1.5 text-sm">
      {it.list.map((l, i) => (
        <li key={i} className="flex gap-2">
          <Icon name="check" className="text-brand-600" />
          {l}
        </li>
      ))}
    </ul>
  ) : null;

  if ((variant === "image" || variant === "pricing") && isLineIcon(it.image) && !it.price) variant = "icon";
  if (variant === "image" || variant === "pricing") {
    return (
      <article className="group flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lift">
        {it.image && (
          <div className="relative aspect-[4/3] overflow-hidden">
            <Image src={it.image} alt={it.imageAlt || it.title || ""} fill sizes="(min-width:1024px) 30vw, (min-width:640px) 50vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" loading="lazy" />
            {it.badge && <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-brand-700 shadow">{it.badge}</span>}
          </div>
        )}
        {(it.title || it.text || it.subtitle || it.meta || it.href || it.list?.length) && <div className="flex flex-1 flex-col p-6">
          {it.meta && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-gold-600">{it.meta}</p>}
          {title}
          {it.subtitle && <p className="mt-1 text-sm font-semibold text-brand-600">{it.subtitle}</p>}
          {it.text && <Html html={it.text} className="mt-3 text-sm leading-relaxed text-muted" />}
          {list}
          {it.price && (
            <p className="mt-4 flex items-center gap-2 border-t border-line pt-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">Price</span>
              <span className="rounded-full bg-gold-600 px-3 py-1 text-sm font-bold text-white">{it.price}</span>
            </p>
          )}
          <div className="mt-auto">{link}</div>
        </div>}
      </article>
    );
  }
  if (variant === "media-left") {
    const long = (it.text || "").replace(/<[^>]+>/g, "").length > 420;
    const id = `ml-${idx}-${(it.title || "").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;
    return (
      <article className="flex h-full flex-col gap-4 rounded-3xl bg-white p-5 shadow-soft ring-1 ring-line transition hover:shadow-lift sm:flex-row sm:items-start sm:gap-5 sm:p-6">
        {it.image ? (
          <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-brand-50 ring-4 ring-brand-50 sm:size-28">
            <Image src={it.image} alt={it.imageAlt || it.title || ""} fill sizes="112px" className="object-cover object-top" loading="lazy" />
          </div>
        ) : (
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
            <Icon name={it.icon || "spa"} className="text-3xl" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {it.title && <h3 className="font-display text-xl font-semibold leading-snug text-ink">{it.title}</h3>}
          {it.subtitle && <p className="mt-0.5 inline-block rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">{it.subtitle}</p>}
          {it.text &&
            (long ? (
              <div className="mt-3">
                <input type="checkbox" id={id} className="peer sr-only" />
                <Html html={it.text} className="line-clamp-6 text-sm leading-relaxed text-muted peer-checked:line-clamp-none" />
                <label htmlFor={id} className="mt-2 inline-flex min-h-9 cursor-pointer items-center gap-1 text-sm font-semibold text-brand-700 peer-checked:hidden peer-focus-visible:outline-2 peer-focus-visible:outline-brand-500">
                  Read full profile <Icon name="expand_more" className="text-lg" />
                </label>
              </div>
            ) : (
              <Html html={it.text} className="mt-3 text-sm leading-relaxed text-muted" />
            ))}
          {link}
        </div>
      </article>
    );
  }
  if (variant === "numbered") {
    return (
      <article className="relative h-full rounded-3xl bg-white p-6 pt-8 shadow-soft ring-1 ring-line">
        <span className="absolute -top-5 left-6 grid size-11 place-items-center rounded-full bg-brand-600 font-display text-lg font-bold text-white shadow-lift ring-4 ring-white">
          {it.number || idx + 1}
        </span>
        {it.meta && <p className="text-xs font-semibold uppercase tracking-wider text-gold-600">{it.meta}</p>}
        {title}
        {it.text && <Html html={it.text} className="mt-2 text-sm leading-relaxed text-muted" />}
      </article>
    );
  }
  if (variant === "compact" || variant === "plain") {
    return (
      <article className={cn("h-full rounded-2xl p-5", variant === "compact" ? "bg-white shadow-soft ring-1 ring-line" : "")}>
        <div className="flex items-center gap-3">
          {isLineIcon(it.image) ? (
            <IconTile src={it.image!} alt={it.imageAlt || ""} size="sm" />
          ) : (it.icon || variant === "compact") && (
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <Icon name={it.icon || "check_circle"} />
            </span>
          )}
          {it.title && <h3 className="text-base font-bold text-ink">{it.title}</h3>}
        </div>
        {it.subtitle && <p className="mt-2 text-sm font-semibold text-brand-600">{it.subtitle}</p>}
        {it.text && <Html html={it.text} className="mt-2 text-sm leading-relaxed text-muted" />}
        {link}
      </article>
    );
  }
  // icon (default)
  return (
    <article
      className={cn(
        "group relative h-full overflow-hidden rounded-3xl p-5 transition duration-300 hover:-translate-y-1 sm:p-7",
        dark ? "bg-white/5 ring-1 ring-white/10 hover:bg-white/10" : "bg-white shadow-soft ring-1 ring-line hover:shadow-lift hover:ring-brand-200",
      )}
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-gradient-to-r from-brand-500 via-brand-600 to-gold-500 transition duration-500 group-hover:scale-x-100" />
      {!it.image && !dark && <Icon name={it.icon || "spa"} className="pointer-events-none absolute -bottom-6 -right-4 text-[7.5rem] text-brand-50 transition duration-500 group-hover:-rotate-6 group-hover:text-brand-100/70" />}
      <div className="relative flex items-start gap-4 sm:block">
        {isLineIcon(it.image) ? (
          <IconTile src={it.image!} alt={it.imageAlt || ""} />
        ) : it.image ? (
          <div className="relative size-14 shrink-0 overflow-hidden rounded-2xl sm:mb-5 sm:size-16">
            <Image src={it.image} alt={it.imageAlt || it.title || ""} fill sizes="64px" className="object-cover" loading="lazy" />
          </div>
        ) : (
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-800 text-white shadow-[0_10px_24px_-10px_rgb(11_92_55/0.7)] ring-4 ring-brand-50 transition duration-300 group-hover:scale-105 sm:mb-6 sm:size-14">
            <Icon name={it.icon || "spa"} className="text-2xl sm:text-[1.75rem]" />
          </span>
        )}
        <div className="min-w-0">
          {it.title && <h3 className={cn("font-display text-lg font-semibold leading-snug sm:text-xl", dark ? "text-white" : "text-ink")}>{it.title}</h3>}
          {it.subtitle && <p className="mt-1 text-sm font-semibold text-brand-600">{it.subtitle}</p>}
          {it.text && <Html html={it.text} className={cn("mt-1.5 text-[15px] leading-relaxed sm:mt-3", dark ? "text-brand-100" : "text-muted")} />}
          {list}
          {link}
        </div>
      </div>
    </article>
  );
}

/** Image-only items (e.g. clinic photos) – a photo mosaic instead of cards with empty bodies. */
const isPhotoOnly = (items: Item[]) => items.length > 0 && items.every((it) => it.image && !it.title && !it.text && !it.subtitle && !it.href && !it.list?.length && !it.meta);

function PhotoMosaic({ items }: { items: Item[] }) {
  const n = items.length;
  const big = n >= 5 || n === 3;
  const four = n >= 4;
  // Fill every row: on the 4-column grid the big tile takes 4 cells, so widen a few tiles
  // (2 cells each) until the total is a multiple of 4. On the 2-column mobile grid only the
  // big tile is enlarged, and an odd leftover tile spans the full row.
  const wide = new Set<number>();
  if (big && four) {
    const need = (4 - ((n + 3) % 4)) % 4;
    for (let k = 0; k < need; k++) wide.add(n - 1 - k * 3);
  }
  const mobileFull = big ? (n + 3) % 2 === 1 : n % 2 === 1;
  return (
    <ul className={cn("grid grid-flow-row-dense auto-rows-[9.5rem] grid-cols-2 gap-3 sm:auto-rows-[12rem] sm:gap-4 lg:auto-rows-[14rem]", four ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
      {items.map((it, i) => {
        const isBig = big && i === 0;
        return (
          <li
            key={i}
            className={cn(
              "group relative overflow-hidden rounded-2xl bg-brand-50 shadow-soft ring-1 ring-line sm:rounded-3xl",
              isBig && "col-span-2 row-span-2",
              wide.has(i) && "lg:col-span-2",
              mobileFull && i === n - 1 && "max-lg:col-span-2",
            )}
          >
            <Image
              src={it.image!}
              alt={it.imageAlt || ""}
              fill
              sizes={isBig || wide.has(i) ? "(min-width:1024px) 50vw, 100vw" : "(min-width:1024px) 25vw, 50vw"}
              className="object-cover transition duration-700 group-hover:scale-105"
              loading="lazy"
            />
            <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent opacity-0 transition group-hover:opacity-100" />
          </li>
        );
      })}
    </ul>
  );
}

/** Centre a lone card on the last row of 2- and 3-column grids. */
export function orphanCls(cols: number, n: number) {
  if (cols === 2) return n % 2 === 1 ? "sm:[&>*:last-child]:col-span-2 sm:[&>*:last-child]:mx-auto sm:[&>*:last-child]:w-[calc(50%-0.75rem)]" : "";
  if (cols === 3)
    return cn(
      n % 2 === 1 && "sm:[&>*:last-child]:col-span-2 sm:[&>*:last-child]:mx-auto sm:[&>*:last-child]:w-[calc(50%-0.75rem)] lg:[&>*:last-child]:col-span-1 lg:[&>*:last-child]:mx-0 lg:[&>*:last-child]:w-auto",
      n % 3 === 1 && "lg:[&>*:last-child]:col-start-2",
    );
  return "";
}

/* Review cards (e.g. branch-specific Google reviews entered as cards) */
const AVATAR = ["bg-brand-700", "bg-[#1d4ed8]", "bg-[#7c3aed]", "bg-[#b45309]", "bg-[#be185d]", "bg-[#0f766e]"];
const hash = (t: string) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

function ReviewCards({ s }: { s: CardsSection }) {
  const m = (s.eyebrow || "").match(/^\s*([^·•|-]+?)\s*[·•|-]\s*based on\s*([\d,]+)\s*reviews?/i);
  const label = m?.[1]?.trim();
  const count = m?.[2];
  return (
    <Shell id={s.anchor} bg={s.bg ?? "cream"}>
      <Heading eyebrow={m ? undefined : s.eyebrow} title={s.title} intro={s.intro} />
      {m && (
        <div className="mx-auto -mt-4 mb-10 flex w-fit flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-white px-6 py-4 shadow-soft ring-1 ring-line sm:-mt-6">
          <span className="text-lg font-extrabold uppercase tracking-wide text-ink">{label}</span>
          <span className="flex text-gold-500" role="img" aria-label="5 out of 5 stars">
            {Array.from({ length: 5 }).map((_, i) => (
              <Icon key={i} name="star" className="text-xl" />
            ))}
          </span>
          <span className="text-sm text-muted">
            Based on <b className="text-ink">{count} reviews</b>
          </span>
        </div>
      )}
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:block sm:columns-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:columns-3">
        {s.items.map((it, i) => {
          const name = it.title || "Client";
          const stars = Math.min(5, (it.badge?.match(/★/g) || []).length || 5);
          const plain = (it.text || "").replace(/<[^>]+>/g, "");
          const long = plain.length > 320;
          const id = `rv-${s.anchor || "c"}-${i}`;
          return (
            <figure key={i} className="relative flex w-[85%] shrink-0 snap-center flex-col rounded-3xl bg-white p-6 shadow-soft ring-1 ring-line transition hover:shadow-lift sm:mb-5 sm:w-auto sm:break-inside-avoid">
              <Icon name="format_quote" className="absolute right-5 top-4 text-5xl text-gold-100" />
              <div className="flex text-gold-500" role="img" aria-label={`${stars} out of 5 stars`}>
                {Array.from({ length: stars }).map((_, k) => (
                  <Icon key={k} name="star" className="text-lg" />
                ))}
              </div>
              {it.text &&
                (long ? (
                  <div className="relative mt-3 flex-1">
                    <input type="checkbox" id={id} className="peer sr-only" />
                    <blockquote className="line-clamp-[7] text-[15px] leading-relaxed text-ink/80 peer-checked:line-clamp-none">
                      <Html html={it.text} />
                    </blockquote>
                    <label htmlFor={id} className="mt-1 inline-flex min-h-9 cursor-pointer items-center gap-0.5 text-sm font-semibold text-brand-700 peer-checked:hidden peer-focus-visible:outline-2 peer-focus-visible:outline-brand-500">
                      Read more <Icon name="expand_more" className="text-lg" />
                    </label>
                  </div>
                ) : (
                  <blockquote className="relative mt-3 flex-1 text-[15px] leading-relaxed text-ink/80">
                    <Html html={it.text} />
                  </blockquote>
                ))}
              <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4">
                {it.image ? (
                  <Image src={it.image} alt="" width={44} height={44} className="size-11 rounded-full object-cover" loading="lazy" />
                ) : (
                  <span aria-hidden="true" className={cn("grid size-11 shrink-0 place-items-center rounded-full text-lg font-semibold uppercase text-white", AVATAR[hash(name) % AVATAR.length])}>
                    {name.trim().slice(0, 1)}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink">{name}</span>
                  {it.subtitle && (
                    <span className="flex items-center gap-1 text-xs text-muted">
                      <Icon name="verified" className="text-sm text-brand-600" /> {it.subtitle}
                    </span>
                  )}
                </span>
              </figcaption>
            </figure>
          );
        })}
      </div>
      <Buttons buttons={s.buttons} className="mt-10" center />
    </Shell>
  );
}

export function Cards({ s }: { s: CardsSection }) {
  if (s.variant === "reviews") return <ReviewCards s={s} />;
  const dark = s.bg === "brand" || s.bg === "dark";
  return (
    <Shell id={s.anchor} bg={s.bg}>
      <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} dark={dark} />
      {(s.variant === "image" || s.variant === "pricing") && isPhotoOnly(s.items) ? (
        <PhotoMosaic items={s.items} />
      ) : (
        <div
          className={cn(
            "grid gap-4 sm:gap-6",
            colsCls[s.columns || 3],
            s.variant === "numbered" && "gap-y-10 pt-4",
            s.variant !== "numbered" && orphanCls(s.columns || 3, s.items.length),
          )}
        >
          {s.items.map((it, i) => (
            <CardItem key={i} it={it} variant={s.variant || "icon"} idx={i} dark={dark} />
          ))}
        </div>
      )}
      <Buttons buttons={s.buttons} className="mt-12" center dark={dark} />
    </Shell>
  );
}

/* ───────── STEPS ───────── */
export function Steps({ s }: { s: StepsSection }) {
  const dark = s.bg === "brand" || s.bg === "dark";
  return (
    <Shell id={s.anchor} bg={s.bg}>
      <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} dark={dark} />
      <ol className={cn("relative grid gap-8", s.items.length >= 5 ? "sm:grid-cols-2 lg:grid-cols-5" : s.items.length === 3 ? "md:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4")}>
        <div className="pointer-events-none absolute left-0 right-0 top-8 hidden h-px border-t-2 border-dashed border-brand-200 lg:block" aria-hidden="true" />
        {s.items.map((it, i) => (
          <li key={i} className="relative flex flex-col items-center text-center">
            <span className="relative z-10 grid size-16 place-items-center rounded-full bg-white font-display text-2xl font-bold text-brand-700 shadow-lift ring-4 ring-brand-100">
              {isLineIcon(it.image) ? (
                <span className="grid size-full place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-800">
                  <Image src={it.image!} alt={it.imageAlt || ""} width={40} height={40} className="size-9" loading="lazy" unoptimized />
                </span>
              ) : it.image ? (
                <span className="relative block size-full overflow-hidden rounded-full">
                  <Image src={it.image} alt={it.imageAlt || it.title || ""} fill sizes="64px" className="object-cover" loading="lazy" />
                </span>
              ) : it.icon ? (
                <Icon name={it.icon} className="text-3xl" />
              ) : (
                it.number || String(i + 1).padStart(2, "0")
              )}
            </span>
            {it.image && <span className="-mt-3 z-20 rounded-full bg-brand-600 px-2 text-xs font-bold text-white">{it.number || i + 1}</span>}
            {it.badge && <span className="mt-4 rounded-full bg-gold-50 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-gold-600 ring-1 ring-gold-100">{it.badge}</span>}
            {it.title && <h3 className={cn(it.badge ? "mt-2" : "mt-5", "font-display text-lg font-semibold", dark ? "text-white" : "text-ink")}>{it.title}</h3>}
            {it.text && <Html html={it.text} className={cn("mt-2 max-w-xs text-sm leading-relaxed", dark ? "text-brand-100" : "text-muted")} />}
          </li>
        ))}
      </ol>
    </Shell>
  );
}

/* ───────── STATS ───────── */
export function Stats({ s }: { s: StatsSection }) {
  return (
    <section id={s.anchor} className="relative bg-brand-800 py-12 text-white sm:py-16">
      <div className="pointer-events-none absolute inset-0 opacity-10 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:24px_24px]" />
      <div className="container-x relative">
        {(s.eyebrow || s.title) && <Heading eyebrow={s.eyebrow} title={s.title} dark />}
        <ul className={cn("grid grid-cols-2 gap-6", s.items.length >= 4 && "lg:grid-cols-4")}>
          {s.items.map((it, i) => (
            <li key={i} className="rounded-2xl bg-white/5 p-5 text-center ring-1 ring-white/10">
              {it.icon && <Icon name={it.icon} className="text-3xl text-gold-400" />}
              <p className="font-display text-4xl font-bold text-white sm:text-5xl">{it.value}</p>
              <p className="mt-1 text-sm font-medium uppercase tracking-wider text-brand-200">{it.label}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ───────── CHECKLIST ───────── */
export function Checklist({ s }: { s: ChecklistSection }) {
  return (
    <Shell id={s.anchor} bg={s.bg}>
      <div className={cn("grid items-center gap-10 lg:gap-16", s.image && "lg:grid-cols-2")}>
        <div>
          {s.eyebrow && <p className="eyebrow">{s.eyebrow}</p>}
          {s.title && <h2 className="h-section mt-3">{s.title}</h2>}
          {s.text && <Html html={s.text} className="prose-ma mt-5" />}
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {s.items.map((it, i) => (
              <li key={i} className="flex items-center gap-3 rounded-xl bg-white p-3.5 font-medium shadow-soft ring-1 ring-line">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-600 text-white">
                  <Icon name="check" className="text-lg" />
                </span>
                {it}
              </li>
            ))}
          </ul>
        </div>
        {s.image && (
          <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem] shadow-lift">
            <Image src={s.image} alt={s.imageAlt || s.title || ""} fill sizes="(min-width:1024px) 45vw, 100vw" className="object-cover" loading="lazy" />
          </div>
        )}
      </div>
    </Shell>
  );
}

/* ───────── FAQ ───────── */
export function Faq({ s }: { s: FaqSection }) {
  return (
    <Shell id={s.anchor} bg={s.bg}>
      <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} />
      <div className="mx-auto max-w-5xl space-y-3">
        {s.items.map((f, i) => (
          <details key={i} className="group rounded-2xl bg-white shadow-soft ring-1 ring-line open:ring-brand-300" open={i === 0}>
            <summary className="flex cursor-pointer list-none items-center gap-4 p-5 text-left font-semibold text-ink sm:p-6 [&::-webkit-details-marker]:hidden">
              <span className="flex-1">{f.q}</span>
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700 transition group-open:rotate-45 group-open:bg-brand-600 group-open:text-white">
                <Icon name="add" />
              </span>
            </summary>
            <Html html={f.a} className="prose-ma px-5 pb-6 text-[15px] sm:px-6" />
          </details>
        ))}
      </div>
    </Shell>
  );
}

/* ───────── CTA ───────── */
export function Cta({ s }: { s: CtaSection }) {
  return (
    <section id={s.anchor} className="px-4 py-12 sm:py-16">
      <div className="relative mx-auto rounded-[2rem] bg-gradient-to-br from-brand-700 via-brand-800 to-brand-900 px-6 py-12 text-center text-white shadow-lift sm:px-12 sm:py-16">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[2rem]">
          <div className="absolute -left-16 -top-16 size-64 rounded-full bg-gold-400/25 blur-3xl" />
          <div className="absolute -bottom-20 -right-10 size-72 rounded-full bg-brand-400/30 blur-3xl" />
        </div>
        <div className="relative z-10 mx-auto max-w-3xl">
          {s.eyebrow && <p className="eyebrow justify-center !text-gold-300">{s.eyebrow}</p>}
          <h2 className="mt-2 font-display text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">{s.title}</h2>
          {s.text && <Html html={s.text} className="mx-auto mt-4 max-w-2xl text-base text-brand-100 sm:text-lg" />}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Buttons buttons={s.buttons} center dark />
            <CtaWhatsApp />
          </div>
          {s.showPhones && <Phones kind={s.showPhones} dark />}
        </div>
      </div>
    </section>
  );
}

/* ───────── PROSE (legal / long text) ───────── */
export function Prose({ s }: { s: ProseSection }) {
  return (
    <Shell id={s.anchor} bg={s.bg} tight>
      <div className="mx-auto max-w-3xl rounded-3xl bg-white sm:p-2">
        {s.title && <h2 className="h-section mb-6">{s.title}</h2>}
        <Html html={s.html} className="prose-ma" />
      </div>
    </Shell>
  );
}

/* ───────── TABLE ───────── */
export function TableBlock({ s }: { s: TableSection }) {
  return (
    <Shell id={s.anchor} bg={s.bg}>
      <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} />
      <div className="overflow-x-auto rounded-2xl shadow-soft ring-1 ring-line">
        <table className="w-full min-w-[560px] bg-white text-left text-sm">
          {s.headers?.length ? (
            <thead className="bg-brand-700 text-white">
              <tr>
                {s.headers.map((h, i) => (
                  <th key={i} scope="col" className="px-4 py-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody className="divide-y divide-line">
            {s.rows.map((r, i) => (
              <tr key={i} className="odd:bg-brand-50/30">
                {r.map((c, j) => (
                  <td key={j} className="px-4 py-3 align-top">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
