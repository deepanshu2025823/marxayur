import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { addDays, londonNow, money, PAYMENT_METHODS, PAYMENT_STATUSES, toDbDate } from "@/lib/booking";
import { Badge, Card, EmptyState, Field, FilterBar, humanize, Input, inputCls, PageHeader, Pagination, PAYMENT_STATUS_TONE, parsePage, SearchInput, sp1, StatCard, Table, Td } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/client";
import { ModalAction } from "@/components/booking/admin";
import { paymentWhere } from "./query";
import { bookingScope, paymentScope } from "@/lib/rbac-admin";
import { savePayment } from "./actions";

export const metadata: Metadata = { title: "Payments" };

function PaymentFields({ p }: { p?: { amount: unknown; method: string; status: string; transactionId: string | null; note: string | null } }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Amount (£)" name="amount" required>
        <Input type="number" step="0.01" name="amount" defaultValue={p ? Number(p.amount).toFixed(2) : ""} required />
      </Field>
      <Field label="Method" name="method">
        <select name="method" id="method" defaultValue={p?.method ?? "Cash"} className={inputCls}>
          {PAYMENT_METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </Field>
      <Field label="Status" name="status">
        <select name="status" id="status" defaultValue={p?.status ?? "PAID"} className={inputCls}>
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {humanize(s)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Paid at" name="paidAt">
        <Input type="datetime-local" name="paidAt" />
      </Field>
      <Field label="Transaction ID" name="transactionId" className="sm:col-span-2">
        <Input name="transactionId" defaultValue={p?.transactionId ?? ""} />
      </Field>
      <Field label="Note" name="note" className="sm:col-span-2">
        <Input name="note" defaultValue={p?.note ?? ""} />
      </Field>
    </div>
  );
}

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  const user = await requireUser("payments.view");
  const raw = await searchParams;
  const today = londonNow().date;
  const sp = {
    q: sp1(raw, "q"),
    status: sp1(raw, "status"),
    method: sp1(raw, "method"),
    from: sp1(raw, "from") || (raw.from === undefined ? addDays(today, -29) : ""),
    to: sp1(raw, "to") || (raw.to === undefined ? today : ""),
  };
  const where = { AND: [paymentWhere(sp), paymentScope(user)] };
  const { page, take, skip } = parsePage(raw, 25);
  const [rows, total, byStatus, unpaid] = await Promise.all([
    db.payment.findMany({ where, include: { booking: { include: { customer: { select: { name: true } } } } }, orderBy: { paidAt: "desc" }, take, skip }),
    db.payment.count({ where }),
    db.payment.groupBy({ by: ["status"], where, _sum: { amount: true }, _count: { _all: true } }),
    db.booking.aggregate({
      where: { ...bookingScope(user), paymentStatus: { in: ["UNPAID", "PARTIALLY_PAID", "PENDING"] }, status: { in: ["CONFIRMED", "COMPLETED", "RESCHEDULED"] }, ...(sp.from ? { date: { gte: toDbDate(sp.from) } } : {}) },
      _count: { _all: true },
      _sum: { price: true },
    }),
  ]);
  const sum = (s: string) => Number(byStatus.find((b) => b.status === s)?._sum.amount ?? 0);
  return (
    <>
      <PageHeader
        title="Payments"
        icon="payments"
        description="Transaction records and reconciliation"
        actions={
          <>
            {can(user, "payments.export") && (
              <a href={`/admin/payments/export/?${new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][])}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-semibold hover:bg-gray-50">
                <span className="mi">download</span> Export
              </a>
            )}
            {can(user, "payments.create") && (
              <ModalAction label="Record payment" icon="add" title="Record a payment" variant="primary" action={savePayment} hidden={{}}>
                <Field label="Booking reference" name="reference" required>
                  <Input name="reference" placeholder="MA-XXXXXX" required className="font-mono uppercase" />
                </Field>
                <PaymentFields />
                <SubmitButton icon="payments">Record</SubmitButton>
              </ModalAction>
            )}
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Received" value={money(sum("PAID"))} icon="account_balance_wallet" tone="green" />
        <StatCard label="Pending" value={money(sum("PENDING"))} icon="hourglass_top" tone="amber" />
        <StatCard label="Refunded" value={money(sum("REFUNDED"))} icon="undo" tone="purple" />
        <StatCard
          label="Outstanding bookings"
          value={unpaid._count._all}
          hint={`${money(unpaid._sum.price ?? 0)} booked value`}
          icon="pending_actions"
          tone="red"
          href={`/admin/bookings/?pay=UNPAID${sp.from ? `&from=${sp.from}` : ""}`}
        />
      </div>
      <FilterBar action="/admin/payments/">
        <SearchInput defaultValue={sp.q} placeholder="Booking ref or transaction ID" />
        <Field label="From" className="sm:w-40">
          <input type="date" name="from" defaultValue={sp.from} className={inputCls} aria-label="From" />
        </Field>
        <Field label="To" className="sm:w-40">
          <input type="date" name="to" defaultValue={sp.to} className={inputCls} aria-label="To" />
        </Field>
        <Field label="Status" className="sm:w-40">
          <select name="status" defaultValue={sp.status} className={inputCls} aria-label="Status">
            <option value="">All</option>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Method" className="sm:w-40">
          <select name="method" defaultValue={sp.method} className={inputCls} aria-label="Method">
            <option value="">All</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="payments" title="No payments in this period" />
        ) : (
          <>
            <Table head={["Paid at", "Booking", "Customer", "Amount", "Method", "Status", "Txn ID", ""]}>
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <Td className="whitespace-nowrap">{p.paidAt.toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" })}</Td>
                  <Td>
                    <Link href={`/admin/bookings/${p.bookingId}/`} className="font-mono text-xs font-semibold text-brand-700 hover:underline">
                      {p.booking.reference}
                    </Link>
                  </Td>
                  <Td>{p.booking.customer.name}</Td>
                  <Td className="font-semibold">{money(p.amount)}</Td>
                  <Td>{p.method}</Td>
                  <Td>
                    <Badge tone={PAYMENT_STATUS_TONE[p.status]}>{humanize(p.status)}</Badge>
                  </Td>
                  <Td className="text-xs text-muted">{p.transactionId ?? "—"}</Td>
                  <Td>
                    {can(user, "payments.edit") && (
                      <ModalAction label="Edit" icon="edit" title={`Edit payment · ${p.booking.reference}`} action={savePayment} hidden={{ id: p.id }}>
                        <PaymentFields p={p} />
                        <SubmitButton>Save</SubmitButton>
                      </ModalAction>
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
            <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/payments/" params={sp} />
          </>
        )}
      </Card>
    </>
  );
}
