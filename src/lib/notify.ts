import "server-only";
import { db } from "./db";
import { getSetting, type NotificationSettings } from "./settings";
import { emailLayout, renderTemplate, sendMail, senderAddress } from "./mailer";
import { addToCalendarHtml, buildIcs, type CalEvent } from "./ics";
import { fmtLongDate, fmtTime12, dateStr } from "./booking";

export const NOTIFY_EVENTS = [
  { key: "booking.received", label: "Booking received (customer)" },
  { key: "booking.confirmed", label: "Booking confirmed" },
  { key: "booking.rescheduled", label: "Booking rescheduled" },
  { key: "booking.cancelled", label: "Booking cancelled" },
  { key: "booking.completed", label: "Booking completed / thank you" },
  { key: "booking.reminder", label: "Appointment reminder" },
  { key: "booking.cancel_requested", label: "Cancellation requested (customer)" },
  { key: "booking.cancel_rejected", label: "Cancellation request declined" },
  { key: "package.cancelled", label: "Whole package cancelled" },
  { key: "refund.issued", label: "Refund issued" },
  { key: "account.code", label: "Customer sign-in code" },
  { key: "booking.admin_new", label: "New booking alert (admin)" },
  { key: "booking.admin_cancel", label: "Cancellation to approve (admin)" },
  { key: "doctor.new", label: "New appointment (doctor)" },
  { key: "doctor.rescheduled", label: "Appointment moved (doctor)" },
  { key: "doctor.cancel_requested", label: "Cancellation requested (doctor)" },
  { key: "doctor.cancelled", label: "Appointment cancelled (doctor)" },
] as const;
export const CHANNELS = ["EMAIL", "SMS", "WHATSAPP"] as const;
export type Channel = (typeof CHANNELS)[number];
export const TEMPLATE_VARS = ["name", "customerName", "firstName", "reference", "service", "duration", "date", "time", "location", "locationAddress", "locationPhone", "doctor", "session", "status", "price", "total", "refundAmount", "refundMethod", "reason", "code", "notes", "siteName", "statusUrl", "accountUrl", "healthFormUrl"];

