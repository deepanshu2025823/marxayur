import type { SectionType } from "@/lib/sections";
import type { RepField } from "./inputs";

/** Builder field descriptor. Leaf types reuse RepField; composite types are handled by the builder. */
export type BField =
  | (Omit<RepField, "type"> & { type?: RepField["type"] | "html" })
  | { k: string; label: string; type: "buttons" | "items" | "faq" | "stats" | "rows"; itemFields?: RepField[]; hint?: string; wide?: boolean }
  | { k: string; label: string; type: "object"; fields: RepField[]; hint?: string; wide?: boolean };

const opt = (...v: string[]) => v.map((x) => ({ value: x, label: x }));
const optE = (...v: string[]) => [{ value: "", label: "— default —" }, ...opt(...v)];

const eyebrow: BField = { k: "eyebrow", label: "Eyebrow (small label above title)" };
const title: BField = { k: "title", label: "Title", wide: true };
const intro: BField = { k: "intro", label: "Intro text", type: "html", wide: true };
const image: BField = { k: "image", label: "Image", type: "image" };
const imageAlt: BField = { k: "imageAlt", label: "Image alt text" };
const buttons: BField = { k: "buttons", label: "Buttons", type: "buttons", wide: true };
const phones: BField = {
  k: "showPhones",
  label: "Show phone numbers",
  type: "select",
  options: [
    { value: "", label: "No" },
    { value: "landline", label: "Landlines" },
    { value: "mobile", label: "Mobiles" },
    { value: "whatsapp", label: "WhatsApp numbers" },
  ],
};
const only: BField = { k: "only", label: "Only these clinics (slugs)", type: "lines", hint: "Leave empty to show all clinics. One location slug per line." };

export const BUTTON_FIELDS: RepField[] = [
  { k: "label", label: "Label" },
  { k: "href", label: "Link", placeholder: "/contact/ · tel:… · https://wa.me/…" },
  { k: "variant", label: "Style", type: "select", options: optE("primary", "outline", "light", "whatsapp", "ghost") },
  { k: "icon", label: "Icon", type: "icon" },
  { k: "newTab", label: "Open in new tab", type: "bool" },
];

export const ITEM_FIELDS: RepField[] = [
  { k: "title", label: "Title" },
  { k: "subtitle", label: "Subtitle" },
  { k: "text", label: "Text (HTML allowed)", type: "textarea" },
  { k: "icon", label: "Icon", type: "icon" },
  { k: "image", label: "Image", type: "image" },
  { k: "imageAlt", label: "Image alt text" },
  { k: "number", label: "Number", placeholder: "01" },
  { k: "badge", label: "Badge" },
  { k: "price", label: "Price", placeholder: "£60" },
  { k: "meta", label: "Meta", placeholder: "45–60 Min" },
  { k: "href", label: "Link URL" },
  { k: "linkLabel", label: "Link label" },
  { k: "list", label: "Bullet list", type: "lines", wide: true },
];

const BG: BField = { k: "bg", label: "Background", type: "select", options: optE("default", "muted", "cream", "brand", "dark") };
const ANCHOR: BField = { k: "anchor", label: "Anchor ID (for #links)", placeholder: "pricing" };

export const COMMON_FIELDS: BField[] = [BG, ANCHOR];

