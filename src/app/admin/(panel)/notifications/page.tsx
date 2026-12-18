import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { CHANNELS, ensureDefaultTemplates, NOTIFY_EVENTS, TEMPLATE_VARS } from "@/lib/notify";
import { Badge, Card, Field, Input, PageHeader, Pagination, parsePage, Table, Td, Textarea, Toggle } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/client";
import { cn } from "@/lib/utils";
import { saveTemplate, testEmail } from "./actions";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: PageProps<"/admin/notifications">) {
  const user = await requireUser("notifications.view");
  const sp = await searchParams;
  const tab = sp.tab === "logs" ? "logs" : "templates";
  const channel = (typeof sp.channel === "string" && (CHANNELS as readonly string[]).includes(sp.channel) ? sp.channel : "EMAIL") as (typeof CHANNELS)[number];
  await ensureDefaultTemplates();
  const settings = await getSetting("notifications");
  const manage = can(user, "notifications.manage");
  const { page, take, skip } = parsePage(sp, 30);
  const [templates, logs, logCount] = await Promise.all([
    db.notificationTemplate.findMany({ where: { channel } }),
    tab === "logs" ? db.notificationLog.findMany({ orderBy: { createdAt: "desc" }, take, skip, include: { booking: { select: { reference: true } } } }) : [],
    tab === "logs" ? db.notificationLog.count() : 0,
  ]);
  const status = [
    { ch: "Email", on: settings.emailEnabled && !!process.env.SMTP_HOST, hint: process.env.SMTP_USER ? `via ${process.env.SMTP_HOST}` : "SMTP env not set" },
    { ch: "SMS", on: settings.smsEnabled && !!settings.smsProvider, hint: settings.smsProvider || "Provider not configured" },
    { ch: "WhatsApp", on: settings.whatsappEnabled && !!settings.whatsappProvider, hint: settings.whatsappProvider || "Provider not configured" },
  ];
  const tabLink = (t: string, extra = "") => `/admin/notifications/?tab=${t}${extra}`;
  return (
    <>
      <PageHeader title="Notifications" icon="notifications" description="Message templates for booking events, delivery log and email test." />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {status.map((s) => (
          <div key={s.ch} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4">
            <span className={cn("grid size-10 place-items-center rounded-xl", s.on ? "bg-brand-50 text-brand-700" : "bg-gray-100 text-gray-400")}>
              <span className="mi">{s.ch === "Email" ? "mail" : s.ch === "SMS" ? "sms" : "chat"}</span>
            </span>
            <div>
              <p className="text-sm font-semibold">
                {s.ch} <Badge tone={s.on ? "green" : "gray"}>{s.on ? "Active" : "Off"}</Badge>
              </p>
              <p className="text-xs text-muted">{s.hint}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
        SMS and WhatsApp messages are logged as <strong>SKIPPED</strong> until a provider is configured (Settings → notifications, plus SMS_WEBHOOK_URL / WHATSAPP_WEBHOOK_URL). Provider API and per-message charges are billed separately by the provider.
      </p>
      <div className="mb-4 flex gap-1 border-b border-line">
        {[
          ["templates", "Templates"],
          ["logs", "Delivery log"],
        ].map(([k, l]) => (
          <Link key={k} href={tabLink(k)} className={cn("-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold", tab === k ? "border-brand-600 text-brand-700" : "border-transparent text-muted")}>
            {l}
          </Link>
        ))}
      </div>

      {tab === "templates" ? (
        <div className="grid gap-6 xl:grid-cols-3">
          <div className="space-y-4 xl:col-span-2">
            <div className="flex gap-2">
              {CHANNELS.map((c) => (
                <Link key={c} href={tabLink("templates", `&channel=${c}`)} className={cn("rounded-full px-4 py-1.5 text-sm font-semibold", c === channel ? "bg-brand-600 text-white" : "bg-white text-muted ring-1 ring-line")}>
                  {c}
                </Link>
              ))}
            </div>
            {NOTIFY_EVENTS.map((ev) => {
              const t = templates.find((x) => x.event === ev.key);
              if (!t) return null;
              return (
                <Card key={t.id} title={ev.label} actions={<Badge tone={t.isActive ? "green" : "gray"}>{t.isActive ? "Enabled" : "Disabled"}</Badge>}>
                  <ActionForm action={saveTemplate} className="space-y-3">
                    <fieldset disabled={!manage} className="space-y-3">
                      <input type="hidden" name="id" value={t.id} />
                      {channel === "EMAIL" && (
                        <Field label="Subject" name={`subject`}>
                          <Input name="subject" id={`subject-${t.id}`} defaultValue={t.subject ?? ""} />
                        </Field>
                      )}
                      {channel === "WHATSAPP" && (
                        <Field
                          label="Meta template name (optional)"
                          name="subject"
                          hint="WhatsApp Cloud API: name of the approved template, e.g. booking_confirmed or booking_confirmed:en_GB. Each {{variable}} in the message below fills {{1}}, {{2}}, … in order. Leave blank to send the message as plain text (only delivered within 24 h of the customer's last message)."
                        >
                          <Input name="subject" id={`subject-${t.id}`} defaultValue={t.subject ?? ""} placeholder="booking_confirmed" className="font-mono text-xs" />
                        </Field>
                      )}
                      <Field label={channel === "EMAIL" ? "Body (HTML)" : "Message"} name="body">
                        <Textarea name="body" id={`body-${t.id}`} rows={channel === "EMAIL" ? 6 : 3} defaultValue={t.body} className="font-mono text-xs" />
                      </Field>
                      <Toggle name="isActive" label="Send this message" defaultChecked={t.isActive} />
                      {manage && <SubmitButton>Save template</SubmitButton>}
                    </fieldset>
                  </ActionForm>
                </Card>
              );
            })}
          </div>
          <div className="space-y-6">
            <Card title="Available placeholders">
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATE_VARS.map((v) => (
                  <code key={v} className="rounded-md bg-brand-50 px-2 py-0.5 text-xs text-brand-800">{`{{${v}}}`}</code>
                ))}
              </div>
            </Card>
            {(manage || can(user, "notifications.send")) && (
              <Card title="Send a test email">
                <ActionForm action={testEmail} className="space-y-3">
                  <Field label="Recipient" name="to">
                    <Input name="to" type="email" defaultValue={user.email} required />
                  </Field>
                  <SubmitButton icon="send">Send test</SubmitButton>
                </ActionForm>
              </Card>
            )}
          </div>
        </div>
      ) : (
        <Card padded={false}>
          <Table head={["When", "Event", "Channel", "Recipient", "Booking", "Status", "Error"]}>
            {logs.map((l) => (
              <tr key={l.id}>
                <Td className="whitespace-nowrap text-xs">{l.createdAt.toLocaleString("en-GB", { timeZone: "Europe/London" })}</Td>
                <Td className="text-xs">{l.event}</Td>
                <Td>{l.channel}</Td>
                <Td className="text-xs">{l.recipient}</Td>
                <Td>{l.booking ? <Link href={`/admin/bookings/${l.bookingId}/`} className="font-mono text-xs text-brand-700">{l.booking.reference}</Link> : "—"}</Td>
                <Td>
                  <Badge tone={l.status === "SENT" ? "green" : l.status === "FAILED" ? "red" : "gray"}>{l.status}</Badge>
                </Td>
                <Td className="max-w-xs truncate text-xs text-red-600" title={l.error ?? ""}>
                  {l.error ?? ""}
                </Td>
              </tr>
            ))}
          </Table>
          <Pagination page={page} pages={Math.ceil(logCount / take)} baseHref="/admin/notifications/" params={{ tab: "logs" }} />
        </Card>
      )}
    </>
  );
}
