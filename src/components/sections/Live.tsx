import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cn, fmtDate, formatGBP, telHref, waHref } from "@/lib/utils";
import { getGallery, getLocations, getPosts, getServices, getSpecialities, getTeam, getTestimonials } from "@/lib/cms";
import type {
  GallerySection,
  LocationsSection,
  MapsSection,
  PostsSection,
  ServicesSection,
  SpecialitiesSection,
  TeamSection,
  TestimonialsSection,
} from "@/lib/sections";
import { Buttons, Heading, Html, Shell, SmartLink } from "./shared";
import { GalleryGrid } from "./GalleryGrid";
import { orphanCls } from "./Static";

/* ───────── SERVICES / TREATMENTS ───────── */
export async function Services({ s }: { s: ServicesSection }) {
  const all = await getServices();
  let list = all.filter((x) => x.category !== "Consultation");
  if (s.filter === "featured") list = list.filter((x) => x.isFeatured);
  else if (s.filter === "specialized") list = list.filter((x) => !x.isFeatured);
  else if (s.filter === "home") list = list.filter((x) => x.showOnHome && !x.isFeatured);
  if (s.limit) list = list.slice(0, s.limit);
  const price = (x: (typeof list)[number]) => (x.price != null ? formatGBP(x.price) : "");
  const layout = s.layout || (s.filter === "featured" ? "signature" : "grid");

  return (
    <Shell id={s.anchor} bg={s.bg}>
      <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} />
      {layout === "signature" ? (
        <div className="space-y-8">
          {list.map((x, i) => (
            <article key={x.id} className="group grid overflow-hidden rounded-[2rem] bg-white shadow-soft ring-1 ring-line md:grid-cols-2">
              <div className={cn("relative aspect-[4/3] md:aspect-auto md:min-h-[22rem]", i % 2 === 1 && "md:order-2")}>
                {x.image && <Image src={x.image} alt={x.imageAlt || x.name} fill sizes="(min-width:768px) 50vw, 100vw" className="object-cover transition duration-700 group-hover:scale-105" loading="lazy" />}
                {x.badge && <span className="absolute left-4 top-4 rounded-full bg-gold-600 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white shadow">{x.badge}</span>}
              </div>
              <div className="flex flex-col justify-center p-7 sm:p-10">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-600">
                  {[x.category === "Signature Therapies" ? "Signature Therapy" : null, x.durationLabel, price(x)].filter(Boolean).join(" • ")}
                </p>
                <h3 className="mt-2 font-display text-3xl font-bold text-ink sm:text-4xl">{x.name}</h3>
                {x.subtitle && <p className="mt-1 font-semibold text-brand-600">{x.subtitle}</p>}
                {x.shortDesc && <Html html={x.shortDesc} className="mt-4 leading-relaxed text-muted" />}
                {x.benefits && (
                  <div className="mt-5 flex gap-3 rounded-2xl bg-brand-50/70 p-4 text-sm leading-relaxed text-ink/80">
                    <Icon name="eco" className="mt-0.5 text-brand-600" />
                    <Html html={x.benefits} as="span" />
                  </div>
                )}
                <div className="mt-6 flex flex-wrap gap-3">
                  {x.detailHref && (
                    <SmartLink href={x.detailHref} className="btn btn-outline">
                      Learn more <Icon name="arrow_forward" />
                    </SmartLink>
                  )}
                  {x.isBookable && x.price != null && (
                    <Link href={`/book/?service=${x.slug}`} className="btn btn-primary">
                      <Icon name="event_available" /> Book now
                    </Link>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className={cn("grid gap-6 sm:grid-cols-2 lg:grid-cols-3", orphanCls(3, list.length))}>
          {list.map((x) => (
            <article key={x.id} className="group flex flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lift">
              <div className="relative aspect-[4/3] overflow-hidden">
                {x.image && <Image src={x.image} alt={x.imageAlt || x.name} fill sizes="(min-width:1024px) 30vw, (min-width:640px) 50vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" loading="lazy" />}
                {s.showPrice !== false && price(x) && <span className="absolute right-3 top-3 rounded-full bg-white/95 px-3 py-1 text-sm font-bold text-brand-700 shadow">{price(x)}</span>}
              </div>
              <div className="flex flex-1 flex-col p-6">
                <h3 className="font-display text-xl font-semibold text-ink">{x.name}</h3>
                {x.subtitle && <p className="mt-1 text-sm font-semibold text-brand-600">{x.subtitle}</p>}
                {x.shortDesc && <Html html={x.shortDesc} className="mt-3 text-sm leading-relaxed text-muted" />}
                <div className="mt-auto flex items-center justify-between gap-2 pt-5">
                  {x.detailHref ? (
                    <SmartLink href={x.detailHref} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-brand-700 hover:gap-2" aria-label={`View details: ${x.name}`}>
                      View Details <Icon name="arrow_forward" className="text-base" />
                    </SmartLink>
                  ) : (
                    <span />
                  )}
                  {x.isBookable && x.price != null && (
                    <Link href={`/book/?service=${x.slug}`} className="btn btn-primary !min-h-10 !px-4 !py-2 text-xs" aria-label={`Book ${x.name}`}>
                      Book
                    </Link>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      <Buttons buttons={s.buttons} className="mt-12" center />
    </Shell>
  );
}

/* ───────── SPECIALITIES ───────── */
export async function Specialities({ s }: { s: SpecialitiesSection }) {
  const all = await getSpecialities();
  const list = s.mode === "home" ? all.filter((x) => x.showOnHome) : all;
  const full = s.mode === "full";
  const CardH = s.title ? "h3" : "h2"; // keep the heading order when the section has no title
  return (
    <Shell id={s.anchor} bg={s.bg ?? "cream"}>
      <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} />
      <div className={cn("grid gap-6 sm:grid-cols-2", full ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
        {list.map((x) => (
          <article key={x.id} className="group relative flex flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lift">
            <div className="relative aspect-[16/11] overflow-hidden">
              {x.image && <Image src={x.image} alt={x.imageAlt || x.title} fill sizes="(min-width:1024px) 30vw, (min-width:640px) 50vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" loading="lazy" />}
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent" />
              <span className="absolute bottom-3 left-3 grid size-11 place-items-center rounded-xl bg-white/95 text-brand-700 shadow">
                <Icon name={x.icon || "healing"} />
              </span>
            </div>
            <div className="flex flex-1 flex-col p-6">
              <CardH className="font-display text-xl font-semibold text-ink">{x.title}</CardH>
              {full && x.subtitle && <p className="mt-1 text-sm font-semibold text-brand-600">{x.subtitle}</p>}
              <Html html={full ? x.description || x.summary : x.summary || x.description} className="mt-2 text-sm leading-relaxed text-muted" />
              {x.href && (
                <SmartLink href={x.href} className="mt-auto inline-flex min-h-10 items-center gap-1 pt-4 text-sm font-semibold text-brand-700 hover:gap-2" >
                  {x.linkLabel && !/^learn more$/i.test(x.linkLabel) ? x.linkLabel : "Learn more"} <span className="sr-only">about {x.title}</span>
                  <Icon name="arrow_forward" className="text-base" />
                </SmartLink>
              )}
            </div>
          </article>
        ))}
      </div>
      <Buttons buttons={s.buttons} className="mt-12" center />
    </Shell>
  );
}

/* ───────── LOCATIONS ───────── */
export async function Locations({ s }: { s: LocationsSection }) {
  let locs = await getLocations();
  if (s.only?.length) locs = locs.filter((l) => s.only!.includes(l.slug));
  return (
    <Shell id={s.anchor} bg={s.bg}>
      <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} />
      <div className={cn("grid gap-6", locs.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2")}>
        {locs.map((l) => (
          <article key={l.slug} className="flex flex-col rounded-3xl bg-white p-6 shadow-soft ring-1 ring-line transition hover:shadow-lift sm:p-7">
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-brand-600 text-white">
                <Icon name="storefront" className="text-2xl" />
              </span>
              <h3 className="font-display text-xl font-semibold text-ink">{l.name}</h3>
            </div>
            <div className="mt-5 space-y-4 text-sm">
              <div className="flex gap-3">
                <Icon name="location_on" className="mt-0.5 text-gold-500" />
                <div>
                  <p className="font-semibold text-ink">Address</p>
                  <p className="text-muted">{l.address}</p>
                </div>
              </div>
              <div className="flex gap-3">
                <Icon name="call" className="mt-0.5 text-gold-500" />
                <div>
                  <p className="font-semibold text-ink">Phone</p>
                  <p className="flex flex-col text-muted">
                    {l.landline && (
                      <a href={telHref(l.landline)} className="inline-flex min-h-7 items-center hover:text-brand-700">
                        {l.landline}
                      </a>
                    )}
                    {l.mobile && (
                      <a href={telHref(l.mobile)} className="inline-flex min-h-7 items-center hover:text-brand-700">
                        {l.mobile}
                      </a>
                    )}
                  </p>
                </div>
              </div>
              {l.hoursText && (
                <div className="flex gap-3">
                  <Icon name="schedule" className="mt-0.5 text-gold-500" />
                  <div>
                    <p className="font-semibold text-ink">Opening Hours</p>
                    <p className="text-muted">{l.hoursText}</p>
                  </div>
                </div>
              )}
            </div>
            <div className="mt-auto grid grid-cols-2 gap-2 pt-6">
              <a href={waHref(l.whatsapp || l.mobile, "Hello Marx Ayur, I would like to book an appointment.")} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp !px-3 text-xs" aria-label={`Book appointment at ${l.name} on WhatsApp`}>
                <Icon name="chat" /> Book Appointment
              </a>
              <Link href={`/book/?location=${l.slug}`} className="btn btn-outline !px-3 text-xs" aria-label={`Book online at ${l.name}`}>
                <Icon name="event_available" /> Book Online
              </Link>
            </div>
          </article>
        ))}
      </div>
    </Shell>
  );
}

/* ───────── MAPS ───────── */
export async function Maps({ s }: { s: MapsSection }) {
  let locs = await getLocations();
  if (s.only?.length) locs = locs.filter((l) => s.only!.includes(l.slug));
  locs = locs.filter((l) => l.mapEmbed);
  return (
    <Shell id={s.anchor} bg={s.bg ?? "muted"}>
      <Heading eyebrow={s.eyebrow} title={s.title} />
      {locs.length === 1 ? (
        <MapSpotlight l={locs[0]} />
      ) : (
        <div className={cn("grid gap-6", locs.length === 2 ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3")}>
          {locs.map((l) => (
            <figure key={l.slug} className="overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-line">
              <iframe src={l.mapEmbed!} title={`Map: ${l.name}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="aspect-[4/3] w-full border-0" allowFullScreen />
              <figcaption className="flex items-start justify-between gap-3 p-5">
                <span>
                  <h3 className="font-display text-lg font-semibold text-ink">{l.name}</h3>
                  <p className="mt-1 text-sm text-muted">{l.address}</p>
                </span>
                {l.mapLink && (
                  <a href={l.mapLink} target="_blank" rel="noopener noreferrer" className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700 hover:bg-brand-600 hover:text-white" aria-label={`Directions to ${l.name}`}>
                    <Icon name="directions" />
                  </a>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </Shell>
  );
}

type Loc = Awaited<ReturnType<typeof getLocations>>[number];
function MapSpotlight({ l }: { l: Loc }) {
  const phones = [l.landline, l.mobile].filter(Boolean) as string[];
  return (
    <div className="grid overflow-hidden rounded-[2rem] bg-white shadow-lift ring-1 ring-line lg:grid-cols-[1.55fr_1fr]">
      <iframe src={l.mapEmbed!} title={`Map: ${l.name}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-72 w-full border-0 sm:h-96 lg:h-full lg:min-h-[26rem]" allowFullScreen />
      <div className="flex flex-col gap-5 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-600 text-white">
            <Icon name="storefront" className="text-2xl" />
          </span>
          <h3 className="font-display text-2xl font-semibold text-ink">{l.name}</h3>
        </div>
        <div className="space-y-4 text-sm">
          <div className="flex gap-3">
            <Icon name="location_on" className="mt-0.5 text-gold-500" />
            <div>
              <p className="font-semibold text-ink">Address</p>
              <p className="text-muted">{l.address}</p>
            </div>
          </div>
          {phones.length > 0 && (
            <div className="flex gap-3">
              <Icon name="call" className="mt-0.5 text-gold-500" />
              <div>
                <p className="font-semibold text-ink">Phone</p>
                {phones.map((n) => (
                  <p key={n}>
                    <a href={telHref(n)} className="inline-flex min-h-7 items-center text-muted hover:text-brand-700">
                      {n}
                    </a>
                  </p>
                ))}
              </div>
            </div>
          )}
          {l.hoursText && (
            <div className="flex gap-3">
              <Icon name="schedule" className="mt-0.5 text-gold-500" />
              <div>
                <p className="font-semibold text-ink">Opening Hours</p>
                <p className="text-muted">{l.hoursText}</p>
              </div>
            </div>
          )}
        </div>
        <div className="mt-auto grid gap-2 sm:grid-cols-2">
          {l.mapLink && (
            <a href={l.mapLink} target="_blank" rel="noopener noreferrer" className="btn btn-primary !px-4 text-sm">
              <Icon name="directions" /> Get directions
            </a>
          )}
          <Link href={`/book/?location=${l.slug}`} className="btn btn-outline !px-4 text-sm">
            <Icon name="event_available" /> Book online
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ───────── TESTIMONIALS ───────── */
export async function Testimonials({ s }: { s: TestimonialsSection }) {
  const list = await getTestimonials();
  const r = s.ratingSummary;
  return (
    <Shell id={s.anchor} bg={s.bg ?? "cream"}>
      <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} />
      {r && (
        <div className="mx-auto mb-10 flex w-fit flex-wrap items-center justify-center gap-4 rounded-2xl bg-white px-6 py-4 shadow-soft ring-1 ring-line">
          <span className="text-lg font-extrabold tracking-wide">{r.label}</span>
          <span className="flex text-gold-500" role="img" aria-label={`${r.rating} out of 5 stars`}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Icon key={i} name={i < Math.round(r.rating) ? "star" : "star_border"} />
            ))}
          </span>
          <span className="text-sm text-muted">
            Based on <b className="text-ink">{r.count} reviews</b> on {r.source}
          </span>
          {r.reviewUrl && (
            <a href={r.reviewUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline !min-h-9 !py-1.5 text-xs">
              Review us on Google
            </a>
          )}
        </div>
      )}
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:block sm:columns-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:columns-3">
        {list.map((t) => (
          <figure key={t.id} className="relative flex w-[85%] shrink-0 snap-center flex-col rounded-3xl bg-white p-6 shadow-soft ring-1 ring-line transition hover:shadow-lift sm:mb-5 sm:w-auto sm:break-inside-avoid">
            <Icon name="format_quote" className="absolute right-5 top-4 text-5xl text-gold-100" />
            <div className="flex text-gold-500" role="img" aria-label={`${t.rating} out of 5 stars`}>
              {Array.from({ length: t.rating }).map((_, i) => (
                <Icon key={i} name="star" className="text-lg" />
              ))}
            </div>
            <blockquote className="relative mt-3 line-clamp-[8] flex-1 text-[15px] leading-relaxed text-ink/80">{t.text}</blockquote>
            <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4">
              {t.avatar ? (
                <Image src={t.avatar} alt="" width={44} height={44} className="size-11 rounded-full object-cover" loading="lazy" />
              ) : (
                <span className="grid size-11 place-items-center rounded-full bg-brand-100 font-bold text-brand-700">{t.name.slice(0, 1)}</span>
              )}
              <span>
                <span className="block font-semibold text-ink">{t.name}</span>
                <span className="block text-xs text-muted">
                  {t.source}
                  {t.dateLabel ? ` · ${t.dateLabel}` : ""}
                </span>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </Shell>
  );
}

/* ───────── TEAM ───────── */
type Member = Awaited<ReturnType<typeof getTeam>>[number];
const arr = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

function MemberCard({ m }: { m: Member }) {
  const quals = arr(m.qualifications);
  const specs = arr(m.specialisations);
  const edu = arr(m.education);
  const exp = arr(m.expertise);
  return (
    <article className="group flex flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-line transition hover:shadow-lift">
      <div className="relative aspect-[4/4.2] overflow-hidden bg-brand-50">
        {m.photo && <Image src={m.photo} alt={m.name} fill sizes="(min-width:1024px) 30vw, (min-width:640px) 50vw, 100vw" className="object-cover object-top transition duration-500 group-hover:scale-105" loading="lazy" />}
        {m.experience && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-brand-700 shadow">
            <Icon name="workspace_premium" className="text-base text-gold-500" /> {m.experience}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-6">
        <h3 className="font-display text-xl font-semibold text-ink">{m.name}</h3>
        <p className="text-sm font-semibold text-brand-600">{m.role}</p>
        {quals.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Qualifications">
            {quals.map((q) => (
              <li key={q} className="rounded-full bg-gold-50 px-2.5 py-0.5 text-xs font-semibold text-gold-600 ring-1 ring-gold-100">
                {q}
              </li>
            ))}
          </ul>
        )}
        {specs.length > 0 && <p className="mt-3 text-sm text-muted">{specs.join(" · ")}</p>}
        <details className="group/d mt-4 border-t border-line pt-3">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-brand-700 [&::-webkit-details-marker]:hidden">
            View profile <Icon name="expand_more" className="transition group-open/d:rotate-180" />
          </summary>
          <div className="mt-3 space-y-3 text-sm">
            {edu.length > 0 && (
              <ul className="space-y-1.5">
                {edu.map((e) => (
                  <li key={e} className="flex gap-2">
                    <Icon name="school" className="text-brand-600" /> {e}
                  </li>
                ))}
              </ul>
            )}
            {exp.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {exp.map((e) => (
                  <li key={e} className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800">
                    {e}
                  </li>
                ))}
              </ul>
            )}
            {m.bio && <p className="leading-relaxed text-muted">{m.bio}</p>}
          </div>
        </details>
      </div>
    </article>
  );
}

export async function Team({ s }: { s: TeamSection }) {
  const team = await getTeam();
  const groups = new Map<string, { name: string; order: number; members: Member[] }>();
  for (const m of team) {
    const key = s.groupByLocation === false ? "all" : m.location?.slug || "other";
    const name = s.groupByLocation === false ? "" : m.location ? `${m.location.shortName} Branch` : "Our Team";
    if (!groups.has(key)) groups.set(key, { name, order: m.location?.sortOrder ?? 99, members: [] });
    groups.get(key)!.members.push(m);
  }
  const list = [...groups.values()].sort((a, b) => a.order - b.order);
  return (
    <Shell id={s.anchor} bg={s.bg}>
      <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} />
      <div className="space-y-16">
        {list.map((g) => (
          <div key={g.name || "all"}>
            {g.name && (
              <h2 className="mb-8 flex items-center gap-3 font-display text-2xl font-semibold text-ink sm:text-3xl">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-600 text-white">
                  <Icon name="location_on" />
                </span>
                {g.name}
              </h2>
            )}
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {g.members.map((m) => (
                <MemberCard key={m.id} m={m} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

/* ───────── GALLERY ───────── */
export async function Gallery({ s }: { s: GallerySection }) {
  const imgs = await getGallery();
  return (
    <Shell id={s.anchor} bg={s.bg}>
      <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} />
      <GalleryGrid images={imgs.map((i) => ({ id: i.id, url: i.url, alt: i.alt || i.caption || "Marx Ayur gallery image", category: i.category }))} showFilters={s.showFilters !== false} />
    </Shell>
  );
}

/* ───────── POSTS ───────── */
export async function Posts({ s, page = 1, basePath }: { s: PostsSection; page?: number; basePath: string }) {
  const perPage = s.limit || 9;
  const { items, pages } = await getPosts({ page, perPage, category: s.category });
  return (
    <Shell id={s.anchor} bg={s.bg}>
      <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} />
      <PostGrid items={items} headingLevel={s.title ? 3 : 2} />
      {s.showPagination !== false && pages > 1 && (
        <nav className="mt-12 flex flex-wrap items-center justify-center gap-2" aria-label="Blog pagination">
          {Array.from({ length: pages }).map((_, i) => {
            const n = i + 1;
            const href = n === 1 ? basePath : `${basePath}page/${n}/`;
            return (
              <Link key={n} href={href} aria-current={n === page ? "page" : undefined} className={cn("grid size-11 place-items-center rounded-full text-sm font-semibold ring-1", n === page ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-ink ring-line hover:ring-brand-300")}>
                {n}
              </Link>
            );
          })}
        </nav>
      )}
    </Shell>
  );
}

export function PostGrid({ items, headingLevel = 3 }: { items: Awaited<ReturnType<typeof getPosts>>["items"]; headingLevel?: 2 | 3 }) {
  const CardH = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((p) => (
        <article key={p.id} className="group flex flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lift">
          <Link href={`/${p.slug}/`} className="relative block aspect-[16/10] overflow-hidden bg-brand-50" tabIndex={-1} aria-hidden="true">
            {p.coverImage && <Image src={p.coverImage} alt={p.coverAlt || p.title} fill sizes="(min-width:1024px) 30vw, (min-width:640px) 50vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" loading="lazy" />}
          </Link>
          <div className="flex flex-1 flex-col p-6">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-muted">
              {p.category && <span className="rounded-full bg-brand-50 px-2.5 py-0.5 font-semibold text-brand-700">{p.category.name}</span>}
              <time dateTime={new Date(p.publishedAt).toISOString()}>{fmtDate(p.publishedAt)}</time>
              {p.readMinutes ? <span>{p.readMinutes} min read</span> : null}
            </p>
            <CardH className="mt-3 font-display text-xl font-semibold leading-snug text-ink">
              <Link href={`/${p.slug}/`} className="hover:text-brand-700">
                {p.title}
              </Link>
            </CardH>
            {p.excerpt && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{p.excerpt}</p>}
            <Link href={`/${p.slug}/`} className="mt-auto inline-flex min-h-10 items-center gap-1 pt-4 text-sm font-semibold text-brand-700 hover:gap-2">
              Read article <span className="sr-only">: {p.title}</span>
              <Icon name="arrow_forward" className="text-base" />
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}
