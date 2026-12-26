"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { clientIp, throttle } from "@/lib/auth";
import { emailLayout, sendMail } from "@/lib/mailer";
import { getSetting } from "@/lib/settings";
import { getLocations } from "@/lib/cms";
import { waHref } from "@/lib/utils";
import { recordConsent } from "@/lib/consent-server";

export type PublicState = { ok?: boolean; error?: string; message?: string; fieldErrors?: Record<string, string>; whatsapp?: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const contactSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(160),
  email: z.string().trim().email("Enter a valid email").max(191),
  phone: z
    .string()
    .trim()
    .max(40)
    .optional()
    .refine((v) => !v || /^[+\d][\d\s()-]{6,}$/.test(v), "Enter a valid phone number"),
  subject: z.string().trim().max(255).optional(),
  message: z.string().trim().min(5, "Please write a short message").max(5000),
});

export async function submitContact(_: PublicState, fd: FormData): Promise<PublicState> {
  if (String(fd.get("company") || "")) return { ok: true, message: "Thank you!" }; // honeypot
  const ip = (await clientIp()) || "anon";
  if (!throttle(`contact:${ip}`, 5, 15 * 60 * 1000)) return { error: "Too many messages. Please try again later." };
  const parsed = contactSchema.safeParse(Object.fromEntries(["name", "email", "phone", "subject", "message"].map((k) => [k, String(fd.get(k) ?? "") || undefined])));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = i.message;
    return { error: "Please check the highlighted fields.", fieldErrors };
  }
  const d = parsed.data;
  await db.enquiry.create({ data: { name: d.name, email: d.email, phone: d.phone || null, subject: d.subject || null, message: d.message, source: String(fd.get("source") || "contact") } });
  try {
    const [n, g] = await Promise.all([getSetting("notifications"), getSetting("general")]);
    const to = n.adminEmails?.length ? n.adminEmails : [g.email];
    if (n.emailEnabled && to.length) {
      await sendMail({
        to,
        replyTo: d.email,
        subject: `New enquiry: ${d.subject || d.name}`,
        html: emailLayout(
          "New website enquiry",
          `<p><b>Name:</b> ${esc(d.name)}<br><b>Email:</b> ${esc(d.email)}<br><b>Phone:</b> ${esc(d.phone || "-")}<br><b>Subject:</b> ${esc(d.subject || "-")}</p><p style="white-space:pre-line">${esc(d.message)}</p>`,
        ),
      });
    }
  } catch (e) {
    console.error("enquiry mail failed", e);
  }
  // Also hand the enquiry to the clinic's WhatsApp (the visitor sends it from their own WhatsApp).
  let whatsapp: string | undefined;
  try {
    const number = (await getLocations()).find((l) => l.whatsapp)?.whatsapp;
    if (number) {
      const text = [
        "New enquiry from the Marx Ayur website",
        `Name: ${d.name}`,
        `Email: ${d.email}`,
        d.phone ? `Phone: ${d.phone}` : "",
        d.subject ? `Subject: ${d.subject}` : "",
        "",
        d.message,
      ]
        .filter((l, i) => l || i === 5)
        .join("\n");
      whatsapp = waHref(number, text.slice(0, 1800));
    }
  } catch (e) {
    console.error("enquiry whatsapp link failed", e);
  }
  return { ok: true, whatsapp, message: "Message sent successfully! Thank you for reaching out. Our team will get back to you within 24 hours." };
}

export async function subscribe(_: PublicState, fd: FormData): Promise<PublicState> {
  const email = String(fd.get("email") || "").trim().toLowerCase();
  if (!z.string().email().safeParse(email).success) return { error: "Please enter a valid email address." };
  const ip = (await clientIp()) || "anon";
  if (!throttle(`sub:${ip}`, 5)) return { error: "Too many attempts." };
  // Marketing needs its own un-ticked opt-in (UK GDPR / PECR); the wording agreed to is stored.
  if (fd.get("consent") !== "on") return { error: "Please tick the box to agree to receive our emails." };
  await db.subscriber.upsert({ where: { email }, update: { isActive: true }, create: { email } });
  await recordConsent(["marketing"], { email });
  return { ok: true, message: "Thanks for subscribing!" };
}
