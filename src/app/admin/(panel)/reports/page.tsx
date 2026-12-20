import type { Metadata } from "next";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { BOOKING_STATUSES, money } from "@/lib/booking";
import { Card, Field, FilterBar, humanize, inputCls, PageHeader, StatCard } from "@/components/admin/ui";
import { buildReport, reportParams } from "./data";
import { userBranch } from "@/lib/rbac-admin";

export const metadata: Metadata = { title: "Reports" };

function Bars({ rows, money: isMoney }: { rows: { key: string; count?: number; value?: number; amount?: number }[]; money?: boolean }) {
  const val = (r: (typeof rows)[number]) => (isMoney ? (r.amount ?? r.value ?? 0) : (r.count ?? 0));
  const max = Math.max(1, ...rows.map(val));
  if (!rows.length) return <p className="text-sm text-muted">No data for this period.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate font-medium">{/^[A-Z_]+$/.test(r.key) ? humanize(r.key) : r.key}</span>
            <span className="shrink-0 font-semibold">
              {isMoney ? money(val(r)) : val(r)}
              {!isMoney && r.value != null && r.value > 0 && <span className="ml-2 text-xs font-normal text-muted">{money(r.value)}</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${(val(r) / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const user = await requireUser("reports.view");
  const sp = await searchParams;
  const p = reportParams(sp);
  const branch = userBranch(user);
  if (branch) p.location = String(branch); // branch admins only see their clinic
  const [r, services, doctors, locations] = await Promise.all([
    buildReport(p),
    db.service.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.teamMember.findMany({ where: userBranch(user) ? { locationId: userBranch(user)! } : {}, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.location.findMany({ select: { id: true, name: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  const qs = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
  const exp = (type: string, label: string) =>
    can(user, "reports.export") ? (
      <a href={`/admin/reports/export/?${qs}&type=${type}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-semibold hover:bg-gray-50">
        <span className="mi">download</span> {label}
      </a>
    ) : null;
  return (
    <>
      <PageHeader title="Reports" icon="bar_chart" description={`${p.from} → ${p.to}`} actions={<>{exp("summary", "Export summary")}{exp("customers", "Export customers")}</>} />
      <FilterBar action="/admin/reports/">
        <Field label="From" className="sm:w-40">
          <input type="date" name="from" defaultValue={p.from} className={inputCls} aria-label="From" />
        </Field>
        <Field label="To" className="sm:w-40">
          <input type="date" name="to" defaultValue={p.to} className={inputCls} aria-label="To" />
        </Field>
        {[
          ["service", "Service", services],
          ["doctor", "Staff / doctor", doctors],
          ["location", "Clinic", locations],
        ].map(([k, label, opts]) => (
          <Field key={k as string} label={label as string} className="sm:w-44">
            <select name={k as string} defaultValue={p[k as "service"]} className={inputCls} aria-label={label as string}>
              <option value="">All</option>
              {(opts as { id: number; name: string }[]).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
        ))}
        <Field label="Status" className="sm:w-40">
          <select name="status" defaultValue={p.status} className={inputCls} aria-label="Status">
            <option value="">All</option>
            {BOOKING_STATUSES.map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </select>
        </Field>
      </FilterBar>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Bookings" value={r.total} icon="event_note" tone="blue" />
        <StatCard label="Booked value" value={money(r.bookedValue)} icon="receipt_long" tone="purple" />
        <StatCard label="Payments received" value={money(r.received)} icon="account_balance_wallet" tone="green" hint={r.refunded ? `${money(r.refunded)} refunded` : undefined} />
        <StatCard label="Customers" value={r.customers.unique} icon="people" tone="amber" hint={`${r.customers.newInPeriod} new · ${r.customers.repeatInPeriod} repeat`} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Bookings by status">
          <Bars rows={r.byStatus} />
        </Card>
        <Card title="Bookings by service">
          <Bars rows={r.byService} />
        </Card>
        <Card title="Bookings by doctor / staff">
          <Bars rows={r.byDoctor} />
        </Card>
        <Card title="Bookings by clinic">
          <Bars rows={r.byLocation} />
        </Card>
        <Card title="Payments by method">
          <Bars rows={r.payByMethod} money />
        </Card>
        <Card title="Bookings by payment status">
          <Bars rows={r.byPaymentStatus} />
        </Card>
        <Card title="Customer summary" className="lg:col-span-2">
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Unique customers", r.customers.unique],
              ["New customers", r.customers.newInPeriod],
              ["Repeat (in period)", r.customers.repeatInPeriod],
              ["Returning (all time)", r.customers.returning],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-gray-50 p-3 text-center">
                <p className="text-xs text-muted">{l}</p>
                <p className="text-xl font-bold">{v}</p>
              </div>
            ))}
          </div>
          <p className="mb-2 text-sm font-semibold">Top customers</p>
          <ul className="divide-y divide-line text-sm">
            {r.customers.top.map((c) => (
              <li key={c.id} className="flex justify-between py-2">
                <span>
                  {c.name} <span className="text-muted">· {c.mobile}</span>
                </span>
                <span className="font-semibold">{c.bookings}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <p className="mt-6 text-xs text-muted">Reports reflect data recorded in this system and are not a substitute for accounting or tax software.</p>
    </>
  );
}
