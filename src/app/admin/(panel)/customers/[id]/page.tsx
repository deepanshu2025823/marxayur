import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { bookingScope } from "@/lib/rbac-admin";
import { dateStr, fmtLongDate, fmtTime12, londonNow, money, toDbDate } from "@/lib/booking";
import { Badge, BOOKING_STATUS_TONE, Card, Field, humanize, Input, LinkBtn, PageHeader, StatCard, Textarea } from "@/components/admin/ui";
import { ActionButton, ActionForm, DeleteButton, SubmitButton } from "@/components/admin/client";
import { deleteCustomer, restrictCustomer, saveCustomer } from "../actions";
import { decrypt } from "@/lib/crypto";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const { id: raw } = await params;
  const isNew = raw === "new";
  const user = await requireUser(isNew ? "customers.create" : "customers.view");
  const c = isNew ? null : await db.customer.findUnique({ where: { id: Number(raw) || 0 } });
  if (!isNew && !c) notFound();
  const today = toDbDate(londonNow().date);
  const bookings = c && (can(user, "bookings.view") || can(user, "bookings.view_own"))
    ? await db.booking.findMany({ where: { AND: [{ customerId: c.id }, bookingScope(user)] }, include: { location: { select: { shortName: true } } }, orderBy: [{ date: "desc" }, { time: "desc" }] })
    : [];
  const upcoming = bookings.filter((b) => b.date >= today && !["CANCELLED", "COMPLETED", "NO_SHOW"].includes(b.status)).reverse();
  const past = bookings.filter((b) => !upcoming.includes(b));
  const spent = bookings.filter((b) => b.status === "COMPLETED").reduce((a, b) => a + Number(b.price ?? 0), 0);
  const editable = can(user, isNew ? "customers.create" : "customers.edit");

  const renderList = (items: typeof bookings) =>
    items.length === 0 ? (
      <p className="text-sm text-muted">None.</p>
    ) : (
      <ul className="divide-y divide-line">
        {items.map((b) => (
          <li key={b.id}>
            <Link href={`/admin/bookings/${b.id}/`} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand-700">
              <span>
                <span className="block text-sm font-semibold">{b.serviceName}</span>
                <span className="block text-xs text-muted">
                  {fmtLongDate(dateStr(b.date))} · {fmtTime12(b.time)} · {b.location.shortName} · <span className="font-mono">{b.reference}</span>
                </span>
              </span>
              <Badge tone={BOOKING_STATUS_TONE[b.status]}>{humanize(b.status)}</Badge>
            </Link>
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <PageHeader
        back="/admin/customers/"
        title={isNew ? "Add customer" : c!.name}
        description={c ? `${c.mobile}${c.email ? " · " + c.email : ""}` : undefined}
        actions={
          c && (
            <>
              {can(user, "bookings.create") && <LinkBtn href="/admin/bookings/new/" icon="event_available" variant="soft">New booking</LinkBtn>}
              {can(user, "customers.delete") && !c.restrictedAt && (
                <ActionButton action={restrictCustomer} fields={{ id: c.id }} icon="person_off" confirm="Erasure request (UK GDPR): remove this person from marketing now and lock their treatment records until the legal retention period ends? If they have no bookings they are deleted completely.">
                  Erasure request
                </ActionButton>
              )}
              {can(user, "customers.delete") && <DeleteButton action={deleteCustomer} id={c.id} confirm="Delete this customer? Customers with bookings cannot be deleted." />}
            </>
          )
        }
      />
      {c?.restrictedAt && (
        <p className="mb-6 flex items-start gap-2 rounded-2xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-100">
          <span className="mi text-lg" aria-hidden>lock</span>
          <span>
            <strong>Restricted since {c.restrictedAt.toISOString().slice(0, 10)}:</strong> this person asked for their data to be erased. Their records are kept only for legal / insurance reasons. Do not use them for marketing or anything else.
          </span>
        </p>
      )}
      {c && (
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Bookings" value={bookings.length} icon="event_note" tone="blue" />
          <StatCard label="Upcoming" value={upcoming.length} icon="upcoming" tone="green" />
          <StatCard label="Completed" value={bookings.filter((b) => b.status === "COMPLETED").length} icon="task_alt" tone="teal" />
          {(can(user, "payments.view") || can(user, "bookings.view_payment")) && <StatCard label="Lifetime value" value={money(spent)} icon="payments" tone="purple" />}
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Profile" className="xl:col-span-1">
          <ActionForm action={saveCustomer} className="space-y-4">
            <>
              <fieldset disabled={!editable} className="space-y-4">
                {c && <input type="hidden" name="id" value={c.id} />}
                <Field label="Full name" name="name" required>
                  <Input name="name" defaultValue={c?.name} required />
                </Field>
                <Field label="Mobile" name="mobile" required>
                  <Input name="mobile" type="tel" defaultValue={c?.mobile} required />
                </Field>
                <Field label="Email" name="email">
                  <Input name="email" type="email" defaultValue={c?.email ?? ""} />
                </Field>
                <Field label="Administrative notes" name="notes" hint="Do not record sensitive health information here.">
                  <Textarea name="notes" defaultValue={decrypt(c?.notes) ?? ""} rows={5} />
                </Field>
                {editable && <SubmitButton>{isNew ? "Create customer" : "Save changes"}</SubmitButton>}
              </fieldset>
            </>
          </ActionForm>
        </Card>
        {c && (
          <div className="space-y-6 xl:col-span-2">
            <Card title={`Upcoming (${upcoming.length})`}>
              {renderList(upcoming)}
            </Card>
            <Card title={`History (${past.length})`}>
              {renderList(past)}
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
