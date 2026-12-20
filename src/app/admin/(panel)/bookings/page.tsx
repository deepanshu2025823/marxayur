import type { Metadata } from "next";
import Link from "next/link";
import type { BookingStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { can, canAny, requireUser } from "@/lib/auth";
import { hasFullBookingAccess, userBranch } from "@/lib/rbac-admin";
import { addDays, dateStr, fmtLongDate, fmtTime12, londonNow, money, PAYMENT_STATUSES } from "@/lib/booking";
import { Badge, BOOKING_STATUS_TONE, Card, EmptyState, humanize, inputCls, LinkBtn, PageHeader, Pagination, PAYMENT_STATUS_TONE, parsePage } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/client";
import { AutoFilterForm } from "@/components/admin/AutoFilterForm";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { changeStatus } from "./actions";
import { bookingFilters, bookingWhere } from "./query";

export const metadata: Metadata = { title: "Bookings" };

const STATUS_TABS: { key: string; label: string; icon: string }[] = [
  { key: "", label: "All", icon: "list" },
  { key: "PENDING", label: "Pending", icon: "hourglass_top" },
  { key: "CONFIRMED", label: "Confirmed", icon: "check_circle_outline" },
  { key: "RESCHEDULED", label: "Rescheduled", icon: "update" },
  { key: "COMPLETED", label: "Completed", icon: "task_alt" },
  { key: "CANCELLED", label: "Cancelled", icon: "highlight_off" },
  { key: "NO_SHOW", label: "No-show", icon: "person_off" },
];

const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

export default async function BookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  const user = await requireUser(["bookings.view", "bookings.view_own"]);
  const sp = await searchParams;
  const f = bookingFilters(sp);
  const sort = sp.sort === "asc" ? "asc" : "desc";
  const where = bookingWhere(user, sp);
  const { page, take, skip } = parsePage(sp, 25);
  const full = hasFullBookingAccess(user);
  const showPay = can(user, "bookings.view_payment") || can(user, "payments.view");
  const canConfirm = canAny(user, ["bookings.confirm", "bookings.update_status"]);
  const canComplete = canAny(user, ["bookings.complete", "bookings.update_status"]);
  const today = londonNow().date;

  const [rows, total, byStatus, services, locations, doctors] = await Promise.all([
    db.booking.findMany({
      where,
      include: { customer: true, location: { select: { shortName: true } }, practitioner: { select: { name: true } } },
      orderBy: [{ date: sort }, { time: sort }],
      take,
      skip,
    }),
    db.booking.count({ where }),
    db.booking.groupBy({ by: ["status"], where: bookingWhere(user, { ...sp, status: "" }), _count: { _all: true } }),
    db.service.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.location.findMany({ where: userBranch(user) ? { id: userBranch(user)! } : {}, select: { id: true, name: true, shortName: true }, orderBy: { sortOrder: "asc" } }),
    full ? db.teamMember.findMany({ where: userBranch(user) ? { locationId: userBranch(user)! } : {}, select: { id: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
  ]);

  const statusCount = (s: string) => (s ? (byStatus.find((g) => g.status === s)?._count._all ?? 0) : byStatus.reduce((a, g) => a + g._count._all, 0));
  const params: Record<string, string> = Object.fromEntries(Object.entries({ ...f, sort: sort === "asc" ? "asc" : "" }).filter(([, v]) => v)) as Record<string, string>;
  const href = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...over })) if (v) p.set(k, v);
    return `/admin/bookings/${p.size ? `?${p}` : ""}`;
  };
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();

  // Date shortcuts.
  const presets = [
    { key: "today", label: "Today", from: today, to: today, sort: "asc" },
    { key: "tomorrow", label: "Tomorrow", from: addDays(today, 1), to: addDays(today, 1), sort: "asc" },
    { key: "week", label: "Next 7 days", from: today, to: addDays(today, 6), sort: "asc" },
    { key: "upcoming", label: "Upcoming", from: today, to: "", sort: "asc" },
    { key: "past", label: "Past", from: "", to: addDays(today, -1), sort: "" },
  ];
  const activePreset = presets.find((p) => p.from === f.from && p.to === f.to)?.key ?? (f.from || f.to ? "custom" : "any");

  // Active filter chips (excluding status and dates, which have their own controls).
  const chips: { label: string; key: string }[] = [];
  if (f.q) chips.push({ key: "q", label: `“${f.q}”` });
  if (f.pay) chips.push({ key: "pay", label: `Payment: ${humanize(f.pay)}` });
  if (f.service) chips.push({ key: "service", label: services.find((s) => String(s.id) === f.service)?.name ?? "Service" });
  if (f.location) chips.push({ key: "location", label: locations.find((s) => String(s.id) === f.location)?.shortName ?? "Clinic" });
  if (f.doctor) chips.push({ key: "doctor", label: f.doctor === "none" ? "Unassigned" : (doctors.find((s) => String(s.id) === f.doctor)?.name ?? "Doctor") });
  if (f.customer) chips.push({ key: "customer", label: `Customer #${f.customer}` });
  if (activePreset === "custom") chips.push({ key: "dates", label: `${f.from ? fmtLongDate(f.from) : "…"} – ${f.to ? fmtLongDate(f.to) : "…"}` });
  const advancedCount = [f.pay, f.service, f.location, f.doctor].filter(Boolean).length;
  const anyFilter = Object.values(f).some(Boolean);

  // Group rows by appointment date.
  const groups: { date: string; items: typeof rows }[] = [];
  for (const b of rows) {
    const d = dateStr(b.date);
    const g = groups[groups.length - 1];
    if (g && g.date === d) g.items.push(b);
    else groups.push({ date: d, items: [b] });
  }
  const dayLabel = (d: string) => (d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : d === addDays(today, -1) ? "Yesterday" : null);

  const quickAction = (b: (typeof rows)[number]) => {
    if (b.status === "PENDING" && canConfirm)
      return (
        <ActionButton action={changeStatus} fields={{ id: b.id, status: "CONFIRMED", notify: "on" }} icon="check" variant="soft" title={`Confirm ${b.reference} and notify ${b.customer.name}`}>
          <span className="hidden xl:inline">Confirm</span>
        </ActionButton>
      );
    if ((b.status === "CONFIRMED" || b.status === "RESCHEDULED") && dateStr(b.date) <= today && canComplete)
      return (
        <ActionButton action={changeStatus} fields={{ id: b.id, status: "COMPLETED" }} icon="task_alt" variant="secondary" title={`Complete booking ${b.reference}`}>
          <span className="hidden xl:inline">Complete</span>
        </ActionButton>
      );
    return null;
  };

  return (
    <>
      <PageHeader
        title={full ? "Bookings" : "My assigned bookings"}
        description={`${total} booking${total === 1 ? "" : "s"}${anyFilter ? " match your filters" : " in total"}`}
        icon="event_note"
        actions={
          <>
            {can(user, "bookings.export") && (
              <a href={`/admin/bookings/export/?${qs}`} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-medium transition hover:bg-gray-50">
                <Icon name="file_download" className="text-xl text-muted" /> <span>Export</span>
              </a>
            )}
            {can(user, "bookings.create") && (
              <LinkBtn href="/admin/bookings/new/" icon="add" className="h-11">
                New booking
              </LinkBtn>
            )}
          </>
        }
      />

      {/* Status tabs with counts */}
      <nav aria-label="Filter by status" className="no-scrollbar -mx-3 mb-4 flex gap-1.5 overflow-x-auto px-3 sm:mx-0 sm:px-0">
        {STATUS_TABS.map((t) => {
          const active = f.status === t.key;
          const n = statusCount(t.key);
          return (
            <Link
              key={t.key || "all"}
              href={href({ status: t.key, page: undefined })}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm transition",
                active ? "bg-brand-700 font-medium text-white shadow-sm" : "bg-white text-muted ring-1 ring-line hover:text-ink",
              )}
            >
              <Icon name={t.icon} className="text-lg" />
              {t.label}
              <span className={cn("min-w-6 rounded-full px-1.5 text-center text-xs tabular-nums leading-5", active ? "bg-white/20" : "bg-gray-100 text-ink")}>{n}</span>
            </Link>
          );
        })}
      </nav>

      {/* Search, date shortcuts & filters */}
      <Card className="mb-4" padded={false}>
        <AutoFilterForm action="/admin/bookings/" className="space-y-3 p-3 sm:p-4">
          {f.status && <input type="hidden" name="status" value={f.status} />}
          {f.customer && <input type="hidden" name="customer" value={f.customer} />}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="relative block min-w-0 flex-1">
              <span className="sr-only">Search bookings</span>
              <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xl text-gray-400" />
              <input
                type="search"
                name="q"
                defaultValue={f.q}
                placeholder="Search by reference, name, mobile or email…"
                className={cn(inputCls, "h-11 pl-11 text-[15px]")}
              />
            </label>
            <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3 lg:mx-0 lg:px-0" role="group" aria-label="Date shortcuts">
              {[{ key: "any", label: "Any date", from: "", to: "", sort: "" }, ...presets].map((p) => (
                <Link
                  key={p.key}
                  href={href({ from: p.from || undefined, to: p.to || undefined, sort: p.sort || undefined, page: undefined })}
                  aria-current={activePreset === p.key ? "true" : undefined}
                  className={cn(
                    "inline-flex h-11 shrink-0 items-center rounded-xl px-3 text-sm whitespace-nowrap transition",
                    activePreset === p.key ? "bg-brand-50 font-medium text-brand-800 ring-1 ring-brand-200" : "text-muted ring-1 ring-line hover:bg-gray-50 hover:text-ink",
                  )}
                >
                  {p.label}
                </Link>
              ))}
            </div>
          </div>

          <details className="group" open={advancedCount > 0 || activePreset === "custom"}>
            <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
              <Icon name="tune" className="text-xl" />
              More filters
              {advancedCount > 0 && <span className="rounded-full bg-brand-700 px-1.5 text-xs leading-5 text-white">{advancedCount}</span>}
              <Icon name="expand_more" className="text-xl transition group-open:rotate-180" />
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
              <label className="block text-xs font-medium text-muted">
                From
                <input type="date" name="from" defaultValue={f.from} className={cn(inputCls, "mt-1 h-11")} />
              </label>
              <label className="block text-xs font-medium text-muted">
                To
                <input type="date" name="to" defaultValue={f.to} className={cn(inputCls, "mt-1 h-11")} />
              </label>
              {showPay && (
                <label className="block text-xs font-medium text-muted">
                  Payment
                  <select name="pay" defaultValue={f.pay} className={cn(inputCls, "mt-1 h-11")}>
                    <option value="">Any payment status</option>
                    {PAYMENT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {humanize(s)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="block text-xs font-medium text-muted">
                Service
                <select name="service" defaultValue={f.service} className={cn(inputCls, "mt-1 h-11")}>
                  <option value="">All services</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-muted">
                Clinic
                <select name="location" defaultValue={f.location} className={cn(inputCls, "mt-1 h-11")}>
                  <option value="">All clinics</option>
                  {locations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              {full && (
                <label className="block text-xs font-medium text-muted">
                  Doctor
                  <select name="doctor" defaultValue={f.doctor} className={cn(inputCls, "mt-1 h-11")}>
                    <option value="">Any doctor</option>
                    <option value="none">Unassigned</option>
                    {doctors.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="block text-xs font-medium text-muted">
                Sort
                <select name="sort" defaultValue={sort === "asc" ? "asc" : ""} className={cn(inputCls, "mt-1 h-11")}>
                  <option value="">Newest appointments first</option>
                  <option value="asc">Earliest appointments first</option>
                </select>
              </label>
            </div>
          </details>

          {(chips.length > 0 || f.status) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line/80 pt-3">
              <span className="text-xs text-muted">Active:</span>
              {f.status && (
                <Link href={href({ status: undefined, page: undefined })} className="inline-flex h-8 items-center gap-1 rounded-full bg-gray-100 pl-3 pr-1.5 text-xs font-medium hover:bg-gray-200" aria-label={`Remove status filter ${humanize(f.status)}`}>
                  {humanize(f.status)} <Icon name="close" className="text-base text-muted" />
                </Link>
              )}
              {chips.map((c) => (
                <Link
                  key={c.key}
                  href={href(c.key === "dates" ? { from: undefined, to: undefined, page: undefined } : { [c.key]: undefined, page: undefined })}
                  className="inline-flex h-8 max-w-full items-center gap-1 rounded-full bg-gray-100 pl-3 pr-1.5 text-xs font-medium hover:bg-gray-200"
                  aria-label={`Remove filter ${c.label}`}
                >
                  <span className="truncate">{c.label}</span> <Icon name="close" className="text-base text-muted" />
                </Link>
              ))}
              <Link href="/admin/bookings/" className="ml-auto inline-flex h-8 items-center rounded-lg px-2 text-xs font-medium text-red-600 hover:bg-red-50">
                Clear all
              </Link>
            </div>
          )}
        </AutoFilterForm>
      </Card>

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={anyFilter ? "search_off" : "event_available"}
            title={anyFilter ? "No bookings match these filters" : "No bookings yet"}
            text={anyFilter ? "Try another status, date or search term." : "Bookings made online or by your team will appear here."}
            action={
              anyFilter ? (
                <LinkBtn href="/admin/bookings/" variant="secondary" icon="filter_alt_off">
                  Clear filters
                </LinkBtn>
              ) : can(user, "bookings.create") ? (
                <LinkBtn href="/admin/bookings/new/" icon="add">
                  New booking
                </LinkBtn>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Card padded={false} className="overflow-hidden">
          {/* Desktop / tablet table, grouped by day */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-line/80 text-xs text-muted">
                  <th className="py-3 pl-5 pr-3 font-medium">Time</th>
                  <th className="px-3 py-3 font-medium">Client</th>
                  <th className="px-3 py-3 font-medium">Treatment</th>
                  <th className="px-3 py-3 font-medium">Clinic</th>
                  {showPay && <th className="px-3 py-3 font-medium">Payment</th>}
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="py-3 pl-3 pr-5 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              {groups.map((g) => (
                <tbody key={g.date} className="divide-y divide-line/70">
                  <tr className="bg-[#f7f9f8]">
                    <th colSpan={showPay ? 7 : 6} scope="colgroup" className="py-2 pl-5 pr-3 text-left text-xs font-medium text-ink">
                      <span className="inline-flex items-center gap-2">
                        <Icon name="event" className="text-base text-muted" />
                        {fmtLongDate(g.date)}
                        {dayLabel(g.date) && <span className={cn("rounded-full px-2 py-0.5 text-[11px]", g.date === today ? "bg-brand-700 text-white" : "bg-gray-200 text-ink")}>{dayLabel(g.date)}</span>}
                        <span className="font-normal text-muted">· {g.items.length} booking{g.items.length === 1 ? "" : "s"}</span>
                      </span>
                    </th>
                  </tr>
                  {g.items.map((b) => (
                    <tr key={b.id} className="group transition hover:bg-gray-50/80">
                      <td className="w-28 py-3 pl-5 pr-3 align-middle whitespace-nowrap">
                        <span className="block font-medium tabular-nums text-ink">{fmtTime12(b.time)}</span>
                        <span className="block text-xs text-muted">{b.durationMin} min</span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-medium text-brand-700">{initials(b.customer.name)}</span>
                          <div className="min-w-0">
                            <Link href={`/admin/bookings/${b.id}/`} className="block max-w-56 truncate font-medium text-ink hover:text-brand-700 hover:underline">
                              {b.customer.name}
                            </Link>
                            <span className="block text-xs whitespace-nowrap text-muted">
                              <span className="font-mono">{b.reference}</span> · {b.customer.mobile}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className="block max-w-60 truncate">{b.serviceName}</span>
                        <span className="block text-xs text-muted">{b.practitioner ? b.practitioner.name : full ? <span className="inline-flex items-center gap-1"><Icon name="person_outline" className="text-sm" />Unassigned</span> : "—"}</span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">{b.location.shortName}</td>
                      {showPay && (
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="block tabular-nums">{money(b.price)}</span>
                          <Badge tone={PAYMENT_STATUS_TONE[b.paymentStatus]} className="mt-0.5">
                            {humanize(b.paymentStatus)}
                          </Badge>
                        </td>
                      )}
                      <td className="px-3 py-3">
                        <Badge tone={BOOKING_STATUS_TONE[b.status as BookingStatus]}>{humanize(b.status)}</Badge>
                      </td>
                      <td className="py-3 pl-3 pr-5">
                        <div className="flex items-center justify-end gap-1.5">
                          {quickAction(b)}
                          <Link href={`/admin/bookings/${b.id}/`} className="grid size-10 place-items-center rounded-xl text-muted transition hover:bg-gray-100 hover:text-ink" aria-label={`Open booking ${b.reference}`}>
                            <Icon name="chevron_right" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>

          {/* Mobile cards, grouped by day */}
          <div className="md:hidden">
            {groups.map((g) => (
              <section key={g.date} aria-label={fmtLongDate(g.date)}>
                <h2 className="flex items-center gap-2 border-b border-line/80 bg-[#f7f9f8] px-4 py-2 text-xs font-medium">
                  {fmtLongDate(g.date)}
                  {dayLabel(g.date) && <span className={cn("rounded-full px-2 py-0.5 text-[11px]", g.date === today ? "bg-brand-700 text-white" : "bg-gray-200")}>{dayLabel(g.date)}</span>}
                  <span className="ml-auto font-normal text-muted">{g.items.length}</span>
                </h2>
                <ul className="divide-y divide-line/70">
                  {g.items.map((b) => (
                    <li key={b.id} className="flex gap-3 px-4 py-3.5">
                      <Link href={`/admin/bookings/${b.id}/`} className="flex min-w-0 flex-1 gap-3">
                        <span className="w-14 shrink-0 pt-0.5">
                          <span className="block text-sm font-medium tabular-nums">{fmtTime12(b.time).replace(" ", " ")}</span>
                          <span className="block text-[11px] text-muted">{b.durationMin} min</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{b.customer.name}</span>
                          <span className="block truncate text-xs text-muted">{b.serviceName}</span>
                          <span className="block truncate text-xs text-muted">
                            {b.location.shortName} · <span className="font-mono">{b.reference}</span>
                          </span>
                          <span className="mt-1.5 flex flex-wrap gap-1">
                            <Badge tone={BOOKING_STATUS_TONE[b.status as BookingStatus]}>{humanize(b.status)}</Badge>
                            {showPay && <Badge tone={PAYMENT_STATUS_TONE[b.paymentStatus]}>{humanize(b.paymentStatus)}</Badge>}
                          </span>
                        </span>
                      </Link>
                      <div className="flex shrink-0 items-center">{quickAction(b)}</div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/80 px-4 py-3 text-xs text-muted sm:px-5">
            <span>
              Showing {skip + 1}–{Math.min(skip + rows.length, total)} of {total}
            </span>
          </div>
          <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/bookings/" params={params} />
        </Card>
      )}
    </>
  );
}
