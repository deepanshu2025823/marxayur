import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "./db";

export type GeneralSettings = {
  siteName: string;
  tagline: string;
  logo: string;
  logoAlt: string;
  favicon: string;
  email: string;
  footerAbout: string;
  footerNote: string;
  copyright: string;
  credit: { label: string; href: string };
  socials: { icon: string; label: string; href: string }[];
  newsletter: { enabled: boolean; title: string; text: string };
  topBar: { enabled: boolean; text: string; link: string };
  popup: { enabled: boolean; image: string; alt: string; link: string; until: string }; // until = last day shown (YYYY-MM-DD, London)
  headerCta: { label: string; href: string };
  consultTitle: string; // header dropdown heading "Call for Consultation"
  whatsappFloat: boolean;
  preloader: boolean;
  adminPreloader: boolean; // loading bar + spinner in the admin / doctor panels
};

export type SeoGlobal = {
  titleTemplate: string; // "%s | Marx Ayur"
  defaultTitle: string;
  defaultDescription: string;
  defaultKeywords: string;
  defaultOgImage: string;
  twitterHandle: string;
  locale: string;
  googleVerification: string;
  bingVerification: string;
  yandexVerification: string;
  pinterestVerification: string;
  gaId: string;
  gtmId: string;
  fbPixelId: string;
  robotsTxtExtra: string;
  noindexSite: boolean;
  organization: {
    name: string;
    legalName: string;
    logo: string;
    url: string;
    email: string;
    phone: string;
    sameAs: string[];
    priceRange: string;
    medicalSpecialty: string;
  };
  breadcrumbs: boolean;
  headScripts: string;
  bodyScripts: string;
};

export type BookingSettings = {
  enabled: boolean;
  instantConfirm: boolean;
  advanceDays: number;
  minNoticeHours: number;
  requireEmail: boolean;
  maxSessions: number; // most sessions a customer can buy at once
  changeCutoffHours: number; // customers and receptionists can reschedule / cancel up to this many hours before
  gapAfterMinutes: number; // break kept free after every treatment (clean-up, room reset) before the next can start
  lunchStart: string; // "13:00" – no treatment may run into the lunch break; empty = no lunch break
  lunchEnd: string; // "14:00"
  longLastStart: string; // "18:30" – latest start for a treatment longer than shortMaxMinutes
  shortMaxMinutes: number; // 30 – "after 7 PM only half-hour treatments"
  lastStart: string; // "19:00" – latest start for any treatment; empty = until closing
  notice: string; // shown above the booking form (e.g. a branch closure); empty = nothing
  timezone: string;
  intro: string;
  successMessage: string;
  cancellationPolicy: string;
};

export type NotificationSettings = {
  emailEnabled: boolean;
  adminEmails: string[];
  smsEnabled: boolean;
  smsProvider: string;
  whatsappEnabled: boolean;
  whatsappProvider: string;
  reminderHoursBefore: number;
};

export type PwaSettings = {
  name: string;
  shortName: string;
  description: string;
  themeColor: string;
  backgroundColor: string;
  icon192: string;
  icon512: string;
  installPrompt: boolean;
};

