import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { caseVariants, dateStr, fmtLongDate, fmtTime12, isDateStr, londonNow, toDbDate } from "@/lib/booking";
import { Badge, BOOKING_STATUS_TONE, humanize, Pagination, parsePage, sp1 } from "@/components/admin/ui";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "My appointments" };

export default async function DoctorList({ searchParams }: PageProps<"/doctor/list">) {
  const user = (await getCurrentUser())!;
  const sp = await searchParams;
  const tab = ["today", "upcoming", "past"].includes(sp1(sp, "tab")) ? sp1(sp, "tab") : "upcoming";
  const q = sp1(sp, "q");
  const date = sp1(sp, "date");
  const today = toDbDate(londonNow().date);
  // HARD isolation: doctor panel only ever shows bookings assigned to the signed-in user.
  const and: Prisma.BookingWhereInput[] = [{ practitioner: { is: { userId: user.id } } }];
  if (isDateStr(date)) and.push({ date: toDbDate(date) });
  else if (tab === "today") and.push({ date: today });
  else if (tab === "upcoming") and.push({ date: { gte: today } }, { status: { notIn: ["CANCELLED", "COMPLETED", "NO_SHOW"] } });
  else and.push({ OR: [{ date: { lt: today } }, { status: { in: ["COMPLETED", "CANCELLED", "NO_SHOW"] } }] });
  if (q) and.push({ OR: [{ reference: { contains: q.toUpperCase() } }, ...caseVariants(q).map((v) => ({ customer: { name: { contains: v } } }))] });
  const where = { AND: and };
  const { page, take, skip } = parsePage(sp, 20);
  const asc = tab !== "past";
  const [rows, total, todayCount, upcomingCount] = await Promise.all([
    db.booking.findMany({ where, include: { customer: { select: { name: true } }, location: { select: { shortName: true } } }, orderBy: [{ date: asc ? "asc" : "desc" }, { time: asc ? "asc" : "desc" }], take, skip }),
    db.booking.count({ where }),
    db.booking.count({ where: { practitioner: { is: { userId: user.id } }, date: today, status: { not: "CANCELLED" } } }),
    db.booking.count({ where: { practitioner: { is: { userId: user.id } }, date: { gte: today }, status: { notIn: ["CANCELLED", "COMPLETED", "NO_SHOW"] } } }),
  ]);
  return (
    <>
      <Link href="/doctor/" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
        <Icon name="arrow_back" /> My calendar
      </Link>
      <h1 className="font-sans text-2xl font-bold">My appointments</h1>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-brand-700 p-4 text-white">
          <p className="text-xs uppercase tracking-wide text-brand-100">Today</p>
          <p className="text-3xl font-bold">{todayCount}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-muted">Upcoming</p>
          <p className="text-3xl font-bold text-brand-800">{upcomingCount}</p>
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl bg-white p-1 ring-1 ring-line">
          {["today", "upcoming", "past"].map((t) => (
            <Link key={t} href={`/doctor/list/?tab=${t}`} className={cn("rounded-lg px-4 py-1.5 text-sm font-semibold capitalize", t === tab && !date ? "bg-brand-600 text-white" : "text-muted")}>
              {t}
            </Link>
          ))}
        </div>
        <form className="flex gap-2" method="get">
          <input type="hidden" name="tab" value={tab} />
          <input type="search" name="q" defaultValue={q} placeholder="Name or reference" aria-label="Search" className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2 text-sm" />
          <input type="date" name="date" defaultValue={date} aria-label="Date" className="rounded-xl border border-line px-3 py-2 text-sm" />
          <button className="grid size-10 place-items-center rounded-xl bg-brand-600 text-white" aria-label="Search">
            <Icon name="search" />
          </button>
        </form>
      </div>
      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white">
        {rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted">No appointments.</p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((b) => (
              <li key={b.id}>
                <Link href={`/doctor/bookings/${b.id}/`} className="flex items-center gap-4 p-4 hover:bg-gray-50">
                  <div className="w-20 shrink-0 text-center">
                    <p className="text-xs font-semibold uppercase text-muted">{fmtLongDate(dateStr(b.date)).split(",")[0]}</p>
                    <p className="text-sm font-bold text-brand-700">{fmtTime12(b.time)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{b.customer.name}</p>
                    <p className="truncate text-xs text-muted">
                      {b.serviceName} · {fmtLongDate(dateStr(b.date))} · {b.location.shortName}
                    </p>
                  </div>
                  <Badge tone={BOOKING_STATUS_TONE[b.status]}>{humanize(b.status)}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/doctor/list/" params={{ tab, q, date }} />
      </div>
    </>
  );
}