const D = (subject: string, body: string, sms: string) => ({ subject, body, sms });
export const DEFAULTS: Record<string, { subject: string; body: string; sms: string }> = {
  "booking.received": D(
    "We've received your booking – {{reference}}",
    "<p>Dear {{name}},</p><p>Thank you for choosing Marx Ayur. We've received your booking request:</p><ul><li><strong>Reference:</strong> {{reference}}</li><li><strong>Treatment:</strong> {{service}} ({{duration}})</li><li><strong>Date & time:</strong> {{date}} at {{time}}</li><li><strong>Practitioner:</strong> {{doctor}}</li><li><strong>Clinic:</strong> {{location}}, {{locationAddress}}</li></ul><p>Our team will confirm your appointment shortly. Questions? Call {{locationPhone}}.</p><p><strong>Before your visit:</strong> please <a href=\"{{healthFormUrl}}\">fill in your short health form</a>. It is encrypted and only your practitioner can read it.</p>",
    "Marx Ayur: booking {{reference}} received for {{date}} {{time}} at {{location}}. We'll confirm shortly.",
  ),
  "booking.admin_new": D(
    "New booking {{reference}} ({{location}})",
    "<p>A new booking has been placed.</p><ul><li><strong>Reference:</strong> {{reference}}</li><li><strong>Treatment:</strong> {{service}} ({{duration}})</li><li><strong>Customer:</strong> {{name}}</li><li><strong>Sessions:</strong> {{session}}</li><li><strong>When:</strong> {{date}} at {{time}}</li><li><strong>Practitioner:</strong> {{doctor}}</li><li><strong>Clinic:</strong> {{location}}</li><li><strong>Total:</strong> {{total}}</li></ul>",
    "New booking {{reference}}: {{name}}, {{date}} {{time}} ({{location}})",
  ),
  "booking.confirmed": D(
    "Your appointment is confirmed – {{reference}}",
    "<p>Dear {{name}},</p><p>Your appointment is <strong>confirmed</strong>.</p><ul><li><strong>Reference:</strong> {{reference}}</li><li><strong>Treatment:</strong> {{service}} ({{duration}})</li><li><strong>Session:</strong> {{session}}</li><li><strong>Date & time:</strong> {{date}} at {{time}}</li><li><strong>Practitioner:</strong> {{doctor}}</li><li><strong>Clinic:</strong> {{location}}, {{locationAddress}}</li><li><strong>Total:</strong> {{total}}</li></ul><p>Please arrive 10 minutes early.</p><p>You can <a href=\"{{accountUrl}}\">view or change your booking online</a> up to 24 hours before your appointment. Any cancellation within 24 hours is not eligible for a refund.</p><p><strong>Before your visit:</strong> please <a href=\"{{healthFormUrl}}\">fill in your short health form</a>. It is encrypted and only your practitioner can read it.</p>",
    "Marx Ayur: your appointment on {{date}} at {{time}} ({{location}}) is confirmed. Ref {{reference}}.",
  ),
  "booking.rescheduled": D(
    "Your appointment has been rescheduled – {{reference}}",
    "<p>Dear {{name}},</p><p>Your appointment for <strong>{{service}}</strong> has been moved to <strong>{{date}} at {{time}}</strong> at {{location}}.</p><p>If this doesn't suit you, please call {{locationPhone}}.</p>",
    "Marx Ayur: booking {{reference}} moved to {{date}} {{time}} at {{location}}.",
  ),
  "booking.cancelled": D(
    "Your appointment has been cancelled – {{reference}}",
    "<p>Dear {{name}},</p><p>Your appointment for <strong>{{service}}</strong> on {{date}} at {{time}} has been cancelled.</p><p>We'd love to see you again — book any time online or call {{locationPhone}}.</p>",
    "Marx Ayur: booking {{reference}} on {{date}} {{time}} has been cancelled.",
  ),
  "booking.completed": D(
    "Thank you for visiting Marx Ayur",
    "<p>Dear {{name}},</p><p>Thank you for visiting Marx Ayur. We hope you feel refreshed. Remember to follow the diet and lifestyle guidance shared by your practitioner.</p>",
    "Thank you for visiting Marx Ayur, {{name}}. We hope to see you again soon!",
  ),
  "booking.reminder": D(
    "Reminder: your appointment on {{date}}",
    "<p>Dear {{name}},</p><p>This is a reminder of your appointment for <strong>{{service}}</strong> on <strong>{{date}} at {{time}}</strong> at {{location}}, {{locationAddress}}.</p><p>Need to change it? Call {{locationPhone}} at least 24 hours in advance.</p>",
    "Reminder: your appointment at Marx Ayur {{location}} on {{date}} {{time}}. Ref {{reference}}.",
  ),
  "booking.cancel_requested": D(
    "We've received your cancellation request – {{reference}}",
    "<p>Dear {{name}},</p><p>We've received the request to cancel your session for <strong>{{service}}</strong> on <strong>{{date}} at {{time}}</strong> at {{location}}.</p><p>Our team will review it and email you. Your appointment stays booked until then.</p>",
    "Marx Ayur: we've received the request to cancel booking {{reference}} on {{date}} {{time}}. We'll confirm shortly.",
  ),
  "booking.cancel_rejected": D(
    "Your appointment is still booked – {{reference}}",
    "<p>Dear {{name}},</p><p>We couldn't approve the cancellation of your session for <strong>{{service}}</strong> on <strong>{{date}} at {{time}}</strong>, so your appointment is still booked.</p><p>{{reason}}</p><p>Questions? Call {{locationPhone}}.</p>",
    "Marx Ayur: the cancellation of booking {{reference}} was not approved. Your appointment on {{date}} {{time}} is still booked. Questions? Call {{locationPhone}}.",
  ),
  "booking.admin_cancel": D(
    "Cancellation to approve: {{reference}} – {{name}}",
    "<p>A cancellation request is waiting for approval.</p><ul><li><strong>Reference:</strong> {{reference}}</li><li><strong>Treatment:</strong> {{service}} ({{duration}})</li><li><strong>Customer:</strong> {{name}}</li><li><strong>Session:</strong> {{date}} at {{time}}</li><li><strong>Clinic:</strong> {{location}}</li><li><strong>Reason:</strong> {{reason}}</li></ul><p>Open Cancellations in the admin panel to approve or decline it.</p>",
    "Cancellation to approve: {{reference}}, {{name}}, {{date}} {{time}} ({{location}})",
  ),
  "package.cancelled": D(
    "Your booking has been cancelled – {{reference}}",
    "<p>Dear {{name}},</p><p>Your booking at {{location}} has been cancelled, including every session that was still to come.</p><p>Questions? Call {{locationPhone}}.</p>",
    "Marx Ayur: your booking {{reference}} and its remaining sessions have been cancelled.",
  ),
  "refund.issued": D(
    "Your refund of {{refundAmount}} – {{reference}}",
    "<p>Dear {{name}},</p><p>We've issued a refund of <strong>{{refundAmount}}</strong> for your booking.</p><p>{{refundMethod}}</p>",
    "Marx Ayur: a refund of {{refundAmount}} has been issued for booking {{reference}}. {{refundMethod}}",
  ),
  "account.code": D(
    "Your Marx Ayur sign-in code: {{code}}",
    "<p>Your sign-in code is:</p><p style=\"font-size:28px;font-weight:bold;letter-spacing:6px\">{{code}}</p><p>It works for 10 minutes. If you didn't ask for it, you can ignore this email.</p>",
    "Your Marx Ayur sign-in code is {{code}}.",
  ),
  "doctor.new": D(
    "New appointment: {{date}} at {{time}}",
    "<p>Dear {{doctor}},</p><p>You have a new appointment.</p><ul><li><strong>Client:</strong> {{name}}</li><li><strong>Session:</strong> {{session}}</li><li><strong>When:</strong> {{date}} at {{time}}</li><li><strong>Clinic:</strong> {{location}}</li><li><strong>Reference:</strong> {{reference}}</li><li><strong>Treatment:</strong> {{service}} ({{duration}})</li></ul><p>It is already in your Doctor Panel calendar.</p>",
    "New appointment: {{name}}, {{date}} {{time}} at {{location}}.",
  ),
  "doctor.rescheduled": D(
    "Appointment moved: now {{date}} at {{time}}",
    "<p>Dear {{doctor}},</p><p>Your appointment with {{name}} ({{reference}}, <strong>{{service}}</strong>) has been moved to <strong>{{date}} at {{time}}</strong> at {{location}}.</p>",
    "Appointment moved: {{name}}, now {{date}} {{time}} at {{location}}.",
  ),
  "doctor.cancel_requested": D(
    "Cancellation requested: {{date}} at {{time}}",
    "<p>Dear {{doctor}},</p><p>{{name}} has asked to cancel the session for <strong>{{service}}</strong> on <strong>{{date}} at {{time}}</strong> ({{reference}}). It stays in your calendar until the request is approved.</p>",
    "Cancellation requested: {{name}}, {{date}} {{time}}. Waiting for approval.",
  ),
  "doctor.cancelled": D(
    "Appointment cancelled: {{date}} at {{time}}",
    "<p>Dear {{doctor}},</p><p>The session with {{name}} on <strong>{{date}} at {{time}}</strong> ({{reference}}, <strong>{{service}}</strong>) is no longer in your calendar.</p>",
    "Appointment cancelled: {{name}}, {{date}} {{time}}.",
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
      data.push({ event, channel, subject: channel === "EMAIL" ? t.subject : null, body: channel === "EMAIL" ? t.body : t.sms, isActive: channel === "EMAIL" || (channel === "WHATSAPP" && !/^(doctor\.|account\.|booking\.admin)/.test(event)) });
    }
  }
  if (data.length) await db.notificationTemplate.createMany({ data, skipDuplicates: true });
}

