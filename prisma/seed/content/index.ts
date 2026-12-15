/**
 * Content seed — migrated verbatim from the original marxayur.com.
 * Data lives in ./data/*.json (generated from the scraped site). Idempotent: re-running updates in place.
 */
import fs from "node:fs";
import path from "node:path";
import { Prisma, type PrismaClient } from "@prisma/client";

const DATA = path.join(__dirname, "data");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const read = <T = any>(name: string): T => JSON.parse(fs.readFileSync(path.join(DATA, `${name}.json`), "utf8"));
const J = (v: unknown) => (v === null || v === undefined ? Prisma.JsonNull : (v as Prisma.InputJsonValue));
const log = (label: string, n: number) => console.log(`✔ ${label}: ${n}`);

type MenuNode = { label: string; href: string; icon?: string; subtitle?: string; highlight?: boolean; children?: MenuNode[] };

const TEMPLATES: Record<string, { subject: string; email: string; sms: string; whatsapp: string }> = {
  "booking.received": {
    subject: "We've received your booking request – {{reference}}",
    email:
      "<p>Dear {{customerName}},</p><p>Thank you for choosing Marx Ayur. We have received your booking request:</p><ul><li><strong>Reference:</strong> {{reference}}</li><li><strong>Treatment:</strong> {{service}}</li><li><strong>Date & time:</strong> {{date}} at {{time}}</li><li><strong>Clinic:</strong> {{location}}</li></ul><p>Our team will confirm your appointment shortly. For any questions please call {{locationPhone}}.</p><p>Warm regards,<br>Marx Ayur</p>",
    sms: "Marx Ayur: Hi {{customerName}}, we received your booking request {{reference}} for {{service}} on {{date}} at {{time}} ({{location}}). We'll confirm shortly. Call {{locationPhone}}.",
    whatsapp: "Hello {{customerName}} 🌿\nThank you for choosing *Marx Ayur*. We've received your booking request.\n\nRef: *{{reference}}*\nTreatment: {{service}}\nDate: {{date}} at {{time}}\nClinic: {{location}}\n\nWe'll confirm shortly. Questions? Call {{locationPhone}}.",
  },
  "booking.confirmed": {
    subject: "Your appointment is confirmed – {{reference}}",
    email:
      "<p>Dear {{customerName}},</p><p>Your appointment at Marx Ayur is <strong>confirmed</strong>.</p><ul><li><strong>Reference:</strong> {{reference}}</li><li><strong>Treatment:</strong> {{service}}</li><li><strong>Date & time:</strong> {{date}} at {{time}}</li><li><strong>Clinic:</strong> {{location}}</li></ul><p>Please arrive 10 minutes early. To cancel or reschedule, contact us at least 24 hours in advance on {{locationPhone}}.</p><p>Warm regards,<br>Marx Ayur</p>",
    sms: "Marx Ayur: Your appointment {{reference}} for {{service}} on {{date}} at {{time}} at {{location}} is confirmed. To change, call {{locationPhone}} 24h ahead.",
    whatsapp: "Hello {{customerName}} 🌿\nYour appointment is *confirmed*.\n\nRef: *{{reference}}*\nTreatment: {{service}}\nDate: {{date}} at {{time}}\nClinic: {{location}}\n\nPlease arrive 10 minutes early. To reschedule, call {{locationPhone}} at least 24 hours ahead.",
  },
  "booking.reminder": {
    subject: "Reminder: your Marx Ayur appointment on {{date}}",
    email:
      "<p>Dear {{customerName}},</p><p>This is a friendly reminder of your upcoming appointment:</p><ul><li><strong>Reference:</strong> {{reference}}</li><li><strong>Treatment:</strong> {{service}}</li><li><strong>Date & time:</strong> {{date}} at {{time}}</li><li><strong>Clinic:</strong> {{location}}</li></ul><p>We look forward to seeing you. If you need to change your appointment, please call {{locationPhone}}.</p><p>Warm regards,<br>Marx Ayur</p>",
    sms: "Marx Ayur reminder: {{service}} on {{date}} at {{time}}, {{location}}. Ref {{reference}}. Need to change? Call {{locationPhone}}.",
    whatsapp: "Hello {{customerName}} 🌿\nFriendly reminder of your appointment:\n\n{{service}}\n{{date}} at {{time}}\n{{location}}\nRef: *{{reference}}*\n\nNeed to change it? Call {{locationPhone}}.",
  },
  "booking.rescheduled": {
    subject: "Your appointment has been rescheduled – {{reference}}",
    email:
      "<p>Dear {{customerName}},</p><p>Your appointment has been <strong>rescheduled</strong>. New details:</p><ul><li><strong>Reference:</strong> {{reference}}</li><li><strong>Treatment:</strong> {{service}}</li><li><strong>Date & time:</strong> {{date}} at {{time}}</li><li><strong>Clinic:</strong> {{location}}</li></ul><p>If this time doesn't suit you, please call {{locationPhone}}.</p><p>Warm regards,<br>Marx Ayur</p>",
    sms: "Marx Ayur: Your appointment {{reference}} has been moved to {{date}} at {{time}} ({{location}}). Questions? Call {{locationPhone}}.",
    whatsapp: "Hello {{customerName}} 🌿\nYour appointment has been *rescheduled*.\n\nRef: *{{reference}}*\nTreatment: {{service}}\nNew date: {{date}} at {{time}}\nClinic: {{location}}\n\nQuestions? Call {{locationPhone}}.",
  },
  "booking.cancelled": {
    subject: "Your appointment has been cancelled – {{reference}}",
    email:
      "<p>Dear {{customerName}},</p><p>Your appointment <strong>{{reference}}</strong> for {{service}} on {{date}} at {{time}} ({{location}}) has been cancelled.</p><p>We'd love to see you again — to book a new appointment please visit our website or call {{locationPhone}}.</p><p>Warm regards,<br>Marx Ayur</p>",
    sms: "Marx Ayur: Your appointment {{reference}} on {{date}} at {{time}} has been cancelled. To rebook call {{locationPhone}}.",
    whatsapp: "Hello {{customerName}},\nYour appointment *{{reference}}* for {{service}} on {{date}} at {{time}} ({{location}}) has been cancelled.\n\nTo book again, call {{locationPhone}} or visit our website. 🌿",
  },
};

