import Link from "next/link";
import { db } from "@/lib/db";
import { can, type SessionUser } from "@/lib/auth";
import { bookingScope, hasFullBookingAccess, userBranch } from "@/lib/rbac-admin";
import { getDoctorOptions } from "@/lib/doctors";
import { addDays, dateStr, fmtTime12, isDateStr, londonNow, mtime, tmin, toDbDate, weekdayOf } from "@/lib/booking";
import { humanize, inputCls, LinkBtn, PageHeader } from "@/components/admin/ui";
import { AutoFilterForm } from "@/components/admin/AutoFilterForm";
import { STATUS_META } from "@/components/admin/dashboard";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { calendarLinked, externalBusy } from "@/lib/gcal";

const fmt = (s: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(toDbDate(s));
const STATUS: Record<string, { key: string; label: string; color: string; icon: string }> = {
  ...Object.fromEntries(STATUS_META.map((s) => [s.key, s])),
  GOOGLE: { key: "GOOGLE", label: "Google Calendar", color: "#4285f4", icon: "event" },
};
/** Bookings open in the admin; appointments that came from Google Calendar open that day in Google Calendar. */
const evHref = (base: string, ev: { id: number; day?: string }) =>
  ev.id < 0 && ev.day ? `https://calendar.google.com/calendar/r/day/${ev.day.replace(/-/g, "/")}` : `${base}/bookings/${ev.id}/`;
const VIEWS = [
  { key: "day", label: "Day" },
  { key: "workweek", label: "Work week" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
] as const;
const HOUR = 64; // px per hour in time grids

type Ev = {
  id: number;
  start: number;
  end: number;
  time: string;
  status: string;
  name: string;
  service: string;
  clinic: string;
  locationId: number;
  doctor: string | null;
  doctorId: number | null;
  cancelAsked?: boolean;
  ref: string;
  day?: string;
};

/** Assigns side-by-side lanes to overlapping events (classic calendar layout). */
function layout(events: Ev[]) {
  const sorted = [...events].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: { ev: Ev; lane: number; lanes: number }[] = [];
  let cluster: { ev: Ev; lane: number }[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster) out.push({ ...c, lanes });
    cluster = [];
  };
  for (const ev of sorted) {
    if (ev.start >= clusterEnd && cluster.length) flush();
    const laneEnds: number[] = [];
    for (const c of cluster) laneEnds[c.lane] = Math.max(laneEnds[c.lane] ?? 0, c.ev.end);
    let lane = laneEnds.findIndex((e) => e <= ev.start);
    if (lane === -1) lane = laneEnds.length;
    cluster.push({ ev, lane });
    clusterEnd = Math.max(clusterEnd, ev.end);
  }
  if (cluster.length) flush();
  return out;
}

/** Same day in another month (clamped to its length). */
function monthShift(d: string, n: number) {
  const y = +d.slice(0, 4);
  const m = +d.slice(5, 7) - 1 + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return dateStr(new Date(Date.UTC(y, m, Math.min(+d.slice(8), last))));
}
function miniDays(d: string) {
  const first = d.slice(0, 8) + "01";
  const from = addDays(first, -((weekdayOf(first) + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => addDays(from, i));
}

/**
 * Outlook-style calendar (day, work week, week, month) used by the admin panel and the Doctor Panel.
 * The Doctor Panel only ever shows the signed-in practitioner's own appointments.
 */
export async function CalendarView({ user, sp, panel }: { user: SessionUser; sp: Record<string, string | string[] | undefined>; panel: "admin" | "doctor" }) {
  const own = panel === "doctor";
  const root = own ? "/doctor" : "/admin";
  const base = own ? "/doctor/" : "/admin/calendar/";
  const view = VIEWS.find((v) => v.key === sp.view)?.key ?? "week";
  const weekly = view === "week" || view === "workweek";
  const now = londonNow();
  const today = now.date;
  const date = typeof sp.date === "string" && isDateStr(sp.date) ? sp.date : today;
  const location = typeof sp.location === "string" ? sp.location : "";
  const doctor = typeof sp.doctor === "string" ? sp.doctor : "";
  const showCancelled = sp.cancelled === "1";
  const full = !own && hasFullBookingAccess(user);
  const canCreate = !own && can(user, "bookings.create");

  let start: string, end: string, prev: string, next: string, title: string;
  if (view === "day") {
    start = end = date;
    prev = addDays(date, -1);
    next = addDays(date, 1);
    title = fmt(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  } else if (weekly) {
    start = addDays(date, -((weekdayOf(date) + 6) % 7)); // Monday
    end = addDays(start, view === "week" ? 6 : 4);
    prev = addDays(start, -7);
    next = addDays(start, 7);
    title =
      start.slice(0, 7) === end.slice(0, 7)
        ? `${fmt(start, { day: "numeric" })} – ${fmt(end, { day: "numeric", month: "long", year: "numeric" })}`
        : `${fmt(start, { day: "numeric", month: "short" })} – ${fmt(end, { day: "numeric", month: "short", year: "numeric" })}`;
  } else {
    const first = date.slice(0, 8) + "01";
    start = addDays(first, -((weekdayOf(first) + 6) % 7));
    end = addDays(start, 41);
    const m = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, 1));
    prev = dateStr(new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() - 1, 1)));
    next = dateStr(new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1)));
    title = fmt(first, { month: "long", year: "numeric" });
  }

  const [bookings, locations, doctors, timeOff] = await Promise.all([
    db.booking.findMany({
      where: {
        AND: [
          own ? { practitioner: { is: { userId: user.id } } } : bookingScope(user),
          { date: { gte: toDbDate(start), lte: toDbDate(end) } },
          +location ? { locationId: +location } : {},
          doctor === "none" ? { practitionerId: null } : +doctor ? { practitionerId: +doctor } : {},
          showCancelled ? {} : { status: { notIn: ["CANCELLED"] } },
        ],
      },
      include: { customer: { select: { name: true } }, location: { select: { shortName: true } }, practitioner: { select: { name: true } }, cancelRequests: { where: { status: { in: ["PENDING", "PROCESSING"] } }, select: { id: true } } },
      orderBy: [{ date: "asc" }, { time: "asc" }],
      take: 2000,
    }),
    db.location.findMany({ where: { isActive: true, ...(userBranch(user) ? { id: userBranch(user)! } : {}) }, select: { id: true, name: true, shortName: true, gcalId: true, gcalIcalUrl: true }, orderBy: { sortOrder: "asc" } }),
    full ? getDoctorOptions(user) : Promise.resolve([]),
    db.blockedSlot.findMany({
      where: {
        date: { gte: toDbDate(start), lte: toDbDate(end) },
        ...(own ? { OR: [{ teamMember: { is: { userId: user.id } } }, { teamMemberId: null, location: { is: { team: { some: { userId: user.id } } } } }, { teamMemberId: null, locationId: null }] } : {}),
      },
      select: { date: true, startTime: true, endTime: true, locationId: true, teamMemberId: true, reason: true },
    }),
  ]);

  const byDay = new Map<string, Ev[]>();
  for (const b of bookings) {
    const k = dateStr(b.date);
    const s = tmin(b.time);
    const ev: Ev = {
      id: b.id,
      start: s,
      end: s + Math.max(15, b.durationMin),
      time: b.time,
      status: b.status,
      name: b.customer.name,
      service: b.serviceName,
      clinic: b.location.shortName,
      locationId: b.locationId,
      doctor: b.practitioner?.name ?? null,
      doctorId: b.practitionerId,
      cancelAsked: b.cancelRequests.length > 0,
      ref: b.reference,
    };
    byDay.set(k, [...(byDay.get(k) ?? []), ev]);
  }

  // Appointments from each clinic's linked Google Calendar (Justdial, phone, …)
  if (full && !doctor) {
    const linked = locations.filter((l) => (!location || l.id === +location) && calendarLinked(l));
    const ext = await Promise.all(linked.map(async (l) => (await externalBusy(l, start, end)).map((x) => ({ ...x, l }))));
    let n = 0;
    for (const x of ext.flat()) {
      const ev: Ev = { id: -++n, start: x.start, end: Math.max(x.end, x.start + 15), time: mtime(x.start), status: "GOOGLE", name: x.title, service: "From Google Calendar", clinic: x.l.shortName, locationId: x.l.id, doctor: null, doctorId: null, ref: "", day: x.date };
      byDay.set(x.date, [...(byDay.get(x.date) ?? []), ev]);
    }
    if (n) for (const [k, list] of byDay) byDay.set(k, list.sort((a, b) => a.start - b.start));
  }

  // Visible hours: at least 9:00–19:00, widened to fit every appointment.
  const all = [...byDay.values()].flat();
  const gridStart = Math.min(9 * 60, ...all.map((e) => Math.floor(e.start / 60) * 60));
  const gridEnd = Math.max(19 * 60, ...all.map((e) => Math.ceil(e.end / 60) * 60));
  const hours = Array.from({ length: (gridEnd - gridStart) / 60 }, (_, i) => gridStart + i * 60);
  const gridH = ((gridEnd - gridStart) / 60) * HOUR;
  const nowTop = ((now.minutes - gridStart) / 60) * HOUR;
  const showNow = now.minutes >= gridStart && now.minutes <= gridEnd;

  const q = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ view, date, location, doctor, cancelled: showCancelled ? "1" : "", ...o })) if (v) p.set(k, v);
    return `${base}?${p}`;
  };
  const days = weekly ? Array.from({ length: view === "week" ? 7 : 5 }, (_, i) => addDays(start, i)) : [date];
  const inRange = view === "month" ? bookings.filter((b) => dateStr(b.date).slice(0, 7) === date.slice(0, 7)).length : bookings.length;
