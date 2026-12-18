import "server-only";
import { db } from "./db";
import { getSetting, type NotificationSettings } from "./settings";
import { emailLayout, renderTemplate, sendMail } from "./mailer";
import { fmtLongDate, fmtTime12, dateStr } from "./booking";

export const NOTIFY_EVENTS = [
  { key: "booking.received", label: "Booking received (customer)" },
  { key: "booking.admin_new", label: "New booking alert (admin)" },
  { key: "booking.confirmed", label: "Booking confirmed" },
  { key: "booking.rescheduled", label: "Booking rescheduled" },
  { key: "booking.cancelled", label: "Booking cancelled" },
  { key: "booking.completed", label: "Booking completed / thank you" },
  { key: "booking.reminder", label: "Appointment reminder" },
] as const;
export const CHANNELS = ["EMAIL", "SMS", "WHATSAPP"] as const;
export type Channel = (typeof CHANNELS)[number];
export const TEMPLATE_VARS = ["name", "customerName", "firstName", "reference", "service", "date", "time", "location", "locationAddress", "locationPhone", "status", "price", "notes", "siteName", "statusUrl"];

const D = (subject: string, body: string, sms: string) => ({ subject, body, sms });
const DEFAULTS: Record<string, { subject: string; body: string; sms: string }> = {
  "booking.received": D(
    "We've received your booking – {{reference}}",
    "<p>Dear {{name}},</p><p>Thank you for choosing Marx Ayur. We've received your booking request:</p><ul><li><strong>Reference:</strong> {{reference}}</li><li><strong>Treatment:</strong> {{service}}</li><li><strong>Date & time:</strong> {{date}} at {{time}}</li><li><strong>Clinic:</strong> {{location}}, {{locationAddress}}</li></ul><p>Our team will confirm your appointment shortly. Questions? Call {{locationPhone}}.</p>",
    "Marx Ayur: booking {{reference}} received for {{service}} on {{date}} {{time}} at {{location}}. We'll confirm shortly.",
  ),
  "booking.admin_new": D(
    "New booking {{reference}} – {{service}} ({{location}})",
    "<p>A new booking has been placed.</p><ul><li><strong>Reference:</strong> {{reference}}</li><li><strong>Customer:</strong> {{name}}</li><li><strong>Treatment:</strong> {{service}}</li><li><strong>When:</strong> {{date}} at {{time}}</li><li><strong>Clinic:</strong> {{location}}</li><li><strong>Notes:</strong> {{notes}}</li></ul>",
    "New booking {{reference}}: {{name}}, {{service}}, {{date}} {{time}} ({{location}})",
  ),
  "booking.confirmed": D(
    "Your appointment is confirmed – {{reference}}",
    "<p>Dear {{name}},</p><p>Your appointment is <strong>confirmed</strong>.</p><ul><li><strong>Treatment:</strong> {{service}}</li><li><strong>Date & time:</strong> {{date}} at {{time}}</li><li><strong>Clinic:</strong> {{location}}, {{locationAddress}}</li></ul><p>Please arrive 10 minutes early. To change your booking call {{locationPhone}}.</p>",
    "Marx Ayur: your {{service}} on {{date}} at {{time}} ({{location}}) is confirmed. Ref {{reference}}.",
  ),
  "booking.rescheduled": D(
    "Your appointment has been rescheduled – {{reference}}",
    "<p>Dear {{name}},</p><p>Your appointment has been moved to <strong>{{date}} at {{time}}</strong> at {{location}}.</p><p>If this doesn't suit you, please call {{locationPhone}}.</p>",
    "Marx Ayur: booking {{reference}} moved to {{date}} {{time}} at {{location}}.",
  ),
  "booking.cancelled": D(
    "Your appointment has been cancelled – {{reference}}",
    "<p>Dear {{name}},</p><p>Your appointment for {{service}} on {{date}} at {{time}} has been cancelled.</p><p>We'd love to see you again — book any time online or call {{locationPhone}}.</p>",
    "Marx Ayur: booking {{reference}} on {{date}} {{time}} has been cancelled.",
  ),
  "booking.completed": D(
    "Thank you for visiting Marx Ayur",
    "<p>Dear {{name}},</p><p>Thank you for visiting Marx Ayur for your {{service}}. We hope you feel refreshed. Remember to follow the diet and lifestyle guidance shared by your practitioner.</p>",
    "Thank you for visiting Marx Ayur, {{name}}. We hope to see you again soon!",
  ),
  "booking.reminder": D(
    "Reminder: your appointment on {{date}}",
    "<p>Dear {{name}},</p><p>This is a reminder of your appointment for <strong>{{service}}</strong> on <strong>{{date}} at {{time}}</strong> at {{location}}, {{locationAddress}}.</p><p>Need to change it? Call {{locationPhone}} at least 24 hours in advance.</p>",
    "Reminder: {{service}} at Marx Ayur {{location}} on {{date}} {{time}}. Ref {{reference}}.",
  ),
};