/* ───────── Pluggable providers ───────── */

export interface Provider {
  channel: Channel;
  isConfigured(s: NotificationSettings): boolean;
  send(to: string, subject: string | null, body: string, params?: string[], extra?: SendExtra): Promise<void>;
}

type SendExtra = { ical?: { method: string; content: string }; appendHtml?: string };

const emailProvider: Provider = {
  channel: "EMAIL",
  isConfigured: (s) => s.emailEnabled && !!process.env.SMTP_HOST && !!process.env.SMTP_USER,
  send: (to, subject, body, _params, extra) =>
    sendMail({ to, subject: subject || "Marx Ayur", html: emailLayout(esc(subject || "Marx Ayur"), body + (extra?.appendHtml ?? "")), ical: extra?.ical }),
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

async function deliver(
  opts: { bookingId?: number | null; event: string; channel: Channel; to: string | null | undefined; vars: Record<string, string>; cal?: Omit<CalEvent, "attendeeEmail" | "cancelled" | "title"> & { title: string } },
  settings: NotificationSettings,
) {
  const { event, channel, to } = opts;
  const log = (status: string, error?: string) =>
    db.notificationLog.create({ data: { bookingId: opts.bookingId ?? null, channel, event, recipient: (to || "—").slice(0, 191), status, error: error?.slice(0, 2000) } });
  if (!to) return;
  const tpl = await db.notificationTemplate.findUnique({ where: { event_channel: { event, channel } } });
  if (!tpl || !tpl.isActive) return; // disabled template: nothing to log
  const provider = pickProvider(channel, settings);
  if (!provider) return channel === "WHATSAPP" && !settings.whatsappEnabled ? undefined : log("SKIPPED", `${channel} provider not configured`);
  try {
    const body = renderTemplate(tpl.body, channel === "EMAIL" ? Object.fromEntries(Object.entries(opts.vars).map(([k, v]) => [k, esc(v)])) : opts.vars);
    const subject = tpl.subject ? renderTemplate(tpl.subject, opts.vars) : null;
    const params = [...tpl.body.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => String(opts.vars[m[1]] ?? ""));
    // Booking emails carry a calendar invite; the customer's also get Google / Outlook buttons.
    let extra: SendExtra | undefined;
    if (channel === "EMAIL" && opts.cal && (CAL_ADD.has(event) || CAL_CANCEL.has(event))) {
      const cancelled = CAL_CANCEL.has(event);
      extra = {
        ical: buildIcs({ ...opts.cal, attendeeEmail: to, cancelled }),
        appendHtml: CAL_BUTTONS.has(event) ? addToCalendarHtml(opts.cal) : undefined,
      };
    }
    await provider.send(to, subject, body, params, extra);
    await log("SENT");
  } catch (e) {
    await log("FAILED", e instanceof Error ? e.message : String(e));
  }
}

/** Emails that add (or move) the appointment in the recipient's calendar, and those that remove it. */
const CAL_ADD = new Set(["booking.received", "booking.confirmed", "booking.rescheduled", "booking.admin_new", "doctor.new", "doctor.rescheduled"]);
const CAL_CANCEL = new Set(["booking.cancelled", "doctor.cancelled"]);
const CAL_BUTTONS = new Set(["booking.received", "booking.confirmed", "booking.rescheduled"]);

/** The appointment as a calendar event; staff see the client's name in the title, the client sees the clinic. */
function calendarFor(b: NonNullable<Awaited<ReturnType<typeof bookingVars>>>["b"], staff: boolean, base: string): NonNullable<Parameters<typeof deliver>[0]["cal"]> {
  return {
    uid: `booking-${b.id}@marxayur.com`,
    sequence: Math.floor(b.updatedAt.getTime() / 1000) - 1_767_000_000,
    date: dateStr(b.date),
    time: b.time,
    durationMin: b.durationMin,
    title: staff ? `${b.serviceName} – ${b.customer.name} (${b.reference})` : `Marx Ayur – ${b.serviceName}`,
    location: `${b.location.name}, ${b.location.address}`,
    description: [
      `Treatment: ${b.serviceName} (${b.durationMin} min)`,
      `Reference: ${b.reference}`,
      `Practitioner: ${b.practitioner?.name ?? "To be confirmed"}`,
      staff ? `Client: ${b.customer.name}` : `Manage your booking: ${base}/account/?ref=${b.reference}`,
    ].join("\n"),
    organizerEmail: senderAddress() || "booking@marxayur.com",
    organizerName: "Marx Ayur",
  };
}

export async function bookingVars(bookingId: number) {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { customer: true, location: true, order: true, practitioner: { include: { user: { select: { email: true } } } } } });
  if (!b) return null;
  const general = await getSetting("general");
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  const gbp = (v: unknown) => (v != null ? `£${Number(v).toFixed(2)}` : "");
  return {
    b,
    email: b.order?.contactEmail || b.customer.email,
    doctorEmail: b.practitioner?.notifyEmail || b.practitioner?.user?.email || null,
    vars: {
      name: b.customer.name,
      customerName: b.customer.name,
      firstName: b.customer.name.trim().split(/\s+/)[0] || "",
      reference: b.reference,
      // The client asked for the treatment name in every booking message (2026-12-29).
      service: b.serviceName,
      duration: `${b.durationMin} min`,
      date: fmtLongDate(dateStr(b.date)),
      time: fmtTime12(b.time),
      location: b.location.name,
      locationAddress: b.location.address,
      locationPhone: b.location.landline || b.location.mobile || "",
      doctor: b.practitioner?.name ?? "To be confirmed",
      session: b.order ? `${b.sessionNo} of ${b.order.sessionsPaid + b.order.sessionsFree}` : "1 of 1",
      status: b.status.replace(/_/g, " ").toLowerCase(),
      price: gbp(b.price),
      total: gbp(b.order?.total ?? b.price),
      refundAmount: "",
      refundMethod: "",
      reason: "",
      code: "",
      notes: "(see the admin panel)", // notes may hold health details: never sent by email / SMS
      siteName: general.siteName,
      statusUrl: `${base}/account/?ref=${b.reference}`,
      accountUrl: `${base}/account/?ref=${b.reference}`,
      healthFormUrl: `${base}/account/health-form/?ref=${b.reference}`,
    } as Record<string, string>,
  };
}

