import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { can, canAny, requireUser } from "@/lib/auth";
import { ADMIN_NAV } from "@/lib/admin-nav";
import { bookingScope, paymentScope } from "@/lib/rbac-admin";
import { addDays, dateStr, fmtLongDate, fmtTime12, isDateStr, londonNow, money, tmin, toDbDate } from "@/lib/booking";
import { Badge, BOOKING_STATUS_TONE, Card, EmptyState, humanize, LinkBtn, PageHeader, StatCard } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/client";
import { RangeTabs, RANGES, RankList, StatusBreakdown, TrendChart, type TrendPoint } from "@/components/admin/dashboard";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { changeStatus } from "./bookings/actions";

export const metadata: Metadata = { title: "Dashboard" };

const DAY = 86400000;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY) + 1;
const monthStart = (d: string) => d.slice(0, 8) + "01";
const addMonths = (d: string, n: number) => {
  const x = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + n, 1));
  return dateStr(x);
};
const fmt = (d: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(toDbDate(d));
const pct = (cur: number, prev: number | null) => (prev == null ? null : prev === 0 ? (cur === 0 ? 0 : null) : Math.round(((cur - prev) / prev) * 100));

function resolveRange(sp: Record<string, string | string[] | undefined>, today: string) {
  const raw = typeof sp.range === "string" ? sp.range : "";
  const key = raw === "custom" || (!raw && (sp.from || sp.to)) ? "custom" : RANGES.some((r) => r.key === raw) ? raw : "30d";
  let from = "";
  let to = today;
  if (key === "today") from = today;
  else if (key === "7d") from = addDays(today, -6);
  else if (key === "30d") from = addDays(today, -29);
  else if (key === "90d") from = addDays(today, -89);
  else if (key === "month") {
    from = monthStart(today);
    to = addDays(addMonths(today, 1), -1);
  } else if (key === "custom") {
    const f = String(sp.from ?? "");
    const t = String(sp.to ?? "");
    from = isDateStr(f) ? f : addDays(today, -29);
    to = isDateStr(t) ? t : today;
    if (from > to) [from, to] = [to, from];
  }
  const label =
    key === "custom"
      ? `${fmt(from, { day: "numeric", month: "short", year: "numeric" })} – ${fmt(to, { day: "numeric", month: "short", year: "numeric" })}`
      : key === "all"
        ? "All time"
        : (RANGES.find((r) => r.key === key)?.label ?? "");
  // Previous period of equal length, for comparisons.
  const prev = from ? { from: addDays(from, -days(from, to)), to: addDays(from, -1) } : null;
  return { key, from, to, label, prev };
}

function greeting(minutes: number) {
  return minutes < 12 * 60 ? "Good morning" : minutes < 17 * 60 ? "Good afternoon" : "Good evening";
}

export default async function Dashboard({ searchParams }: PageProps<"/admin">) {
  const user = await requireUser();
  if (!can(user, "dashboard.view")) {
    const first = ADMIN_NAV.flatMap((g) => g.items).find((i) => i.href !== "/admin/" && canAny(user, Array.isArray(i.perm) ? i.perm : [i.perm]));
    redirect(first?.href ?? "/admin/forbidden/");
  }
  const sp = await searchParams;
  const now = londonNow();
  const today = now.date;
  const r = resolveRange(sp, today);

  const canBookings = canAny(user, ["bookings.view", "bookings.view_own"]);
  const canPay = can(user, "payments.view");
  const canCust = can(user, "customers.view");
  const canEnq = can(user, "enquiries.view");
  const canConfirm = canAny(user, ["bookings.confirm", "bookings.update_status"]);
  const scope = canBookings ? bookingScope(user) : { id: -1 };

  const dateIn = (from: string, to: string): Prisma.BookingWhereInput => (from ? { date: { gte: toDbDate(from), lte: toDbDate(to) } } : {});
  const inRange: Prisma.BookingWhereInput = { AND: [scope, dateIn(r.from, r.to)] };
  const inPrev: Prisma.BookingWhereInput | null = r.prev ? { AND: [scope, dateIn(r.prev.from, r.prev.to)] } : null;
  const paidIn = (from: string, to: string) => ({ ...paymentScope(user), status: "PAID" as const, ...(from ? { paidAt: { gte: toDbDate(from), lt: toDbDate(addDays(to, 1)) } } : {}) });
  const createdIn = (from: string, to: string) => (from ? { createdAt: { gte: toDbDate(from), lt: toDbDate(addDays(to, 1)) } } : {});

  // Chart window & bucket size.
  const chartFrom = r.from || addMonths(monthStart(today), -11);
  const chartTo = r.from ? r.to : today;
  const span = days(chartFrom, chartTo);
  const bucket: "day" | "week" | "month" = !r.from || span > 120 ? "month" : span > 31 ? "week" : "day";

  const [grouped, prevGrouped, byDate, topServices, byClinic, todays, pending, recent, revenue, prevRevenue, newCustomers, prevCustomers, enquiries, upcoming7] = await Promise.all([
    db.booking.groupBy({ by: ["status"], where: inRange, _count: { _all: true } }),
    inPrev ? db.booking.groupBy({ by: ["status"], where: inPrev, _count: { _all: true } }) : Promise.resolve(null),
    canBookings ? db.booking.groupBy({ by: ["date"], where: { AND: [scope, dateIn(chartFrom, chartTo), { status: { notIn: ["CANCELLED"] } }] }, _count: { _all: true } }) : Promise.resolve([]),
    canBookings
      ? db.booking.groupBy({ by: ["serviceId", "serviceName"], where: { AND: [inRange, { status: { notIn: ["CANCELLED"] } }] }, _count: { _all: true }, orderBy: { _count: { serviceName: "desc" } }, take: 5 })
      : Promise.resolve([]),
    canBookings ? db.booking.groupBy({ by: ["locationId"], where: { AND: [inRange, { status: { notIn: ["CANCELLED"] } }] }, _count: { _all: true } }) : Promise.resolve([]),
    canBookings
      ? db.booking.findMany({
          where: { AND: [scope, { date: toDbDate(today) }, { status: { notIn: ["CANCELLED"] } }] },
          include: { customer: { select: { name: true, mobile: true } }, location: { select: { shortName: true } }, practitioner: { select: { name: true } } },
          orderBy: { time: "asc" },
          take: 40,
        })
      : Promise.resolve([]),
    canBookings
      ? db.booking.findMany({
          where: { AND: [scope, { status: "PENDING" }, { date: { gte: toDbDate(today) } }] },
          include: { customer: { select: { name: true } }, location: { select: { shortName: true } } },
          orderBy: [{ date: "asc" }, { time: "asc" }],
          take: 5,
        })
      : Promise.resolve([]),
    canBookings ? db.booking.findMany({ where: scope, include: { customer: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 6 }) : Promise.resolve([]),
    canPay ? db.payment.aggregate({ where: paidIn(r.from, r.to), _sum: { amount: true } }) : Promise.resolve(null),
    canPay && r.prev ? db.payment.aggregate({ where: paidIn(r.prev.from, r.prev.to), _sum: { amount: true } }) : Promise.resolve(null),
    canCust ? db.customer.count({ where: createdIn(r.from, r.to) }) : Promise.resolve(null),
    canCust && r.prev ? db.customer.count({ where: createdIn(r.prev.from, r.prev.to) }) : Promise.resolve(null),
    canEnq ? db.enquiry.count({ where: { status: "NEW" } }) : Promise.resolve(null),
    canBookings ? db.booking.count({ where: { AND: [scope, { date: { gt: toDbDate(today), lte: toDbDate(addDays(today, 7)) } }, { status: { in: ["PENDING", "CONFIRMED", "RESCHEDULED"] } }] } }) : Promise.resolve(0),
  ]);

  const clinicNames = byClinic.length ? await db.location.findMany({ where: { id: { in: byClinic.map((c) => c.locationId) } }, select: { id: true, shortName: true, name: true } }) : [];

  const counts: Record<string, number> = Object.fromEntries(grouped.map((g) => [g.status, g._count._all]));
  const pcounts: Record<string, number> | null = prevGrouped ? Object.fromEntries(prevGrouped.map((g) => [g.status, g._count._all])) : null;
  const sum = (c: Record<string, number> | null, ...keys: string[]) => (c ? (keys.length ? keys : Object.keys(c)).reduce((a, k) => a + (c[k] ?? 0), 0) : null);
  const total = sum(counts)!;
  const active = total - (counts.CANCELLED ?? 0);
  const completed = counts.COMPLETED ?? 0;
  const cancelled = (counts.CANCELLED ?? 0) + (counts.NO_SHOW ?? 0);
  const cancelRate = total ? Math.round((cancelled / total) * 100) : 0;
  const prevTotal = sum(pcounts);
  const prevCancelRate = pcounts && prevTotal ? Math.round((sum(pcounts, "CANCELLED", "NO_SHOW")! / prevTotal) * 100) : null;
  const rev = Number(revenue?._sum.amount ?? 0);
  const prevRev = prevRevenue ? Number(prevRevenue._sum.amount ?? 0) : null;

  const q = (extra: Record<string, string> = {}) => `/admin/bookings/?${new URLSearchParams({ ...(r.from ? { from: r.from, to: r.to } : {}), ...extra })}`;

  // Bucket chart data.
  const map = new Map<string, number>();
  for (const g of byDate) {
    const d = dateStr(new Date(g.date));
    let k = d;
    if (bucket === "month") k = monthStart(d);
    else if (bucket === "week") {
      const wd = (new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7; // Monday = 0
      k = addDays(d, -wd);
    }
    map.set(k, (map.get(k) ?? 0) + g._count._all);
  }
  const points: TrendPoint[] = [];
  if (bucket === "day") {
    for (let d = chartFrom; d <= chartTo; d = addDays(d, 1))
      points.push({
        key: d,
        label: fmtLongDate(d),
        short: span <= 7 ? fmt(d, { weekday: "short" }) : fmt(d, { day: "numeric", month: "short" }),
        value: map.get(d) ?? 0,
        href: `/admin/bookings/?from=${d}&to=${d}`,
      });
  } else if (bucket === "week") {
    const wd = (new Date(chartFrom + "T00:00:00Z").getUTCDay() + 6) % 7;
    for (let d = addDays(chartFrom, -wd); d <= chartTo; d = addDays(d, 7))
      points.push({ key: d, label: `Week of ${fmt(d, { day: "numeric", month: "short" })}`, short: fmt(d, { day: "numeric", month: "short" }), value: map.get(d) ?? 0, href: `/admin/bookings/?from=${d}&to=${addDays(d, 6)}` });
  } else {
    for (let d = monthStart(chartFrom); d <= chartTo; d = addMonths(d, 1))
      points.push({ key: d, label: fmt(d, { month: "long", year: "numeric" }), short: fmt(d, { month: "short" }), value: map.get(d) ?? 0, href: `/admin/bookings/?from=${d}&to=${addDays(addMonths(d, 1), -1)}` });
  }

  const nextIdx = todays.findIndex((b) => tmin(b.time) + b.durationMin > now.minutes && !["COMPLETED", "NO_SHOW"].includes(b.status));
  const firstName = user.name.split(" ")[0];
  const note = (d: number | null) => (d == null ? undefined : "vs previous period");

  return (
    <>
      <PageHeader
        title={`${greeting(now.minutes)}, ${firstName}`}
        description={
          <>
            {fmtLongDate(today)} · <span className="text-ink">{r.label}</span>
          </>
        }
        icon="dashboard"
        actions={<RangeTabs active={r.key} from={r.from} to={r.to} />}
      />

      {/* KPIs */}
      {canBookings && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard label="Bookings" value={active} icon="event_note" tone="blue" href={q()} delta={pct(active, prevTotal == null ? null : prevTotal - (pcounts?.CANCELLED ?? 0))} hint={note(pct(active, prevTotal == null ? null : prevTotal - (pcounts?.CANCELLED ?? 0)))} />
          {canPay ? (
            <StatCard label="Revenue received" value={money(rev)} icon="payments" tone="green" href="/admin/payments/" delta={pct(rev, prevRev)} hint={note(pct(rev, prevRev))} />
          ) : (
            <StatCard label="Completed" value={completed} icon="task_alt" tone="teal" href={q({ status: "COMPLETED" })} delta={pct(completed, pcounts ? (pcounts.COMPLETED ?? 0) : null)} hint={note(pct(completed, pcounts ? (pcounts.COMPLETED ?? 0) : null))} />
          )}
          <StatCard
            label="Awaiting confirmation"
            value={counts.PENDING ?? 0}
            icon="hourglass_top"
            tone="amber"
            href={q({ status: "PENDING" })}
            hint={<span>{upcoming7} upcoming in next 7 days</span>}
          />
          <StatCard
            label="Cancellation rate"
            value={`${cancelRate}%`}
            icon="event_busy"
            tone="red"
            href={q({ status: "CANCELLED" })}
            delta={prevCancelRate == null ? null : cancelRate - prevCancelRate}
            invertDelta
            hint={<span>{cancelled} cancelled or no-show</span>}
          />
        </div>
      )}

      {/* Secondary KPIs */}
      {(newCustomers != null || enquiries != null || (canBookings && canPay)) && (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:gap-4 lg:grid-cols-3">
          {canBookings && canPay && <StatCard label="Completed appointments" value={completed} icon="task_alt" tone="teal" href={q({ status: "COMPLETED" })} delta={pct(completed, pcounts ? (pcounts.COMPLETED ?? 0) : null)} hint={note(pct(completed, pcounts ? (pcounts.COMPLETED ?? 0) : null))} />}
          {newCustomers != null && <StatCard label="New customers" value={newCustomers} icon="person_add_alt" tone="purple" href="/admin/customers/" delta={pct(newCustomers, prevCustomers)} hint={note(pct(newCustomers, prevCustomers))} />}
          {enquiries != null && (
            <div className={cn([canBookings && canPay, newCustomers != null].filter(Boolean).length % 2 === 1 && "col-span-2 lg:col-span-1")}>
            <StatCard label="New enquiries" value={enquiries} icon="mark_email_unread" tone="amber" href="/admin/enquiries/?status=NEW" hint={enquiries ? "Waiting for a reply" : "All caught up"} />
            </div>
          )}
        </div>
      )}

      {canBookings && (
        <>
          <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-3">
            <Card
              className="xl:col-span-2"
              title="Booking trend"
              subtitle={`${points.reduce((a, p) => a + p.value, 0)} bookings · per ${bucket}${!r.from ? " · last 12 months" : ""} · excludes cancelled`}
              actions={can(user, "reports.view") ? <LinkBtn href="/admin/reports/" variant="ghost" icon="insights">Reports</LinkBtn> : undefined}
            >
              <TrendChart points={points} />
            </Card>
            <Card title="Status breakdown" subtitle={`${total} bookings in range`}>
              <StatusBreakdown counts={counts} hrefFor={(s) => q({ status: s })} />
            </Card>
          </div>

          <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-3">
            {/* Today */}
            <Card
              className="xl:col-span-2"
              title="Today's schedule"
              subtitle={`${todays.length} appointment${todays.length === 1 ? "" : "s"} · ${fmtLongDate(today)}`}
              padded={false}
              actions={can(user, "calendar.view") ? <LinkBtn href="/admin/calendar/?view=day" variant="ghost" icon="calendar_today">Day view</LinkBtn> : undefined}
            >
              {todays.length === 0 ? (
                <EmptyState
                  icon="event_available"
                  title="No appointments today"
                  text="Bookings made online or by your team will appear here."
                  action={can(user, "bookings.create") ? <LinkBtn href="/admin/bookings/new/" icon="add">New booking</LinkBtn> : undefined}
                />
              ) : (
                <ol className="divide-y divide-line/80">
                  {todays.map((b, i) => {
                    const past = i < nextIdx || (nextIdx === -1 && tmin(b.time) < now.minutes);
                    const next = i === nextIdx;
                    return (
                      <li key={b.id} className={cn("relative", next && "bg-brand-50/50")}>
                        {next && <span className="absolute inset-y-0 left-0 w-1 rounded-r bg-brand-600" aria-hidden />}
                        <Link href={`/admin/bookings/${b.id}/`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-gray-50/80 sm:gap-4 sm:px-5">
                          <span className={cn("w-[4.5rem] shrink-0 text-sm font-medium tabular-nums", past ? "text-muted" : "text-brand-700")}>
                            {fmtTime12(b.time)}
                            <span className="block text-[11px] font-normal text-muted">{b.durationMin} min</span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={cn("flex items-center gap-2 truncate font-medium", past && "text-muted")}>
                              <span className="truncate">{b.customer.name}</span>
                              {next && <span className="shrink-0 rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white">Next</span>}
                            </span>
                            <span className="block truncate text-xs text-muted">
                              {b.serviceName} · {b.location.shortName}
                              {b.practitioner ? ` · ${b.practitioner.name}` : ""}
                            </span>
                          </span>
                          <Badge tone={BOOKING_STATUS_TONE[b.status]} className="hidden sm:inline-flex">
                            {humanize(b.status)}
                          </Badge>
                          <Icon name="chevron_right" className="text-muted" />
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Card>

            {/* Needs attention */}
            <Card title="Needs confirmation" subtitle="Upcoming pending bookings" padded={false} actions={<LinkBtn href={`/admin/bookings/?status=PENDING&from=${today}`} variant="ghost">View all</LinkBtn>}>
              {pending.length === 0 ? (
                <EmptyState icon="verified" title="All caught up" text="No upcoming bookings are waiting for confirmation." />
              ) : (
                <ul className="divide-y divide-line/80">
                  {pending.map((b) => (
                    <li key={b.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                      <Link href={`/admin/bookings/${b.id}/`} className="min-w-0 flex-1 rounded-lg hover:opacity-80">
                        <span className="block truncate text-sm font-medium">{b.customer.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {fmt(dateStr(new Date(b.date)), { weekday: "short", day: "numeric", month: "short" })} · {fmtTime12(b.time)} · {b.location.shortName}
                        </span>
                        <span className="block truncate text-xs text-muted">{b.serviceName}</span>
                      </Link>
                      {canConfirm && (
                        <ActionButton action={changeStatus} fields={{ id: b.id, status: "CONFIRMED", notify: "on" }} icon="check" variant="soft" title={`Confirm booking for ${b.customer.name} and notify them`}>
                          <span className="hidden sm:inline">Confirm</span>
                        </ActionButton>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 md:grid-cols-2 xl:grid-cols-3">
            <Card title="Top services" subtitle={r.label}>
              <RankList
                empty="No bookings in this range."
                rows={topServices.map((s) => ({ label: s.serviceName, value: s._count._all, href: s.serviceId ? q({ service: String(s.serviceId) }) : undefined }))}
              />
            </Card>
            <Card title="Bookings by clinic" subtitle={r.label}>
              <RankList
                empty="No bookings in this range."
                rows={byClinic
                  .map((c) => ({ label: clinicNames.find((l) => l.id === c.locationId)?.shortName ?? "Clinic", value: c._count._all, href: q({ location: String(c.locationId) }) }))
                  .sort((a, b) => b.value - a.value)}
              />
            </Card>
            <Card title="Latest bookings" subtitle="Most recently created" padded={false} className="md:col-span-2 xl:col-span-1" actions={<LinkBtn href="/admin/bookings/" variant="ghost">All bookings</LinkBtn>}>
              {recent.length === 0 ? (
                <EmptyState icon="inbox" title="No bookings yet" />
              ) : (
                <ul className="divide-y divide-line/80">
                  {recent.map((b) => (
                    <li key={b.id}>
                      <Link href={`/admin/bookings/${b.id}/`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-gray-50/80 sm:px-5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-medium text-brand-700">
                          {b.customer.name
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((p) => p[0]?.toUpperCase())
                            .join("")}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{b.customer.name}</span>
                          <span className="block truncate text-xs text-muted">
                            <span className="font-mono">{b.reference}</span> · {fmt(dateStr(new Date(b.date)), { day: "numeric", month: "short" })} {fmtTime12(b.time)}
                          </span>
                        </span>
                        <Badge tone={BOOKING_STATUS_TONE[b.status]}>{humanize(b.status)}</Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}

      {!canBookings && (
        <Card>
          <EmptyState icon="dashboard" title={`Welcome, ${firstName}`} text="Use the menu to open the sections you have access to." />
        </Card>
      )}
    </>
  );
}