/** Creates any missing default templates (never overwrites edits). */
export async function ensureDefaultTemplates() {
  const existing = await db.notificationTemplate.findMany({ select: { event: true, channel: true } });
  const have = new Set(existing.map((e) => `${e.event}|${e.channel}`));
  const data = [];
  for (const [event, t] of Object.entries(DEFAULTS)) {
    for (const channel of CHANNELS) {
      if (have.has(`${event}|${channel}`)) continue;
      data.push({ event, channel, subject: channel === "EMAIL" ? t.subject : null, body: channel === "EMAIL" ? t.body : t.sms, isActive: channel === "EMAIL" });
    }
  }
  if (data.length) await db.notificationTemplate.createMany({ data, skipDuplicates: true });
}

/* ───────── Pluggable providers ───────── */

export interface Provider {
  channel: Channel;
  isConfigured(s: NotificationSettings): boolean;
  send(to: string, subject: string | null, body: string, params?: string[]): Promise<void>;
}

const emailProvider: Provider = {
  channel: "EMAIL",
  isConfigured: (s) => s.emailEnabled && !!process.env.SMTP_HOST && !!process.env.SMTP_USER,
  send: (to, subject, body) => sendMail({ to, subject: subject || "Marx Ayur", html: emailLayout(subject || "Marx Ayur", body) }),
};

/** Generic webhook provider – set smsProvider/whatsappProvider = "webhook" and SMS_WEBHOOK_URL / WHATSAPP_WEBHOOK_URL. */
function webhookProvider(channel: "SMS" | "WHATSAPP"): Provider {
  const envUrl = channel === "SMS" ? "SMS_WEBHOOK_URL" : "WHATSAPP_WEBHOOK_URL";
  return {
    channel,
    isConfigured: (s) =>
      channel === "SMS" ? s.smsEnabled && s.smsProvider === "webhook" && !!process.env[envUrl] : s.whatsappEnabled && s.whatsappProvider === "webhook" && !!process.env[envUrl],
    async send(to, _subject, body) {
      const res = await fetch(process.env[envUrl]!, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(process.env.NOTIFY_WEBHOOK_TOKEN ? { Authorization: `Bearer ${process.env.NOTIFY_WEBHOOK_TOKEN}` } : {}) },
        body: JSON.stringify({ channel, to, message: body }),
      });
      if (!res.ok) throw new Error(`${channel} provider responded ${res.status}`);
    },
  };
}

/*
 * WhatsApp Business (Meta Cloud API) – set whatsappProvider = "meta" in Settings → Notifications and
 * WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID in the server environment.
 * The WhatsApp template's "Meta template name" (stored in `subject`, optionally "name:lang") selects an
 * approved template; the {{variables}} of the message fill its {{1}}, {{2}}, … in order of appearance.
 */