/** Which staff alerts go out with each customer message. */
const ALSO: Record<string, { doctor?: string; admin?: string }> = {
  "booking.received": { doctor: "doctor.new", admin: "booking.admin_new" },
  "booking.rescheduled": { doctor: "doctor.rescheduled" },
  "booking.cancelled": { doctor: "doctor.cancelled" },
  "booking.cancel_requested": { doctor: "doctor.cancel_requested", admin: "booking.admin_cancel" },
};

type NotifyOpts = {
  /** Extra template values, e.g. refundAmount. */
  vars?: Record<string, string>;
  /** Overrides the staff alerts that normally go with the event (null = none). */
  also?: { doctor?: string; admin?: string } | null;
  /** false = staff alerts only. */
  customer?: boolean;
};

/** Escapes values that end up inside an HTML email. */
const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Fire notifications for a booking event across all channels. Never throws. */
export async function notifyBooking(bookingId: number, event: string, opts: NotifyOpts = {}) {
  try {
    await ensureDefaultTemplates();
    const data = await bookingVars(bookingId);
    if (!data) return;
    const settings = await getSetting("notifications");
    const { b } = data;
    const vars = { ...data.vars, ...opts.vars };
    const mobile = intlMobile(b.customer.mobile);
    const base = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
    const calCustomer = calendarFor(b, false, base);
    const calStaff = calendarFor(b, true, base);
    const jobs: Promise<unknown>[] = [];
    if (opts.customer !== false) {
      jobs.push(
        deliver({ bookingId, event, channel: "EMAIL", to: data.email, vars, cal: calCustomer }, settings),
        deliver({ bookingId, event, channel: "SMS", to: mobile, vars }, settings),
        deliver({ bookingId, event, channel: "WHATSAPP", to: mobile, vars }, settings),
      );
    }
    const also = opts.also === undefined ? ALSO[event] : opts.also;
    if (also?.doctor && data.doctorEmail) jobs.push(deliver({ bookingId, event: also.doctor, channel: "EMAIL", to: data.doctorEmail, vars, cal: calStaff }, settings));
    if (also?.admin) {
      const admins = [...settings.adminEmails, ...(b.location.email ? [b.location.email] : [])].filter(Boolean);
      for (const to of [...new Set(admins)]) jobs.push(deliver({ bookingId, event: also.admin, channel: "EMAIL", to, vars, cal: calStaff }, settings));
    }
    await Promise.allSettled(jobs);
  } catch (e) {
    console.error("notifyBooking failed", e);
  }
}

