import "server-only";
import { importPKCS8, SignJWT } from "jose";
import { db } from "./db";

/*
 * Google Calendar sync, per clinic.
 *
 *  • Read  – events already in the clinic's Google Calendar (e.g. bookings from Justdial or phone)
 *            take up capacity, so online booking can never clash with them.
 *            Source: the Calendar API (when a service account is configured and the clinic has a
 *            Calendar ID) or, as a read-only fallback, the calendar's "secret address in iCal format".
 *  • Write – website/admin bookings are added to the clinic's Google Calendar, moved when
 *            rescheduled and removed when cancelled (needs the service account + Calendar ID).
 *
 * Service account: GOOGLE_SA_EMAIL and GOOGLE_SA_KEY (the private key, "\n" escapes allowed) in .env.
 * The clinic's calendar must be shared with GOOGLE_SA_EMAIL with "Make changes to events".
 */

const TZ = "Europe/London";
/** Prefix of event IDs we create, so our own events are never counted twice. Google IDs use base32hex (a–v, 0–9). */
const OWN_PREFIX = "mabk";
export const eventIdFor = (bookingId: number) => `${OWN_PREFIX}${String(bookingId).padStart(6, "0")}`;

export type BusyBlock = { date: string; start: number; end: number; title: string; source: "google" | "ical" };
type Loc = { id: number; gcalId: string | null; gcalIcalUrl: string | null };

/* ───────── Service-account auth ───────── */

export function serviceAccountEmail() {
  return process.env.GOOGLE_SA_EMAIL || "";
}
export function apiConfigured() {
  return !!(process.env.GOOGLE_SA_EMAIL && process.env.GOOGLE_SA_KEY);
}

let token: { value: string; exp: number } | null = null;
async function accessToken() {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  const key = await importPKCS8(process.env.GOOGLE_SA_KEY!.replace(/\\n/g, "\n"), "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/calendar" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(process.env.GOOGLE_SA_EMAIL!)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google auth failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return token.value;
}

async function gapi(path: string, init: RequestInit = {}) {
  const res = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json", ...(init.headers || {}) },
    signal: AbortSignal.timeout(12_000),
  });
  return res;
}

/* ───────── Time helpers (Europe/London) ───────── */

const partsFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function londonParts(d: Date) {
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}
/** UTC instant for a London wall-clock time. */
function londonToUtc(date: string, minutes: number) {
  const guess = new Date(`${date}T${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00Z`);
  const lp = londonParts(guess);
  const diff = (Date.parse(`${lp.date}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 60000 + (lp.minutes - minutes);
  return new Date(guess.getTime() - diff * 60000);
}
const addDay = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

/** Split an interval into per-day London blocks. */
function toBlocks(start: Date, end: Date, title: string, source: BusyBlock["source"]): BusyBlock[] {
  const out: BusyBlock[] = [];
  const s = londonParts(start);
  const e = londonParts(end);
  for (let d = s.date; d <= e.date; d = addDay(d, 1)) {
    const from = d === s.date ? s.minutes : 0;
    const to = d === e.date ? e.minutes : 24 * 60;
    if (to > from) out.push({ date: d, start: from, end: to, title, source });
    if (out.length > 60) break;
  }
  return out;
}

/* ───────── Readers ───────── */

type ApiEvent = { id: string; status?: string; summary?: string; transparency?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string } };

async function readApi(calendarId: string, from: string, to: string): Promise<BusyBlock[]> {
  const q = new URLSearchParams({
    timeMin: londonToUtc(from, 0).toISOString(),
    timeMax: londonToUtc(addDay(to, 1), 0).toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "2500",
  });
  const res = await gapi(`/calendars/${encodeURIComponent(calendarId)}/events?${q}`);
  if (!res.ok) throw new Error(`Google Calendar read failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  const j = (await res.json()) as { items?: ApiEvent[] };
  const out: BusyBlock[] = [];
  for (const ev of j.items || []) {
    if (ev.status === "cancelled" || ev.transparency === "transparent" || ev.id.startsWith(OWN_PREFIX)) continue;
    if (!ev.start?.dateTime || !ev.end?.dateTime) continue; // all-day entries are notes, not appointments
    out.push(...toBlocks(new Date(ev.start.dateTime), new Date(ev.end.dateTime), ev.summary || "Busy", "google"));
  }
  return out;
}

/** Minimal iCal parser: timed VEVENTs (UTC, TZID or floating London time). Recurring rules are not expanded. */
function parseIcal(text: string): BusyBlock[] {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const out: BusyBlock[] = [];
  let ev: Record<string, string> | null = null;
  const when = (key: string) => {
    if (!ev) return null;
    const k = Object.keys(ev).find((x) => x === key || x.startsWith(key + ";"));
    if (!k) return null;
    const v = ev[k];
    if (/VALUE=DATE(?!-)/.test(k) || /^\d{8}$/.test(v)) return null; // all-day
    const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
    if (!m) return null;
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    const mins = Number(m[4]) * 60 + Number(m[5]);
    if (m[7] === "Z") return new Date(`${date}T${m[4]}:${m[5]}:${m[6]}Z`);
    return londonToUtc(date, mins); // TZID=Europe/London or floating – the clinics are all in the UK
  };
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") ev = {};
    else if (line === "END:VEVENT" && ev) {
      const uid = ev.UID || "";
      const transparent = ev.TRANSP === "TRANSPARENT";
      const cancelled = ev.STATUS === "CANCELLED";
      const s = when("DTSTART");
      const e = when("DTEND");
      if (s && e && !transparent && !cancelled && !uid.startsWith(OWN_PREFIX)) out.push(...toBlocks(s, e, (ev.SUMMARY || "Busy").replace(/\\,/g, ",").replace(/\\n/g, " "), "ical"));
      ev = null;
    } else if (ev) {
      const i = line.indexOf(":");
      if (i > 0) ev[line.slice(0, i)] = line.slice(i + 1);
    }
  }
  return out;
}

async function readIcal(url: string): Promise<BusyBlock[]> {
  const res = await fetch(url.replace(/^webcal:/i, "https:"), { signal: AbortSignal.timeout(12_000), cache: "no-store" });
  if (!res.ok) throw new Error(`iCal feed failed (${res.status})`);
  return parseIcal(await res.text());
}

/* ───────── Cached busy lookup ───────── */

const TTL = 90_000;
const g = globalThis as unknown as { __maBusy?: Map<string, { exp: number; data: Promise<BusyBlock[]> }> };
const busyCache = (g.__maBusy ??= new Map());
export const lastSyncError = new Map<number, string>();

export function calendarLinked(loc: Loc) {
  return !!((loc.gcalId && apiConfigured()) || loc.gcalIcalUrl);
}

/** Busy blocks from the clinic's Google Calendar between two dates (inclusive). Never throws. */
export async function externalBusy(loc: Loc, from: string, to: string = from): Promise<BusyBlock[]> {
  if (!calendarLinked(loc)) return [];
  // iCal feeds are fetched whole, so cache them per clinic; API reads are cached per range.
  const useApi = !!(loc.gcalId && apiConfigured());
  const key = useApi ? `api|${loc.id}|${loc.gcalId}|${from}|${to}` : `ical|${loc.id}|${loc.gcalIcalUrl}`;
  let hit = busyCache.get(key);
  if (!hit || hit.exp < Date.now()) {
    const data = (useApi ? readApi(loc.gcalId!, from, to) : readIcal(loc.gcalIcalUrl!))
      .then((d) => {
        lastSyncError.delete(loc.id);
        return d;
      })
      .catch((e) => {
        lastSyncError.set(loc.id, e instanceof Error ? e.message : String(e));
        console.error("Google Calendar read failed", loc.id, e);
        busyCache.delete(key);
        return [] as BusyBlock[];
      });
    hit = { exp: Date.now() + TTL, data };
    busyCache.set(key, hit);
    if (busyCache.size > 500) for (const k of [...busyCache.keys()].slice(0, 100)) busyCache.delete(k);
  }
  return (await hit.data).filter((b: BusyBlock) => b.date >= from && b.date <= to);
}

export function clearBusyCache() {
  busyCache.clear();
}

/* ───────── Writer ───────── */

const pad = (n: number) => String(n).padStart(2, "0");
const wall = (date: string, mins: number) => `${date}T${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}:00`;

/** Create / update / remove the Google event for a booking. Never throws; returns a short status. */
export async function syncBookingToGoogle(bookingId: number): Promise<"skipped" | "saved" | "removed" | "failed"> {
  try {
    if (!apiConfigured()) return "skipped";
    const b = await db.booking.findUnique({ where: { id: bookingId }, include: { customer: true, location: true } });
    if (!b || !b.location.gcalId) return "skipped";
    const cal = encodeURIComponent(b.location.gcalId);
    const id = eventIdFor(b.id);
    if (b.status === "CANCELLED" || b.status === "NO_SHOW") {
      const r = await gapi(`/calendars/${cal}/events/${id}`, { method: "DELETE" });
      clearBusyCache();
      return r.ok || r.status === 404 || r.status === 410 ? "removed" : "failed";
    }
    const date = b.date.toISOString().slice(0, 10);
    const [h, m] = b.time.split(":").map(Number);
    const start = h * 60 + m;
    const base = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
    const event = {
      id,
      summary: `${b.serviceName} – ${b.customer.name}`,
      location: `${b.location.name}, ${b.location.address}`,
      description: [
        `Marx Ayur booking ${b.reference} (${b.status.replace(/_/g, " ").toLowerCase()})`,
        `Customer: ${b.customer.name}`,
        `Mobile: ${b.customer.mobile}`,
        b.customer.email ? `Email: ${b.customer.email}` : "",
        b.customerNotes ? `Notes: ${b.customerNotes}` : "",
        base ? `Manage: ${base}/admin/bookings/${b.id}/` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      start: { dateTime: wall(date, start), timeZone: TZ },
      end: { dateTime: wall(date, start + b.durationMin), timeZone: TZ },
      status: "confirmed",
      colorId: b.status === "PENDING" ? "5" : "10",
      extendedProperties: { private: { marxayurBookingId: String(b.id) } },
    };
    let r = await gapi(`/calendars/${cal}/events/${id}`, { method: "PUT", body: JSON.stringify(event) });
    if (r.status === 404) r = await gapi(`/calendars/${cal}/events`, { method: "POST", body: JSON.stringify(event) });
    clearBusyCache();
    if (!r.ok) {
      const msg = `Google Calendar write failed (${r.status}): ${(await r.text()).slice(0, 200)}`;
      lastSyncError.set(b.locationId, msg);
      console.error(msg);
      return "failed";
    }
    return "saved";
  } catch (e) {
    console.error("syncBookingToGoogle", bookingId, e);
    return "failed";
  }
}

/** Remove the Google event of a booking that is being deleted (call before deleting the row). */
export async function removeGoogleEvent(locationGcalId: string | null, bookingId: number) {
  if (!apiConfigured() || !locationGcalId) return;
  try {
    await gapi(`/calendars/${encodeURIComponent(locationGcalId)}/events/${eventIdFor(bookingId)}`, { method: "DELETE" });
    clearBusyCache();
  } catch (e) {
    console.error("removeGoogleEvent", bookingId, e);
  }
}

/** Connection test for the admin: reads the next 7 days. */
export async function testCalendar(loc: Loc): Promise<{ ok: boolean; message: string }> {
  if (!calendarLinked(loc)) return { ok: false, message: "No calendar linked to this clinic." };
  const today = londonParts(new Date()).date;
  try {
    const useApi = !!(loc.gcalId && apiConfigured());
    const blocks = useApi ? await readApi(loc.gcalId!, today, addDay(today, 7)) : (await readIcal(loc.gcalIcalUrl!)).filter((b) => b.date >= today && b.date <= addDay(today, 7));
    clearBusyCache();
    return { ok: true, message: `Connected via ${useApi ? "Google Calendar API" : "iCal address"} — ${blocks.length} appointment${blocks.length === 1 ? "" : "s"} found in the next 7 days.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
