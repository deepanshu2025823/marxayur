import "server-only";
import nodemailer from "nodemailer";

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;
function getTransport() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

/** The address mail is sent from, without the display name. */
export function senderAddress() {
  const raw = process.env.SMTP_FROM || process.env.SMTP_USER || "";
  return raw.match(/<([^>]+)>/)?.[1] ?? raw;
}

export async function sendMail(opts: { to: string | string[]; subject: string; html: string; text?: string; replyTo?: string; ical?: { method: string; content: string } }) {
  const t = getTransport();
  if (!t) throw new Error("SMTP is not configured");
  await t.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: Array.isArray(opts.to) ? opts.to.join(",") : opts.to,
    subject: opts.subject,
    html: opts.html,
    text: opts.text,
    replyTo: opts.replyTo,
    // A calendar invite: mail apps show "Add to calendar" and update / remove it on later emails.
    ...(opts.ical ? { icalEvent: { method: opts.ical.method, filename: "appointment.ics", content: opts.ical.content } } : {}),
  });
}

/** Branded HTML email wrapper */
export function emailLayout(title: string, bodyHtml: string) {
  return `<!doctype html><html><body style="margin:0;background:#f3f6f4;font-family:Arial,Helvetica,sans-serif;color:#17231c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:#b85c38;padding:20px 28px;color:#fff;font-size:20px;font-weight:bold">Marx Ayur</td></tr>
<tr><td style="padding:28px"><h1 style="font-size:20px;margin:0 0 16px">${title}</h1>${bodyHtml}</td></tr>
<tr><td style="padding:16px 28px;background:#eef8f2;color:#5d6b62;font-size:12px">Authentic Kerala Ayurveda in the United Kingdom · Towards Perfect Health</td></tr>
</table></td></tr></table></body></html>`;
}

/** Replace {{var}} placeholders. */
export function renderTemplate(tpl: string, vars: Record<string, string | number | null | undefined>) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => String(vars[k] ?? ""));
}