export const DEFAULTS = {
  general: {
    siteName: "Marx Ayur",
    tagline: "Towards Perfect Health",
    logo: "/brand/logo.png",
    logoAlt: "Marx Ayur",
    favicon: "/favicon.ico",
    email: "marxayur.uk@gmail.com",
    footerAbout:
      "Authentic Kerala Ayurveda in the United Kingdom. Experience the timeless healing heritage with professionally qualified practitioners using pure traditional herbal formulations.",
    footerNote: "This facility provides professional, health-oriented Ayurvedic treatments only.",
    copyright: "© {year} Marx Ayur. All rights reserved.",
    credit: { label: "", href: "" },
    socials: [],
    newsletter: { enabled: true, title: "Stay Connected", text: "Get Ayurvedic tips & wellness insights delivered to your inbox." },
    topBar: { enabled: false, text: "", link: "" },
    popup: { enabled: false, image: "", alt: "", link: "", until: "" },
    headerCta: { label: "Book Now", href: "/book/" },
    consultTitle: "Call for Consultation",
    whatsappFloat: true,
    preloader: true,
    adminPreloader: true,
  } as GeneralSettings,
  "seo.global": {
    titleTemplate: "%s",
    defaultTitle: "Ayurvedic Clinic UK | Expert Ayurvedic Doctors & Therapists",
    defaultDescription:
      "Trusted Ayurvedic Clinic in UK with 10+ Years of Experience, Certified Practitioners, Personalized Consultation & Therapies in Northampton, Walsall & London.",
    defaultKeywords: "",
    defaultOgImage: "/brand/og-default.jpg",
    twitterHandle: "",
    locale: "en_GB",
    googleVerification: "",
    bingVerification: "",
    yandexVerification: "",
    pinterestVerification: "",
    gaId: "",
    gtmId: "",
    fbPixelId: "",
    robotsTxtExtra: "",
    noindexSite: false,
    organization: {
      name: "Marx Ayur",
      legalName: "Marx Ayur",
      logo: "/brand/logo.png",
      url: "https://marxayur.com",
      email: "marxayur.uk@gmail.com",
      phone: "+44 1604 974 737",
      sameAs: [],
      priceRange: "££",
      medicalSpecialty: "Ayurveda",
    },
    breadcrumbs: true,
    headScripts: "",
    bodyScripts: "",
  } as SeoGlobal,
  booking: {
    enabled: true,
    instantConfirm: false,
    advanceDays: 60,
    minNoticeHours: 2,
    requireEmail: true,
    maxSessions: 10,
    changeCutoffHours: 24,
    gapAfterMinutes: 30,
    lunchStart: "13:00",
    lunchEnd: "14:00",
    longLastStart: "18:30",
    shortMaxMinutes: 30,
    lastStart: "19:00",
    notice: "",
    timezone: "Europe/London",
    intro: "Choose your clinic, treatment, practitioner and a convenient time.",
    successMessage: "Thank you for booking with Marx Ayur. Your appointment details are below.",
    cancellationPolicy:
      "Cancellation is available only up to 24 hours before your appointment time. Any cancellation within 24 hours is not eligible for a refund.",
  } as BookingSettings,
  notifications: {
    emailEnabled: true,
    adminEmails: [],
    smsEnabled: false,
    smsProvider: "",
    whatsappEnabled: false,
    whatsappProvider: "",
    reminderHoursBefore: 24,
  } as NotificationSettings,
  pwa: {
    name: "Marx Ayur – Authentic Kerala Ayurveda",
    shortName: "Marx Ayur",
    description: "Book authentic Kerala Ayurvedic treatments at Marx Ayur clinics in the UK.",
    themeColor: "#b85c38",
    backgroundColor: "#ffffff",
    icon192: "/icons/icon-192.png",
    icon512: "/icons/icon-512.png",
    installPrompt: true,
  } as PwaSettings,
};

export type SettingKey = keyof typeof DEFAULTS;
export type SettingValue<K extends SettingKey> = (typeof DEFAULTS)[K];

const loadAll = unstable_cache(
  async () => {
    const rows = await db.setting.findMany();
    return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, unknown>;
  },
  ["settings-all"],
  { tags: ["cms"], revalidate: 3600 },
);

function merge<T>(def: T, val: unknown): T {
  if (!val || typeof val !== "object" || Array.isArray(val)) return (val as T) ?? def;
  const out: Record<string, unknown> = { ...(def as Record<string, unknown>) };
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    const d = (def as Record<string, unknown>)?.[k];
    out[k] = d && typeof d === "object" && !Array.isArray(d) && v && typeof v === "object" && !Array.isArray(v) ? merge(d, v) : v;
  }
  return out as T;
}

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const all = await loadAll();
  return merge(DEFAULTS[key], all[key]);
}

/** Uncached read (admin forms). */
export async function readSettingFresh<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const row = await db.setting.findUnique({ where: { key } });
  return merge(DEFAULTS[key], row?.value);
}