// Day view: one column per doctor for a single clinic (Outlook's "people" view), otherwise one per clinic.
  const oneClinic = locations.length === 1 ? locations[0].id : +location || null;
  const roster = oneClinic ? doctors.filter((d) => d.locationId === oneClinic && (!+doctor || d.id === +doctor)) : [];
  type Col = { key: string; label: string; filter: (e: Ev) => boolean; locationId: number | null; doctorId: number | null };
  const dayCols: Col[] | null =
    view !== "day" || own
      ? null
      : oneClinic && roster.length
        ? [
            ...roster.map((d) => ({ key: `d${d.id}`, label: d.name, filter: (e: Ev) => e.doctorId === d.id, locationId: oneClinic, doctorId: d.id })),
            ...((byDay.get(date) ?? []).some((e) => !roster.some((d) => d.id === e.doctorId)) ? [{ key: "none", label: "Not assigned", filter: (e: Ev) => !roster.some((d) => d.id === e.doctorId), locationId: oneClinic, doctorId: null }] : []),
          ]
        : locations.length > 1
          ? locations.map((l) => ({ key: String(l.id), label: l.shortName, filter: (e: Ev) => e.locationId === l.id, locationId: l.id, doctorId: null }))
          : null;
  /** Closed / time-off periods to grey out in a column. */
  const offFor = (d: string, loc: number | null, doc: number | null) =>
    timeOff
      .filter((x) => dateStr(x.date) === d && (x.teamMemberId ? own || (doc != null && x.teamMemberId === doc) : own || x.locationId == null || (loc != null && x.locationId === loc)))
      .map((x) => ({ from: Math.max(gridStart, x.startTime ? tmin(x.startTime) : gridStart), to: Math.min(gridEnd, x.endTime ? tmin(x.endTime) : gridEnd), label: x.reason || (x.teamMemberId ? "Time off" : "Closed") }))
      .filter((x) => x.to > x.from);
  const newHref = (d: string, mins: number, loc: number | null, doc: number | null) =>
    `/admin/bookings/new/?${new URLSearchParams({ date: d, time: mtime(mins), ...(loc ? { location: String(loc) } : {}), ...(doc ? { doctor: String(doc) } : {}) })}`;

  /* ── Pieces ── */
  const eventBlock = ({ ev, lane, lanes }: { ev: Ev; lane: number; lanes: number }) => {
    const meta = STATUS[ev.status] ?? STATUS.NO_SHOW;
    const top = ((ev.start - gridStart) / 60) * HOUR;
    const h = Math.max(((ev.end - ev.start) / 60) * HOUR - 2, 22);
    const tiny = h < 44;
    return (
      <Link
        href={evHref(root, ev)}
        title={`${fmtTime12(ev.time)}–${fmtTime12(mtime(ev.end))} · ${ev.name} · ${ev.service} · ${ev.clinic}${ev.doctor ? ` · ${ev.doctor}` : ""} · ${humanize(ev.status)}`}
        className={cn(
          "absolute overflow-hidden rounded-lg border-l-[3px] bg-white px-2 py-1 text-[12px] leading-tight shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-black/5 transition hover:z-20 hover:shadow-lift focus-visible:z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400",
          ev.status === "CANCELLED" && "bg-[repeating-linear-gradient(135deg,#fff_0_6px,#f3f4f6_6px_12px)]",
        )}
        style={{ top, height: h, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)`, borderLeftColor: meta.color, ...(ev.status === "CANCELLED" ? {} : { background: `color-mix(in srgb, ${meta.color} 8%, white)` }) }}
      >
        <span className={cn("block truncate font-medium text-ink", ev.status === "CANCELLED" && "line-through")}>
          {ev.cancelAsked && <Icon name="event_busy" title="Cancellation requested" className="mr-1 align-[-2px] text-sm text-amber-700" />}
          {tiny ? `${fmtTime12(ev.time)} ` : ""}
          {ev.name}
        </span>
        {!tiny && (
          <>
            <span className="block truncate text-[11px] text-muted">
              {fmtTime12(ev.time)} – {fmtTime12(mtime(ev.end))}
            </span>
            {h >= 46 && <span className="block truncate text-[11px] text-muted">{ev.service}</span>}
            {h >= 60 && !own && ev.doctor && !(dayCols && roster.length) && <span className="block truncate text-[11px] text-muted">{ev.doctor}</span>}
            {h >= 84 && !dayCols && <span className="block truncate text-[11px] text-muted">{ev.clinic}</span>}
          </>
        )}
      </Link>
    );
  };

  const timeGrid = (columns: { key: string; label: React.ReactNode; date: string; events: Ev[]; highlight?: boolean; locationId?: number | null; doctorId?: number | null }[]) => (
    <div className="overflow-x-auto">
      <div style={{ minWidth: Math.max(640, columns.length * 130 + 64) }}>
        {/* header */}
        <div className="flex border-b border-line/80 bg-white">
          <div className="w-16 shrink-0" />
          {columns.map((c) => (
            <div key={c.key} className="min-w-0 flex-1 border-l border-line/60 px-2 py-2.5 text-center">
              {c.label}
            </div>
          ))}
        </div>
        <div className="relative flex" style={{ height: gridH }}>
          {/* hour labels */}
          <div className="relative w-16 shrink-0">
            {hours.map((h, i) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] tabular-nums text-muted" style={{ top: i * HOUR }}>
                {i === 0 ? "" : fmtTime12(mtime(h)).replace(":00", "")}
              </span>
            ))}
          </div>
          {columns.map((c) => (
            <div key={c.key} className={cn("relative min-w-0 flex-1 border-l border-line/60", c.highlight && "bg-brand-50/30")}>
              {hours.map((h, i) => (
                <div key={h} className="absolute inset-x-0 border-t border-line/60" style={{ top: i * HOUR }}>
                  <div className="border-t border-dashed border-line/40" style={{ marginTop: HOUR / 2 - 1 }} />
                </div>
              ))}
              {offFor(c.date, c.locationId ?? null, c.doctorId ?? null).map((x, i) => (
                <div
                  key={`off${i}`}
                  className="absolute inset-x-0 overflow-hidden bg-[repeating-linear-gradient(135deg,#eef0ef_0_6px,#f7f8f7_6px_12px)] px-2 py-1 text-[11px] text-muted"
                  style={{ top: ((x.from - gridStart) / 60) * HOUR, height: ((x.to - x.from) / 60) * HOUR }}
                >
                  {x.label}
                </div>
              ))}
              {canCreate &&
                hours
                  .filter((h) => c.date > today || (c.date === today && h > now.minutes))
                  .map((h) => (
                    <Link
                      key={`new${h}`}
                      href={newHref(c.date, h, c.locationId ?? (+location || null), c.doctorId ?? (+doctor || null))}
                      prefetch={false}
                      tabIndex={-1}
                      aria-label={`New booking, ${fmt(c.date, { day: "numeric", month: "long" })} at ${fmtTime12(mtime(h))}`}
                      className="group/slot absolute inset-x-0 hover:bg-brand-50/70"
                      style={{ top: ((h - gridStart) / 60) * HOUR, height: HOUR }}
                    >
                      <span className="hidden items-center gap-1 p-1.5 text-[11px] font-medium text-brand-700 group-hover/slot:flex">
                        <Icon name="add" className="text-sm" /> New booking
                      </span>
                    </Link>
                  ))}
              {layout(c.events).map((l) => eventBlock(l))}
              {c.date === today && showNow && (
                <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: nowTop }} aria-hidden>
                  <span className="-ml-1 size-2.5 rounded-full bg-red-500" />
                  <span className="h-0.5 flex-1 bg-red-500" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const agendaItem = (ev: Ev) => {
    const meta = STATUS[ev.status] ?? STATUS.NO_SHOW;
    return (
      <li key={ev.id}>
        <Link href={evHref(root, ev)} className="flex items-stretch gap-3 px-4 py-3 transition hover:bg-gray-50">
          <span className="w-16 shrink-0 text-sm">
            <span className="block font-medium tabular-nums">{fmtTime12(ev.time)}</span>
            <span className="block text-[11px] text-muted">{ev.end - ev.start} min</span>
          </span>
          <span className="w-1 shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className={cn("block truncate font-medium", ev.status === "CANCELLED" && "text-muted line-through")}>{ev.name}</span>
            <span className="block truncate text-xs text-muted">{ev.service}</span>
            <span className="block truncate text-xs text-muted">
              {ev.clinic}
              {ev.doctor ? ` · ${ev.doctor}` : ""}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 self-center rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-ink">
            <span className="size-2 rounded-full" style={{ background: meta.color }} aria-hidden />
            {meta.label}
          </span>
        </Link>
      </li>
    );
  };

  const agenda = (list: string[]) => (
    <div className="divide-y divide-line/80">
      {list.map((d) => {
        const evs = byDay.get(d) ?? [];
        return (
          <section key={d} aria-label={fmt(d, { weekday: "long", day: "numeric", month: "long" })}>
            <Link href={q({ view: "day", date: d })} className="flex items-center gap-3 bg-[#f7f9f8] px-4 py-2.5">
              <span className={cn("grid size-9 place-items-center rounded-full text-sm font-medium", d === today ? "bg-brand-700 text-white" : "bg-white text-ink ring-1 ring-line")}>{+d.slice(8)}</span>
              <span className="flex-1 text-sm font-medium">
                {fmt(d, { weekday: "long" })}
                <span className="block text-xs font-normal text-muted">{fmt(d, { month: "long", year: "numeric" })}</span>
              </span>
              <span className="text-xs text-muted">{evs.length ? `${evs.length} appt${evs.length === 1 ? "" : "s"}` : "Free"}</span>
            </Link>
            {evs.length > 0 && (
              <ul className="divide-y divide-line/60">
                {evs.map((ev) => agendaItem(ev))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );

  const dayHeader = (d: string) => (
    <Link href={q({ view: "day", date: d })} className="group inline-flex flex-col items-center gap-0.5">
      <span className={cn("text-[11px] font-medium uppercase tracking-wide", d === today ? "text-brand-700" : "text-muted")}>{fmt(d, { weekday: "short" })}</span>
      <span className={cn("grid size-8 place-items-center rounded-full text-base font-medium transition", d === today ? "bg-brand-700 text-white" : "text-ink group-hover:bg-gray-100")}>{+d.slice(8)}</span>
      <span className="text-[11px] text-muted">{(byDay.get(d) ?? []).length || "–"}</span>
    </Link>
  );

  return (
    <>
      <PageHeader
        title={own ? "My calendar" : "Calendar"}
        icon="calendar_month"
        description={`${inRange} appointment${inRange === 1 ? "" : "s"} ${view === "day" ? "on this day" : weekly ? "this week" : "this month"}`}
        actions={
          <>
            <LinkBtn href={own ? "#calendar-feed" : "/admin/profile/#calendar-feed"} icon="sync" variant="secondary" className="h-11">
              Sync to my phone calendar
            </LinkBtn>
            {canCreate && (
              <LinkBtn href="/admin/bookings/new/" icon="add" className="h-11">
                New booking
              </LinkBtn>
            )}
          </>
        }
      />

      {/* Toolbar */}
      <div className="mb-4 rounded-2xl border border-line/80 bg-white p-3 shadow-[0_1px_2px_rgb(16_40_28/0.04)] sm:p-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <Link href={q({ date: prev })} className="grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-line transition hover:bg-gray-50" aria-label={`Previous ${view === "workweek" ? "week" : view}`}>
              <Icon name="chevron_left" />
            </Link>
            <Link href={q({ date: next })} className="grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-line transition hover:bg-gray-50" aria-label={`Next ${view === "workweek" ? "week" : view}`}>
              <Icon name="chevron_right" />
            </Link>
            <Link
              href={q({ date: today })}
              className={cn("inline-flex h-11 shrink-0 items-center rounded-xl px-3.5 text-sm font-medium ring-1 transition", start <= today && today <= end ? "text-muted ring-line" : "bg-brand-50 text-brand-800 ring-brand-200 hover:bg-brand-100")}
            >
              Today
            </Link>
            <h2 className="order-first w-full min-w-0 text-lg font-bold tracking-tight sm:order-none sm:ml-1 sm:w-auto sm:truncate sm:text-xl">{title}</h2>
          </div>

          <div className="flex flex-col gap-2 border-t border-line/70 pt-3 sm:flex-row sm:flex-wrap sm:items-center">
            <nav aria-label="Calendar view" className="grid grid-cols-4 rounded-xl bg-[#eef2ef] p-1">
              {VIEWS.map(({ key: v, label }) => (
                <Link
                  key={v}
                  href={q({ view: v })}
                  aria-current={view === v ? "page" : undefined}
                  className={cn("inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg px-2 text-sm transition sm:px-4", view === v ? "bg-white font-medium text-brand-800 shadow-sm ring-1 ring-black/5" : "text-muted hover:text-ink")}
                >
                  {label}
                </Link>
              ))}
            </nav>
            {!own && <AutoFilterForm action={base} className="flex flex-1 flex-wrap items-center gap-2">
              <input type="hidden" name="view" value={view} />
              <input type="hidden" name="date" value={date} />
              {showCancelled && <input type="hidden" name="cancelled" value="1" />}
              <label className="min-w-0 flex-1 sm:flex-none">
                <span className="sr-only">Clinic</span>
                <select name="location" defaultValue={location} className={cn(inputCls, "h-11 sm:w-48")}>
                  {locations.length !== 1 && <option value="">All clinics</option>}
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.shortName}
                    </option>
                  ))}
                </select>
              </label>
              {full && (
                <label className="min-w-0 flex-1 sm:flex-none">
                  <span className="sr-only">Doctor</span>
                  <select name="doctor" defaultValue={doctor} className={cn(inputCls, "h-11 sm:w-44")}>
                    <option value="">All doctors</option>
                    <option value="none">Unassigned</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </AutoFilterForm>}
            <Link
              href={q({ cancelled: showCancelled ? undefined : "1" })}
              className={cn("inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm ring-1 transition", showCancelled ? "bg-red-50 text-red-700 ring-red-200" : "text-muted ring-line hover:bg-gray-50 hover:text-ink")}
            >
              <Icon name={showCancelled ? "visibility" : "visibility_off"} className="text-lg" />
              {showCancelled ? "Hide cancelled" : "Show cancelled"}
            </Link>
          </div>
        </div>
      </div>

      <div className="xl:grid xl:grid-cols-[232px_minmax(0,1fr)] xl:items-start xl:gap-4">
      <aside className="sticky top-20 hidden rounded-2xl border border-line/80 bg-white p-4 xl:block" aria-label="Month navigation">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">{fmt(date, { month: "long", year: "numeric" })}</p>
          <span className="flex">
            <Link href={q({ date: monthShift(date, -1) })} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-gray-100" aria-label="Previous month">
              <Icon name="keyboard_arrow_up" />
            </Link>
            <Link href={q({ date: monthShift(date, 1) })} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-gray-100" aria-label="Next month">
              <Icon name="keyboard_arrow_down" />
            </Link>
          </span>
        </div>
        <div className="mt-2 grid grid-cols-7 text-center text-[11px] text-muted" aria-hidden>
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-y-0.5 text-center">
          {miniDays(date).map((d) => {
            const inView = d >= start && d <= end && view !== "month";
            return (
              <Link
                key={d}
                href={q({ date: d })}
                prefetch={false}
                aria-label={fmt(d, { weekday: "long", day: "numeric", month: "long" })}
                aria-current={d === date ? "date" : undefined}
                className={cn("py-0.5", inView && "bg-brand-50", inView && d === start && "rounded-l-full", inView && d === end && "rounded-r-full")}
              >
                <span className={cn("mx-auto grid size-7 place-items-center rounded-full text-xs", d === today ? "bg-brand-700 text-white" : d === date ? "ring-1 ring-brand-600" : "hover:bg-gray-100", d.slice(0, 7) !== date.slice(0, 7) && d !== today && "text-gray-500")}>{+d.slice(8)}</span>
              </Link>
            );
          })}
        </div>
        {full && doctors.length > 0 && (
          <nav aria-label="Doctors" className="mt-4 border-t border-line/70 pt-3">
            <p className="mb-1 text-xs font-medium text-muted">Doctors</p>
            <ul className="max-h-72 overflow-y-auto">
              <li>
                <Link href={q({ doctor: undefined })} className={cn("flex min-h-8 items-center rounded-lg px-2 text-sm", !doctor ? "bg-brand-50 font-medium text-brand-800" : "text-ink hover:bg-gray-50")}>
                  Everyone
                </Link>
              </li>
              {doctors
                .filter((d) => !+location || d.locationId === +location)
                .map((d) => (
                  <li key={d.id}>
                    <Link href={q({ doctor: String(d.id) })} className={cn("flex min-h-8 items-center rounded-lg px-2 py-1 text-sm leading-tight", +doctor === d.id ? "bg-brand-50 font-medium text-brand-800" : "text-ink hover:bg-gray-50")}>
                      {d.name}
                    </Link>
                  </li>
                ))}
            </ul>
          </nav>
        )}
      </aside>
      <div className="overflow-hidden rounded-2xl border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_40_28/0.04)]">
        {/* Day */}
        {view === "day" && (
          <>
            <div className="hidden md:block">
              {(byDay.get(date) ?? []).length === 0 && <p className="border-b border-line/80 bg-[#f7f9f8] px-5 py-2.5 text-sm text-muted">No appointments on this day.</p>}
              {timeGrid(
                  dayCols
                    ? dayCols.map((c) => ({ key: c.key, date, label: <span className="block truncate text-sm font-medium">{c.label}</span>, events: (byDay.get(date) ?? []).filter(c.filter), locationId: c.locationId, doctorId: c.doctorId }))
                    : [{ key: date, date, label: dayHeader(date), events: byDay.get(date) ?? [] }],
              )}
            </div>
            <div className="md:hidden">
              {agenda([date])}
              {(byDay.get(date) ?? []).length === 0 && <p className="px-4 py-10 text-center text-sm text-muted">No appointments on this day.</p>}
            </div>
          </>
        )}

        {/* Week */}
        {weekly && (
          <>
            <div className="hidden md:block">
              {timeGrid(days.map((d) => ({ key: d, date: d, label: dayHeader(d), events: byDay.get(d) ?? [], highlight: d === today })))}
            </div>
            <div className="md:hidden">
              {agenda(days)}
            </div>
          </>
        )}

        {/* Month */}
        {view === "month" && (
          <>
            <div className="grid grid-cols-7 border-b border-line/80 bg-[#f7f9f8] text-center text-[11px] font-medium uppercase tracking-wide text-muted">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div key={d} className="py-2.5">
                  <span className="sm:hidden">{d[0]}</span>
                  <span className="hidden sm:inline">{d}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {Array.from({ length: 42 }, (_, i) => addDays(start, i)).map((d, i) => {
                const list = byDay.get(d) ?? [];
                const inMonth = d.slice(0, 7) === date.slice(0, 7);
                const selected = d === date;
                return (
                  <div key={d} className={cn("group relative min-h-16 border-line/70 p-1 sm:min-h-32 sm:p-1.5", i % 7 !== 6 && "border-r", i < 35 && "border-b", !inMonth && "bg-[#fafbfa]")}>
                    <Link
                      href={q({ date: d })}
                      className="absolute inset-0 z-0 sm:hidden"
                      aria-label={`${fmt(d, { weekday: "long", day: "numeric", month: "long" })}: ${list.length} appointment${list.length === 1 ? "" : "s"}`}
                    />
                    <div className="flex items-center justify-between">
                      <Link
                        href={q({ view: "day", date: d })}
                        className={cn(
                          "relative z-10 grid size-7 place-items-center rounded-full text-xs font-medium transition",
                          d === today ? "bg-brand-700 text-white" : selected ? "bg-brand-50 text-brand-800 ring-1 ring-brand-200" : inMonth ? "text-ink hover:bg-gray-100" : "text-gray-500 hover:bg-gray-100",
                        )}
                        aria-label={`Open ${fmt(d, { weekday: "long", day: "numeric", month: "long" })}`}
                      >
                        {+d.slice(8)}
                      </Link>
                      {list.length > 0 && <span className="hidden text-[11px] tabular-nums text-muted sm:inline">{list.length}</span>}
                    </div>
                    {/* desktop chips */}
                    <div className="relative z-10 mt-1 hidden space-y-1 sm:block">
                      {list.slice(0, 3).map((ev) => {
                        const meta = STATUS[ev.status] ?? STATUS.NO_SHOW;
                        return (
                          <Link
                            key={ev.id}
                            href={evHref(root, ev)}
                            title={`${fmtTime12(ev.time)} · ${ev.name} · ${ev.service} · ${meta.label}`}
                            className="flex min-h-6 items-center gap-1.5 truncate rounded-md px-1.5 text-[11px] transition hover:bg-gray-100"
                          >
                            <span className="size-2 shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden />
                            <span className="tabular-nums text-muted">{fmtTime12(ev.time).replace(":00", "").replace(" ", "").toLowerCase()}</span>
                            <span className={cn("truncate text-ink", ev.status === "CANCELLED" && "line-through")}>{ev.name}</span>
                          </Link>
                        );
                      })}
                      {list.length > 3 && (
                        <Link href={q({ view: "day", date: d })} className="flex min-h-6 items-center rounded-md px-1.5 text-[11px] font-medium text-brand-700 hover:bg-brand-50">
                          +{list.length - 3} more
                        </Link>
                      )}
                    </div>
                    {/* mobile dots */}
                    {list.length > 0 && (
                      <div className="pointer-events-none relative mt-1 flex flex-wrap justify-center gap-0.5 sm:hidden" aria-hidden>
                        {list.slice(0, 4).map((ev) => (
                          <span key={ev.id} className="size-1.5 rounded-full" style={{ background: (STATUS[ev.status] ?? STATUS.NO_SHOW).color }} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {/* Mobile: selected day's list */}
            <div className="border-t border-line/80 sm:hidden">
              {agenda([date])}
              {(byDay.get(date) ?? []).length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">No appointments on this day.</p>}
            </div>
          </>
        )}
      </div>

      </div>

      {/* Legend */}
      <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted" aria-label="Status colours">
        {[...STATUS_META, ...(full && locations.some((l) => calendarLinked(l)) ? [STATUS.GOOGLE] : [])].filter((s) => s.key !== "CANCELLED" || showCancelled).map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: s.color }} aria-hidden />
            {s.label}
          </li>
        ))}
        <li className="inline-flex items-center gap-1.5 md:ml-auto">
          <span className="h-0.5 w-4 bg-red-500" aria-hidden /> Current time
        </li>
      </ul>
    </>
  );
}
