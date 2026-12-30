import { headers } from "next/headers";
import { db } from "@/lib/db";
import { can, getCurrentUser } from "@/lib/auth";
import { feedToken } from "@/lib/calendar-feed";
import { userBranch } from "@/lib/rbac-admin";
import { Badge, Card } from "@/components/admin/ui";
import { ActionButton, CopyField } from "@/components/admin/client";
import { removeCalendarFeed, resetCalendarFeed } from "@/app/admin/(panel)/profile/actions";

/** "Calendar sync": the user's private booking feed for Google / Apple / Outlook calendars. */
export async function CalendarFeedCard({ userId, className }: { userId: number; className?: string }) {
  const me = await getCurrentUser();
  if (!me || me.id !== userId) return null;
  const u = await db.user.findUniqueOrThrow({ where: { id: me.id }, select: { id: true, calendarFeedKey: true, location: { select: { name: true } } } });
  const feedAllowed = can(me, "calendar.view") || can(me, "bookings.view") || can(me, "bookings.view_own");
  const h = await headers();
  const host = (h.get("x-forwarded-host") || h.get("host") || "").split(",")[0]!.trim();
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const origin = host && !local ? `${(h.get("x-forwarded-proto") || "https").split(",")[0]!.trim()}://${host}` : (process.env.NEXT_PUBLIC_SITE_URL || `http://${host}`).replace(/\/$/, "");
  const feedBase = u.calendarFeedKey ? `${origin}/api/calendar/feed/${feedToken(u.id, u.calendarFeedKey)}.ics` : null;
  const perClinic = feedBase && can(me, "bookings.view") && userBranch(me) == null ? await db.location.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true, name: true } }) : [];
  const feedScope = !can(me, "bookings.view") ? "your own appointments" : userBranch(me) == null ? "bookings at every clinic" : `bookings at ${u.location?.name ?? "your clinic"}`;
  const feeds = feedBase ? [{ label: perClinic.length ? "All clinics" : "My calendar", url: feedBase }, ...perClinic.map((l) => ({ label: l.name, url: `${feedBase}?clinic=${l.id}` }))] : [];
  if (!feedAllowed) return null;
  return (
    <Card
      title="Calendar sync"
      className={className}
      actions={feedBase ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}
    >
      <div id="calendar-feed" className="space-y-4 scroll-mt-24">
        <p className="text-sm text-muted">
          See {feedScope} in your own calendar app (Google Calendar, iPhone / Apple Calendar or Outlook). Add the link once; new, moved and cancelled bookings then update by themselves. No Google account set-up is needed.
        </p>
        {feedBase ? (
          <>
            <div className="space-y-3">
              {feeds.map((f) => (
                <div key={f.url} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">{f.label}</span>
                    <span className="flex flex-wrap gap-3 text-sm font-semibold">
                      <a className="text-brand-700 underline underline-offset-4" target="_blank" rel="noreferrer" href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(f.url.replace(/^https?:/, "webcal:"))}`}>
                        Add to Google Calendar
                      </a>
                      <a className="text-brand-700 underline underline-offset-4" href={f.url.replace(/^https?:/, "webcal:")}>
                        Add to Apple / Outlook
                      </a>
                    </span>
                  </div>
                  <CopyField value={f.url} label={`${f.label} calendar link`} />
                </div>
              ))}
            </div>
            <details className="rounded-xl bg-brand-50 p-4 text-sm text-ink">
              <summary className="cursor-pointer font-semibold">How to add it by hand</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li><strong>Google Calendar</strong> (on a computer): Other calendars → + → From URL → paste the link → Add calendar. It then shows on your phone too.</li>
                <li><strong>iPhone</strong>: Settings → Calendar → Accounts → Add Account → Other → Add Subscribed Calendar → paste the link.</li>
                <li><strong>Outlook</strong>: Add calendar → Subscribe from web → paste the link.</li>
              </ul>
              <p className="mt-2 text-xs text-muted">Apple and Outlook check for changes every 15–60 minutes; Google Calendar can take a few hours. Booking emails still bring an invite straight away.</p>
            </details>
            <p className="text-xs text-muted">Keep this link private: anyone who has it can see these bookings. If it was shared by mistake, reset it.</p>
            <div className="flex flex-wrap gap-2">
              <ActionButton action={resetCalendarFeed} fields={{}} icon="autorenew" confirm="Create a new link? The current link stops working and must be replaced in your calendar app.">
                Reset link
              </ActionButton>
              <ActionButton action={removeCalendarFeed} fields={{}} icon="link_off" variant="ghost" confirm="Turn off the calendar link? Your calendar app will stop showing bookings.">
                Turn off
              </ActionButton>
            </div>
          </>
        ) : (
          <ActionButton action={resetCalendarFeed} fields={{}} icon="calendar_add_on" variant="primary">
            Create my calendar link
          </ActionButton>
        )}
      </div>
    </Card>
  );
}
