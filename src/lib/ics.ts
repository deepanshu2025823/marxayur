import "server-only";
import { sessionStart } from "./booking";

/**
 * Calendar invites for booking emails.
 *
 * "New booking in the branch came as an email, not as a calendar": every booking email
 * carries an iCalendar invite (METHOD:REQUEST), so Gmail, Outlook and Apple Mail offer
 * "Add to calendar" and most add it straight away. The UID is fixed per booking, so a
 * reschedule moves the same entry and a cancellation (METHOD:CANCEL) removes it.
 */

export type CalEvent = {
  uid: string;
  /** Higher = newer version of the same event (reschedules). */
  sequence: number;
  date: string; // YYYY-MM-DD, London wall clock
  time: string; // HH:MM, London wall clock
  durationMin: number;
  title: string;
  location: string;
  description: string;
  organizerEmail: string;
  organizerName: string;
  attendeeEmail: string;
  cancelled?: boolean;
};

export const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
export const text = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** RFC 5545 line folding: 75 octets, continuation lines start with a space. */
export function fold(line: string) {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export function eventTimes(e: Pick<CalEvent, "date" | "time" | "durationMin">) {
  const start = sessionStart(e.date, e.time);
  return { start, end: start + Math.max(5, e.durationMin) * 60_000 };
}

export function buildIcs(e: CalEvent) {
  const { start, end } = eventTimes(e);
  const method = e.cancelled ? "CANCEL" : "REQUEST";
  const lines = [
    "BEGIN:VCALENDAR",
    "PRODID:-//Marx Ayur//Bookings//EN",
    "VERSION:2.0",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `SEQUENCE:${Math.max(0, Math.floor(e.sequence))}`,
    `DTSTAMP:${utc(Date.now())}`,
    `DTSTART:${utc(start)}`,
    `DTEND:${utc(end)}`,
    `SUMMARY:${text(e.title)}`,
    `LOCATION:${text(e.location)}`,
    `DESCRIPTION:${text(e.description)}`,
    `ORGANIZER;CN=${text(e.organizerName)}:mailto:${e.organizerEmail}`,
    `ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:${e.attendeeEmail}`,
    `STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    "TRANSP:OPAQUE",
    ...(e.cancelled
      ? []
      : ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(e.title)}`, "TRIGGER:-PT2H", "END:VALARM"]),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return { method, content: lines.map(fold).join("\r\n") + "\r\n" };
}

/** "Add to Google Calendar" / "Outlook" buttons for the customer's email. */
export function addToCalendarHtml(e: Pick<CalEvent, "date" | "time" | "durationMin" | "title" | "location" | "description">) {
  const { start, end } = eventTimes(e);
  const g = new URL("https://calendar.google.com/calendar/render");
  g.searchParams.set("action", "TEMPLATE");
  g.searchParams.set("text", e.title);
  g.searchParams.set("dates", `${utc(start)}/${utc(end)}`);
  g.searchParams.set("details", e.description);
  g.searchParams.set("location", e.location);
  const o = new URL("https://outlook.live.com/calendar/0/deeplink/compose");
  o.searchParams.set("path", "/calendar/action/compose");
  o.searchParams.set("rru", "addevent");
  o.searchParams.set("subject", e.title);
  o.searchParams.set("startdt", new Date(start).toISOString());
  o.searchParams.set("enddt", new Date(end).toISOString());
  o.searchParams.set("body", e.description);
  o.searchParams.set("location", e.location);
  const btn = "display:inline-block;margin:4px 8px 4px 0;padding:10px 16px;border-radius:999px;background:#b85c38;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px";
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<p style="margin-top:20px"><strong>Add it to your calendar:</strong><br><a href="${esc(g.toString())}" style="${btn}">Google Calendar</a><a href="${esc(o.toString())}" style="${btn}">Outlook</a></p><p style="font-size:12px;color:#6b7280">Apple Calendar or another app: open the invite attached to this email.</p>`;
}