/** Tells one practitioner about a booking that moved to or away from them. */
export async function notifyDoctor(practitionerId: number | null | undefined, bookingId: number, event: "doctor.new" | "doctor.cancelled", vars?: Record<string, string>) {
  if (!practitionerId) return;
  try {
    const [p, data, settings] = await Promise.all([
      db.teamMember.findUnique({ where: { id: practitionerId }, include: { user: { select: { email: true } } } }),
      bookingVars(bookingId),
      getSetting("notifications"),
    ]);
    const to = p?.notifyEmail || p?.user?.email;
    if (p && to && data) {
      const base = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
      await deliver({ bookingId, event, channel: "EMAIL", to, vars: { ...data.vars, doctor: p.name, ...vars }, cal: calendarFor(data.b, true, base) }, settings);
    }
  } catch (e) {
    console.error("notifyDoctor failed", e);
  }
}

/** Messages after an online payment: the booking is confirmed straight away. */
export const notifyPaid = (bookingId: number) => notifyBooking(bookingId, "booking.confirmed", { also: ALSO["booking.received"] });

export async function notifyRefund(bookingId: number, amount: number, online: boolean) {
  if (!(amount > 0)) return;
  await notifyBooking(bookingId, "refund.issued", {
    also: null,
    vars: {
      refundAmount: `£${amount.toFixed(2)}`,
      refundMethod: online ? "It goes back to the card you paid with, usually within 5 to 10 working days." : "Please contact your clinic to collect it.",
    },
  });
}

export const emailReady = () => !!process.env.SMTP_HOST && !!process.env.SMTP_USER;

/** One-time code for the customer account. Throws if it can't be sent. The code itself is never logged. */
export async function sendAccountCode(to: string, code: string) {
  await ensureDefaultTemplates();
  const tpl = await db.notificationTemplate.findUnique({ where: { event_channel: { event: "account.code", channel: "EMAIL" } } });
  const t = tpl ?? { subject: DEFAULTS["account.code"].subject, body: DEFAULTS["account.code"].body };
  const subject = renderTemplate(t.subject || DEFAULTS["account.code"].subject, { code });
  await sendMail({ to, subject, html: emailLayout("Your sign-in code", renderTemplate(t.body, { code })) });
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
