import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { bookingScope } from "@/lib/rbac-admin";
import { dateStr, fmtLongDate, fmtTime12, money, SCHEDULED } from "@/lib/booking";
import { sessionsTotal, sessionValue } from "@/lib/orders";
import { getSetting } from "@/lib/settings";
import { Badge, Card, EmptyState, PageHeader, Pagination, parsePage, sp1 } from "@/components/admin/ui";
import { DecideCancel } from "@/components/booking/CancelForms";
import { cn } from "@/lib/utils";
import { decideCancel } from "../bookings/actions";

export const metadata: Metadata = { title: "Cancellations" };
const TABS = [
  { key: "PENDING", label: "Waiting" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Declined" },
];
const OUTCOME: Record<string, string> = { REFUND: "Refunded", CREDIT: "Session given back", NONE: "No refund" };

export default async function CancellationsPage({ searchParams }: PageProps<"/admin/cancellations">) {
  const user = await requireUser(["bookings.cancel", "bookings.request_cancel"]);
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp1(sp, "tab"))?.key ?? "PENDING";
  const { page, take, skip } = parsePage(sp, 20);
  const scope = { booking: { is: bookingScope(user) } };
  const where = { ...scope, status: tab === "PENDING" ? { in: ["PENDING", "PROCESSING"] } : tab };
  const [rows, total, waiting, cfg] = await Promise.all([
    db.cancelRequest.findMany({
      where,
      include: { booking: { include: { customer: { select: { name: true, mobile: true } }, location: { select: { shortName: true } }, practitioner: { select: { name: true } }, order: true } } },
      orderBy: { createdAt: tab === "PENDING" ? "asc" : "desc" },
      take,
      skip,
    }),
    db.cancelRequest.count({ where }),
    db.cancelRequest.count({ where: { ...scope, status: { in: ["PENDING", "PROCESSING"] } } }),
    getSetting("booking"),
  ]);
  // Money left to refund, per order on this page.
  const orderIds = [...new Set(rows.map((r) => r.booking.orderId).filter((x): x is number => !!x))];
  const pays = tab === "PENDING" && orderIds.length ? await db.payment.findMany({ where: { booking: { orderId: { in: orderIds } }, status: { in: ["PAID", "REFUNDED"] } }, select: { amount: true, status: true, booking: { select: { orderId: true } } } }) : [];
  const left = new Map<number, number>();
  for (const p of pays) left.set(p.booking.orderId!, (left.get(p.booking.orderId!) ?? 0) + (p.status === "PAID" ? 1 : -1) * Number(p.amount));

  return (
    <>
      <PageHeader title="Cancellations" icon="event_busy" description={can(user, "bookings.cancel") ? "Session cancellations requested by customers and receptionists." : "Requests for your branch. An Admin approves them."} />
      <nav aria-label="Status" className="mb-4 inline-flex rounded-xl bg-[#eef2ef] p-1">
        {TABS.map((t) => (
          <Link key={t.key} href={`/admin/cancellations/?tab=${t.key}`} aria-current={t.key === tab ? "page" : undefined} className={cn("inline-flex h-9 items-center gap-2 rounded-lg px-4 text-sm", t.key === tab ? "bg-white font-medium text-brand-800 shadow-sm" : "text-muted hover:text-ink")}>
            {t.label}
            {t.key === "PENDING" && waiting > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-[11px] font-semibold text-white">{waiting}</span>}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon="event_available" title={tab === "PENDING" ? "Nothing to approve" : "Nothing here yet"} />
        </Card>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => {
            const b = r.booking;
            const n = b.order ? sessionsTotal(b.order) : 1;
            return (
              <li key={r.id} className="rounded-2xl border border-line bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/admin/bookings/${b.id}/`} className="font-semibold text-ink hover:text-brand-700 hover:underline">
                      {b.customer.name} · {b.serviceName}
                    </Link>
                    <p className="text-sm text-muted">
                      {fmtLongDate(dateStr(b.date))} at {fmtTime12(b.time)} · {b.location.shortName}
                      {b.practitioner ? ` · ${b.practitioner.name}` : ""}
                    </p>
                    <p className="text-xs text-muted">
                      <span className="font-mono">{b.reference}</span> · session {b.sessionNo} of {n} · {b.customer.mobile}
                    </p>
                  </div>
                  {r.status === "APPROVED" ? (
                    <Badge tone="green">
                      {OUTCOME[r.outcome ?? "NONE"]}
                      {r.refundAmount ? ` ${money(r.refundAmount)}` : ""}
                    </Badge>
                  ) : r.status === "REJECTED" ? (
                    <Badge tone="gray">Declined</Badge>
                  ) : (
                    <Badge tone="amber">Waiting</Badge>
                  )}
                </div>
                <p className="mt-3 text-sm">
                  <span className="text-muted">Requested by {r.requestedByName ?? "customer"} ({r.source === "CUSTOMER" ? "customer" : r.source === "STAFF" ? "reception" : "admin"}), {r.createdAt.toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" })}</span>
                  {r.reason && <span className="mt-1 block">“{r.reason}”</span>}
                </p>
                {r.decidedByName && r.status !== "PENDING" && (
                  <p className="mt-1 text-sm text-muted">
                    Decided by {r.decidedByName}
                    {r.decisionNote ? `: “${r.decisionNote}”` : ""}
                  </p>
                )}
                {(r.status === "PENDING" || r.status === "PROCESSING") && can(user, "bookings.cancel") && (
                  <div className="mt-4">
                    {!SCHEDULED.includes(b.status) && <p className="mb-2 text-sm text-amber-800">This session is already {b.status.toLowerCase()}, so it can only be declined.</p>}
                    <DecideCancel action={decideCancel} requestId={r.id} inTime={r.inTime} single={n === 1} cutoff={cfg.changeCutoffHours} maxRefund={r.inTime && b.order ? Math.max(0, Math.min(left.get(b.order.id) ?? 0, sessionValue(b.order) ?? 0)) : 0} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/cancellations/" params={{ tab }} />
    </>
  );
}
