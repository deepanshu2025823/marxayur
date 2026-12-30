/**
 * PAGE SECTION CONTRACT
 * ---------------------
 * Every Page.sections value is `Section[]`. Each section has a unique `id` (string), a `type`,
 * and optional `anchor`, `bg` (background variant) and `hidden` flag.
 *
 * Text fields marked (html) accept a small inline-HTML subset: <p> <br> <strong> <em> <a href> <ul> <ol> <li> <h3> <h4>.
 * Everything else is plain text. Images are URLs ("/uploads/..." or absolute).
 * Icons are Google **Material Icons** ligature names (e.g. "spa", "self_improvement") — never Material Symbols.
 *
 * Data-driven sections (services, specialities, locations, team, testimonials, gallery, posts, maps)
 * pull live records from their own DB tables — only headings/filters live in the section.
 */

export type Btn = {
  label: string;
  href: string;
  variant?: "primary" | "outline" | "light" | "whatsapp" | "ghost";
  icon?: string;
  newTab?: boolean;
};

export type Item = {
  icon?: string;
  image?: string;
  imageAlt?: string;
  title?: string;
  subtitle?: string;
  text?: string; // (html)
  badge?: string;
  price?: string; // display string e.g. "£60"
  meta?: string; // e.g. "45–60 Min"
  href?: string;
  linkLabel?: string;
  number?: string; // "01", "1"
  list?: string[];
};

export type Bg = "default" | "muted" | "cream" | "brand" | "dark";

type Base = { id: string; anchor?: string; bg?: Bg; hidden?: boolean };

export type HeroSection = Base & {
  type: "hero";
  variant?: "cover" | "split" | "center" | "image-bg" | "page"; // "cover" = full-width photo with cream fade (home), "page" = inner-page banner
  eyebrow?: string;
  title: string;
  subtitle?: string;
  text?: string; // (html)
  image?: string;
  imageAlt?: string;
  buttons?: Btn[];
  stat?: { value: string; label: string };
  showPhones?: "landline" | "mobile" | "whatsapp" | false;
  showAddresses?: boolean;
};

export type RichTextSection = Base & {
  type: "richText";
  eyebrow?: string;
  title?: string;
  titleTag?: "h2" | "h3";
  html: string; // (html)
  image?: string;
  imageAlt?: string;
  imagePosition?: "left" | "right";
  badge?: { value: string; label: string };
  bullets?: string[];
  buttons?: Btn[];
  aside?: { title?: string; html: string }; // e.g. "Our Philosophy" box
};

export type CardsSection = Base & {
  type: "cards";
  eyebrow?: string;
  title?: string;
  intro?: string; // (html)
  items: Item[];
  columns?: 2 | 3 | 4 | 5 | 6;
  variant?: "image" | "icon" | "compact" | "numbered" | "media-left" | "pricing" | "plain" | "reviews";
  buttons?: Btn[];
};

export type StepsSection = Base & {
  type: "steps";
  eyebrow?: string;
  title?: string;
  intro?: string;
  items: Item[];
};

export type StatsSection = Base & {
  type: "stats";
  eyebrow?: string;
  title?: string;
  items: { value: string; label: string; icon?: string }[];
};

export type ChecklistSection = Base & {
  type: "checklist";
  eyebrow?: string;
  title?: string;
  text?: string; // (html)
  items: string[];
  image?: string;
  imageAlt?: string;
};

export type ServicesSection = Base & {
  type: "services";
  eyebrow?: string;
  title?: string;
  intro?: string;
  /** featured = Service.isFeatured (signature), specialized = !isFeatured, all = everything, home = showOnHome */
  filter?: "featured" | "specialized" | "all" | "home";
  layout?: "signature" | "grid" | "compact";
  showPrice?: boolean;
  limit?: number;
  buttons?: Btn[];
};

export type SpecialitiesSection = Base & {
  type: "specialities";
  eyebrow?: string;
  title?: string;
  intro?: string;
  mode?: "home" | "full";
  buttons?: Btn[];
};

export type LocationsSection = Base & {
  type: "locations";
  eyebrow?: string;
  title?: string;
  intro?: string;
  variant?: "cards" | "compact";
  only?: string[]; // location slugs; empty = all
};

export type MapsSection = Base & { type: "maps"; eyebrow?: string; title?: string; only?: string[] };

export type TestimonialsSection = Base & {
  type: "testimonials";
  eyebrow?: string;
  title?: string;
  intro?: string;
  ratingSummary?: { label: string; rating: number; count: number; source: string; reviewUrl?: string };
};

export type TeamSection = Base & { type: "team"; eyebrow?: string; title?: string; intro?: string; groupByLocation?: boolean; only?: string[] };