const META_API = "https://graph.facebook.com/v21.0";
function metaWhatsappProvider(): Provider {
  return {
    channel: "WHATSAPP",
    isConfigured: (s) => s.whatsappEnabled && s.whatsappProvider === "meta" && !!process.env.WHATSAPP_TOKEN && !!process.env.WHATSAPP_PHONE_NUMBER_ID,
    async send(to, subject, body, params) {
      const [name, lang] = (subject || "").split(":").map((x) => x.trim());
      const payload = name
        ? {
            messaging_product: "whatsapp",
            to: to.replace(/[^\d]/g, ""),
            type: "template",
            template: {
              name,
              language: { code: lang || "en_GB" },
              ...(params?.length ? { components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text: text || "-" })) }] } : {}),
            },
          }
        : { messaging_product: "whatsapp", to: to.replace(/[^\d]/g, ""), type: "text", text: { body, preview_url: true } };
      const res = await fetch(`${META_API}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`WhatsApp API ${res.status}: ${(await res.text()).slice(0, 300)}`);
    },
  };
}

const whatsappProviders = [metaWhatsappProvider(), webhookProvider("WHATSAPP")];
const whatsappProvider: Provider = {
  channel: "WHATSAPP",
  isConfigured: (s) => whatsappProviders.some((p) => p.isConfigured(s)),
  send: () => Promise.reject(new Error("unreachable")),
};
function pickProvider(channel: Channel, s: NotificationSettings): Provider | undefined {
  if (channel === "WHATSAPP") return whatsappProviders.find((p) => p.isConfigured(s));
  return PROVIDERS[channel].isConfigured(s) ? PROVIDERS[channel] : undefined;
}

const PROVIDERS: Record<Channel, Provider> = { EMAIL: emailProvider, SMS: webhookProvider("SMS"), WHATSAPP: whatsappProvider };

function intlMobile(m: string) {
  return m.startsWith("0") ? "+44" + m.slice(1) : m;
}

async function deliver(opts: { bookingId?: number | null; event: string; channel: Channel; to: string | null | undefined; vars: Record<string, string> }, settings: NotificationSettings) {
  const { event, channel, to } = opts;
  const log = (status: string, error?: string) =>
    db.notificationLog.create({ data: { bookingId: opts.bookingId ?? null, channel, event, recipient: (to || "—").slice(0, 191), status, error: error?.slice(0, 2000) } });
  if (!to) return;
  const tpl = await db.notificationTemplate.findUnique({ where: { event_channel: { event, channel } } });
  if (!tpl || !tpl.isActive) return; // disabled template: nothing to log
  const provider = pickProvider(channel, settings);
  if (!provider) return log("SKIPPED", `${channel} provider not configured`);
  try {
    const body = renderTemplate(tpl.body, opts.vars);
    const subject = tpl.subject ? renderTemplate(tpl.subject, opts.vars) : null;
    const params = [...tpl.body.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => String(opts.vars[m[1]] ?? ""));
    await provider.send(to, subject, body, params);
    await log("SENT");
  } catch (e) {
    await log("FAILED", e instanceof Error ? e.message : String(e));
  }
}

export async function bookingVars(bookingId: number) {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { customer: true, location: true } });
  if (!b) return null;
  const general = await getSetting("general");
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  return {
    b,
    vars: {
      name: b.customer.name,
      customerName: b.customer.name,
      firstName: b.customer.name.trim().split(/\s+/)[0] || "",
      reference: b.reference,
      service: b.serviceName,
      date: fmtLongDate(dateStr(b.date)),
      time: fmtTime12(b.time),
      location: b.location.name,
      locationAddress: b.location.address,
      locationPhone: b.location.landline || b.location.mobile || "",
      status: b.status.replace(/_/g, " ").toLowerCase(),
      price: b.price != null ? `£${Number(b.price).toFixed(2)}` : "On consultation",
      notes: b.customerNotes || "—",
      siteName: general.siteName,
      statusUrl: `${base}/booking-status/?ref=${b.reference}`,
    } as Record<string, string>,
  };
}

/** Fire notifications for a booking event across all channels. Never throws. */
export async function notifyBooking(bookingId: number, event: string) {
  try {
    await ensureDefaultTemplates();
    const data = await bookingVars(bookingId);
    if (!data) return;
    const settings = await getSetting("notifications");
    const { b, vars } = data;
    const jobs = [
      deliver({ bookingId, event, channel: "EMAIL", to: b.customer.email, vars }, settings),
      deliver({ bookingId, event, channel: "SMS", to: intlMobile(b.customer.mobile), vars }, settings),
      deliver({ bookingId, event, channel: "WHATSAPP", to: intlMobile(b.customer.mobile), vars }, settings),
    ];
    if (event === "booking.received") {
      const admins = [...settings.adminEmails, ...(b.location.email ? [b.location.email] : [])].filter(Boolean);
      for (const to of [...new Set(admins)]) jobs.push(deliver({ bookingId, event: "booking.admin_new", channel: "EMAIL", to, vars }, settings));
    }
    await Promise.allSettled(jobs);
  } catch (e) {
    console.error("notifyBooking failed", e);
  }
}

export const STATUS_EVENT: Record<string, string | undefined> = {
  CONFIRMED: "booking.confirmed",
  RESCHEDULED: "booking.rescheduled",
  CANCELLED: "booking.cancelled",
  COMPLETED: "booking.completed",
};

export async function sendTestEmail(to: string) {
  await sendMail({ to, subject: "Marx Ayur – test email", html: emailLayout("Test email", "<p>Your email notifications are configured correctly. ✅</p>") });
}
