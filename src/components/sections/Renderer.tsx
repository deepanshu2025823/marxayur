import Link from "next/link";
import type { ContactFormSection, BookingSection, Section } from "@/lib/sections";
import { Icon } from "@/components/ui/Icon";
import { getLocations } from "@/lib/cms";
import { telHref } from "@/lib/utils";
import { Checklist, Cards, Cta, Faq, Hero, Prose, RichText, Stats, Steps, TableBlock } from "./Static";
import { Gallery, Locations, Maps, Posts, Services, Specialities, Team, Testimonials } from "./Live";
import { Heading, Shell } from "./shared";
import { ContactForm } from "./ContactForm";

async function ContactBlock({ s }: { s: ContactFormSection }) {
  const locs = s.showBranches === false ? [] : await getLocations();
  return (
    <Shell id={s.anchor} bg={s.bg}>
      <div className={locs.length ? "grid gap-10 lg:grid-cols-[1.3fr_1fr]" : "mx-auto max-w-2xl"}>
        <div className="rounded-[2rem] bg-white p-6 shadow-lift ring-1 ring-line sm:p-10">
          <Heading eyebrow={s.eyebrow} title={s.title} intro={s.intro} align="left" className="!mb-8" />
          <ContactForm successMessage={s.successMessage} />
        </div>
        {locs.length > 0 && (
          <aside className="space-y-4">
            <h2 className="font-display text-2xl font-semibold">Our Branches</h2>
            {locs.map((l) => (
              <div key={l.slug} className="rounded-2xl bg-cream p-5 ring-1 ring-line">
                <h3 className="font-semibold text-ink">{l.name}</h3>
                <p className="mt-2 flex gap-2 text-sm text-muted">
                  <Icon name="location_on" className="text-gold-500" /> {l.address}
                </p>
                <p className="mt-2 flex flex-wrap gap-x-3 text-sm">
                  <Icon name="call" className="text-gold-500" />
                  {[l.landline, l.mobile].filter(Boolean).map((n) => (
                    <a key={n} href={telHref(n)} className="inline-flex min-h-7 items-center font-medium hover:text-brand-700">
                      {n}
                    </a>
                  ))}
                </p>
                {l.hoursText && (
                  <p className="mt-2 flex gap-2 text-sm text-muted">
                    <Icon name="schedule" className="text-gold-500" /> {l.hoursText}
                  </p>
                )}
              </div>
            ))}
          </aside>
        )}
      </div>
    </Shell>
  );
}

function BookingBlock({ s }: { s: BookingSection }) {
  return (
    <Shell id={s.anchor} bg={s.bg ?? "cream"}>
      <div className="mx-auto max-w-3xl rounded-[2rem] bg-white p-8 text-center shadow-lift ring-1 ring-line sm:p-12">
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-brand-50 text-brand-700">
          <Icon name="event_available" className="text-4xl" />
        </span>
        <Heading eyebrow={s.eyebrow} title={s.title || "Book Your Appointment Online"} intro={s.intro} className="!mb-6 mt-4" />
        <Link href="/book/" className="btn btn-primary">
          <Icon name="calendar_month" /> Choose a date & time
        </Link>
      </div>
    </Shell>
  );
}

export function SectionRenderer({ sections, page = 1, basePath = "/" }: { sections: Section[]; page?: number; basePath?: string }) {
  const visible = sections.filter((s) => !s.hidden);
  return (
    <>
      {visible.map((s, i) => {
        const key = s.id || `${s.type}-${i}`;
        const ctx = { isFirst: i === 0 };
        switch (s.type) {
          case "hero":
            return <Hero key={key} s={s} ctx={ctx} />;
          case "richText":
            return <RichText key={key} s={s} />;
          case "cards":
            return <Cards key={key} s={s} />;
          case "steps":
            return <Steps key={key} s={s} />;
          case "stats":
            return <Stats key={key} s={s} />;
          case "checklist":
            return <Checklist key={key} s={s} />;
          case "services":
            return <Services key={key} s={s} />;
          case "specialities":
            return <Specialities key={key} s={s} />;
          case "locations":
            return <Locations key={key} s={s} />;
          case "maps":
            return <Maps key={key} s={s} />;
          case "testimonials":
            return <Testimonials key={key} s={s} />;
          case "team":
            return <Team key={key} s={s} />;
          case "gallery":
            return <Gallery key={key} s={s} />;
          case "posts":
            return <Posts key={key} s={s} page={page} basePath={basePath} />;
          case "faq":
            return <Faq key={key} s={s} />;
          case "cta":
            return <Cta key={key} s={s} />;
          case "contactForm":
            return <ContactBlock key={key} s={s} />;
          case "booking":
            return <BookingBlock key={key} s={s} />;
          case "prose":
            return <Prose key={key} s={s} />;
          case "table":
            return <TableBlock key={key} s={s} />;
          default:
            return null;
        }
      })}
    </>
  );
}

/** Collect FAQ items for FAQPage schema. */
export function collectFaqs(sections: Section[]) {
  return sections.filter((s) => s.type === "faq" && !s.hidden).flatMap((s) => (s.type === "faq" ? s.items : []));
}
/** First heading text (for breadcrumbs / fallbacks). */
export function firstTitle(sections: Section[]) {
  const h = sections.find((s) => s.type === "hero");
  return h && h.type === "hero" ? h.title : undefined;
}
export function firstImage(sections: Section[]) {
  for (const s of sections) {
    if ("image" in s && typeof s.image === "string" && s.image) return s.image;
  }
  return undefined;
}