export type GallerySection = Base & { type: "gallery"; eyebrow?: string; title?: string; intro?: string; showFilters?: boolean };

export type PostsSection = Base & { type: "posts"; eyebrow?: string; title?: string; intro?: string; limit?: number; category?: string; showPagination?: boolean };

export type FaqSection = Base & { type: "faq"; eyebrow?: string; title?: string; intro?: string; items: { q: string; a: string }[] };

export type CtaSection = Base & {
  type: "cta";
  variant?: "banner" | "card" | "split";
  eyebrow?: string;
  title: string;
  text?: string;
  buttons?: Btn[];
  showPhones?: "landline" | "mobile" | "whatsapp" | false;
};

export type ContactFormSection = Base & {
  type: "contactForm";
  eyebrow?: string;
  title?: string;
  intro?: string;
  successMessage?: string;
  showBranches?: boolean;
};

export type BookingSection = Base & { type: "booking"; eyebrow?: string; title?: string; intro?: string };

export type ProseSection = Base & { type: "prose"; title?: string; html: string }; // legal pages etc.

export type TableSection = Base & { type: "table"; eyebrow?: string; title?: string; intro?: string; headers?: string[]; rows: string[][] };

export type Section =
  | HeroSection
  | RichTextSection
  | CardsSection
  | StepsSection
  | StatsSection
  | ChecklistSection
  | ServicesSection
  | SpecialitiesSection
  | LocationsSection
  | MapsSection
  | TestimonialsSection
  | TeamSection
  | GallerySection
  | PostsSection
  | FaqSection
  | CtaSection
  | ContactFormSection
  | BookingSection
  | ProseSection
  | TableSection;

export type SectionType = Section["type"];

/** Metadata used by the admin page builder (labels, icons, default values). */
export const SECTION_LIBRARY: Record<SectionType, { label: string; icon: string; description: string; defaults: Partial<Section> }> = {
  hero: { label: "Hero / Banner", icon: "view_carousel", description: "Large heading, text, image & buttons", defaults: { variant: "page", title: "New heading" } },
  richText: { label: "Text + Image", icon: "article", description: "Heading, rich text, optional image & bullets", defaults: { html: "<p>Write something…</p>" } },
  cards: { label: "Cards Grid", icon: "grid_view", description: "Repeating cards (icon / image / numbered / pricing)", defaults: { items: [], columns: 3, variant: "icon" } },
  steps: { label: "Process Steps", icon: "format_list_numbered", description: "Numbered how-it-works steps", defaults: { items: [] } },
  stats: { label: "Statistics", icon: "insights", description: "Big numbers with labels", defaults: { items: [] } },
  checklist: { label: "Checklist", icon: "checklist", description: "Heading, text and tick-list", defaults: { items: [] } },
  services: { label: "Treatments (live)", icon: "spa", description: "Pulls treatments from Services", defaults: { filter: "featured", layout: "signature" } },
  specialities: { label: "Specialities (live)", icon: "healing", description: "Pulls from Specialities", defaults: { mode: "home" } },
  locations: { label: "Clinics (live)", icon: "location_on", description: "Pulls from Locations", defaults: { variant: "cards" } },
  maps: { label: "Maps (live)", icon: "map", description: "Google maps for each clinic", defaults: {} },
  testimonials: { label: "Testimonials (live)", icon: "reviews", description: "Pulls from Testimonials", defaults: {} },
  team: { label: "Team (live)", icon: "groups", description: "Pulls from Team", defaults: { groupByLocation: true } },
  gallery: { label: "Gallery (live)", icon: "photo_library", description: "Pulls from Gallery", defaults: { showFilters: true } },
  posts: { label: "Blog Posts (live)", icon: "rss_feed", description: "Pulls latest posts", defaults: { limit: 9 } },
  faq: { label: "FAQ", icon: "quiz", description: "Accordion of questions (adds FAQ schema)", defaults: { items: [] } },
  cta: { label: "Call to Action", icon: "campaign", description: "Banner with buttons/phones", defaults: { title: "Begin Your Healing Journey", variant: "banner" } },
  contactForm: { label: "Contact Form", icon: "contact_mail", description: "Enquiry form saved to Enquiries", defaults: {} },
  booking: { label: "Booking Widget", icon: "event_available", description: "Online appointment booking", defaults: {} },
  prose: { label: "Long-form Text", icon: "notes", description: "Rich text (policies, articles)", defaults: { html: "" } },
  table: { label: "Table", icon: "table_chart", description: "Simple data table", defaults: { rows: [] } },
};

export function newSectionId() {
  return "s_" + Math.random().toString(36).slice(2, 10);
}