export const SECTION_FIELDS: Record<SectionType, BField[]> = {
  hero: [
    { k: "variant", label: "Layout", type: "select", options: optE("cover", "split", "center", "image-bg", "page") },
    eyebrow,
    { k: "title", label: "Title (H1)", wide: true },
    { k: "subtitle", label: "Subtitle", wide: true },
    { k: "text", label: "Text", type: "html", wide: true },
    image,
    imageAlt,
    buttons,
    { k: "stat", label: "Stat badge", type: "object", fields: [{ k: "value", label: "Value", placeholder: "15+" }, { k: "label", label: "Label", placeholder: "Years of Experience" }] },
    phones,
    { k: "showAddresses", label: "Show clinic addresses", type: "bool" },
  ],
  richText: [
    eyebrow,
    title,
    { k: "titleTag", label: "Heading level", type: "select", options: optE("h2", "h3") },
    { k: "html", label: "Body", type: "html", wide: true },
    image,
    imageAlt,
    { k: "imagePosition", label: "Image position", type: "select", options: optE("left", "right") },
    { k: "badge", label: "Image badge", type: "object", fields: [{ k: "value", label: "Value" }, { k: "label", label: "Label" }] },
    { k: "bullets", label: "Bullet points", type: "lines", wide: true },
    buttons,
    { k: "aside", label: "Highlight box", type: "object", fields: [{ k: "title", label: "Box title" }, { k: "html", label: "Box text (HTML)", type: "textarea" }] },
  ],
  cards: [
    eyebrow,
    title,
    intro,
    { k: "variant", label: "Card style", type: "select", options: optE("image", "icon", "compact", "numbered", "media-left", "pricing", "plain", "reviews") },
    { k: "columns", label: "Columns (desktop)", type: "select", options: optE("2", "3", "4", "5", "6") },
    { k: "items", label: "Cards", type: "items", wide: true },
    buttons,
  ],
  steps: [eyebrow, title, intro, { k: "items", label: "Steps", type: "items", wide: true }],
  stats: [eyebrow, title, { k: "items", label: "Statistics", type: "stats", wide: true }],
  checklist: [eyebrow, title, { k: "text", label: "Text", type: "html", wide: true }, { k: "items", label: "Checklist items", type: "lines", wide: true }, image, imageAlt],
  services: [
    eyebrow,
    title,
    intro,
    { k: "filter", label: "Which treatments", type: "select", options: [{ value: "", label: "— default (featured) —" }, ...opt("featured", "specialized", "all", "home")], hint: "featured = Signature therapies; specialized = the rest; home = 'Show on home' flag" },
    { k: "layout", label: "Layout", type: "select", options: optE("signature", "grid", "compact") },
    { k: "showPrice", label: "Show prices", type: "bool" },
    { k: "limit", label: "Max items", type: "number" },
    buttons,
  ],
  specialities: [eyebrow, title, intro, { k: "mode", label: "Mode", type: "select", options: optE("home", "full") }, buttons],
  locations: [eyebrow, title, intro, { k: "variant", label: "Style", type: "select", options: optE("cards", "compact") }, only],
  maps: [eyebrow, title, only],
  testimonials: [
    eyebrow,
    title,
    intro,
    {
      k: "ratingSummary",
      label: "Rating summary",
      type: "object",
      fields: [
        { k: "label", label: "Label", placeholder: "EXCELLENT" },
        { k: "rating", label: "Rating", type: "number" },
        { k: "count", label: "Review count", type: "number" },
        { k: "source", label: "Source", placeholder: "Google" },
        { k: "reviewUrl", label: "“Review us” URL" },
      ],
    },
  ],
  team: [eyebrow, title, intro, { k: "groupByLocation", label: "Group by clinic", type: "bool" }, only],
  gallery: [eyebrow, title, intro, { k: "showFilters", label: "Show category filters", type: "bool" }],
  posts: [eyebrow, title, intro, { k: "limit", label: "Posts per page", type: "number" }, { k: "category", label: "Category slug filter" }, { k: "showPagination", label: "Show pagination", type: "bool" }],
  faq: [eyebrow, title, intro, { k: "items", label: "Questions", type: "faq", wide: true }],
  cta: [{ k: "variant", label: "Style", type: "select", options: optE("banner", "card", "split") }, eyebrow, title, { k: "text", label: "Text", type: "textarea", wide: true }, buttons, phones],
  contactForm: [eyebrow, title, intro, { k: "successMessage", label: "Success message", type: "textarea", wide: true }, { k: "showBranches", label: "Show branch details beside form", type: "bool" }],
  booking: [eyebrow, title, intro],
  prose: [title, { k: "html", label: "Content", type: "html", wide: true }],
  table: [eyebrow, title, intro, { k: "headers", label: "Column headers", type: "lines", wide: true }, { k: "rows", label: "Rows", type: "rows", wide: true, hint: "One row per line, cells separated by |" }],
};

/** Best-effort one-line summary for a collapsed section. */
export function sectionSummary(s: Record<string, unknown>): string {
  const t = (s.title as string) || (s.eyebrow as string) || "";
  const n = Array.isArray(s.items) ? ` · ${(s.items as unknown[]).length} item(s)` : "";
  return (t || stripTags(String(s.html ?? "")).slice(0, 60)) + n;
}
function stripTags(h: string) {
  return h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