export async function seedContent(db: PrismaClient) {
  // ── Locations + working hours
  const locations = read("locations");
  const locId = new Map<string, number>();
  for (const l of locations) {
    const data = { ...l, facilities: J(l.facilities) };
    const row = await db.location.upsert({ where: { slug: l.slug }, update: data, create: data });
    locId.set(l.slug, row.id);
    for (let wd = 0; wd < 7; wd++) {
      await db.workingHours.upsert({
        where: { locationId_weekday: { locationId: row.id, weekday: wd } },
        update: {},
        create: { locationId: row.id, weekday: wd, isOpen: true, openTime: "10:00", closeTime: "20:00", slotMinutes: 60, capacity: 2 },
      });
    }
  }
  log("Locations", locations.length);
  log("WorkingHours", locations.length * 7);

  // ── Services
  const services = read("services");
  for (const s of services) {
    const data = { ...s, price: s.price === null ? null : new Prisma.Decimal(s.price) };
    await db.service.upsert({ where: { slug: s.slug }, update: data, create: data });
  }
  log("Services", services.length);

  // ── Specialities (no unique key → match by title)
  const specs = read("specialities");
  for (const s of specs) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { linkAria, ...data } = s;
    const existing = await db.speciality.findFirst({ where: { title: s.title } });
    if (existing) await db.speciality.update({ where: { id: existing.id }, data });
    else await db.speciality.create({ data });
  }
  log("Specialities", specs.length);

  // ── Team
  const team = read("team");
  for (const t of team) {
    const { location, ...rest } = t;
    const data = {
      ...rest,
      qualifications: J(rest.qualifications),
      specialisations: J(rest.specialisations),
      education: J(rest.education),
      expertise: J(rest.expertise),
      locationId: locId.get(location) ?? null,
    };
    await db.teamMember.upsert({ where: { slug: t.slug }, update: data, create: data });
  }
  log("TeamMembers", team.length);

  // ── Testimonials & gallery (no unique key → replace)
  const testimonials = read("testimonials");
  await db.testimonial.deleteMany({});
  await db.testimonial.createMany({ data: testimonials });
  log("Testimonials", testimonials.length);

  const gallery = read("gallery");
  await db.galleryImage.deleteMany({});
  await db.galleryImage.createMany({ data: gallery });
  log("GalleryImages", gallery.length);

  // ── Blog
  const cats = [
    { slug: "blog", name: "Blog", description: "Ayurvedic wellness articles, tips and guides from the Marx Ayur team.", sortOrder: 1 },
    { slug: "uncategorized", name: "Uncategorized", description: null, sortOrder: 2 },
  ];
  const catId = new Map<string, number>();
  for (const c of cats) {
    const row = await db.category.upsert({ where: { slug: c.slug }, update: c, create: c });
    catId.set(c.slug, row.id);
  }
  log("Categories", cats.length);

  const posts = read("posts");
  for (const p of posts) {
    const { category, updatedAt, ...rest } = p;
    void updatedAt;
    const data = {
      ...rest,
      faqs: J(rest.faqs),
      categoryId: catId.get(category) ?? null,
      status: "PUBLISHED" as const,
      publishedAt: rest.publishedAt ? new Date(rest.publishedAt) : new Date(),
    };
    await db.post.upsert({ where: { slug: p.slug }, update: data, create: data });
  }
  log("Posts", posts.length);

  // ── Pages
  const pages = read("pages");
  for (const p of pages) {
    const data = { title: p.title, template: p.template, sections: J(p.sections), status: "PUBLISHED" as const };
    await db.page.upsert({ where: { slug: p.slug }, update: data, create: { slug: p.slug, ...data } });
  }
  log("Pages", pages.length);

  // ── SEO
  const seo = read("seo");
  for (const s of seo) {
    await db.seoMeta.upsert({ where: { path: s.path }, update: s, create: s });
  }
  log("SeoMeta", seo.length);

  // ── Menus (replace)
  const site = read("site");
  await db.menuItem.deleteMany({ where: { parentId: { not: null } } });
  await db.menuItem.deleteMany({});
  let menuCount = 0;
  for (const [menu, items] of Object.entries(site.menus as Record<string, MenuNode[]>)) {
    for (const [i, it] of items.entries()) {
      const parent = await db.menuItem.create({
        data: { menu, label: it.label, href: it.href, icon: it.icon, subtitle: it.subtitle, highlight: !!it.highlight, sortOrder: i },
      });
      menuCount++;
      for (const [j, ch] of (it.children ?? []).entries()) {
        await db.menuItem.create({
          data: { menu, label: ch.label, href: ch.href, icon: ch.icon, subtitle: ch.subtitle, parentId: parent.id, sortOrder: j },
        });
        menuCount++;
      }
    }
  }
  log("MenuItems", menuCount);

  // ── Settings
  for (const [key, value] of Object.entries(site.settings as Record<string, unknown>)) {
    await db.setting.upsert({ where: { key }, update: { value: J(value) }, create: { key, value: J(value) } });
  }
  log("Settings", Object.keys(site.settings).length);

  // ── Redirects
  for (const r of site.redirects) {
    await db.redirect.upsert({ where: { from: r.from }, update: r, create: r });
  }
  log("Redirects", site.redirects.length);

  // ── Notification templates (create only — never overwrite admin-edited copy)
  let tplCount = 0;
  for (const [event, t] of Object.entries(TEMPLATES)) {
    for (const [channel, body, subject] of [
      ["EMAIL", t.email, t.subject],
      ["SMS", t.sms, null],
      ["WHATSAPP", t.whatsapp, null],
    ] as const) {
      await db.notificationTemplate.upsert({
        where: { event_channel: { event, channel } },
        update: {},
        create: { event, channel, subject, body },
      });
      tplCount++;
    }
  }
  log("NotificationTemplates", tplCount);
}
