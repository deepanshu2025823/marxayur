import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { dateStr, fmtLongDate, londonNow, toDbDate } from "@/lib/booking";
import { promoLabel } from "@/lib/orders";
import { Badge, Card, EmptyState, LinkBtn, PageHeader, Table, Td } from "@/components/admin/ui";
import { ActionButton, DeleteButton } from "@/components/admin/client";
import { deletePromo, togglePromo } from "./actions";

export const metadata: Metadata = { title: "Promo Codes" };

export default async function PromosPage() {
  const user = await requireUser("promos.view");
  const [rows, uses] = await Promise.all([
    db.promoCode.findMany({ orderBy: { createdAt: "desc" } }),
    db.bookingOrder.groupBy({ by: ["promoId"], where: { promoId: { not: null }, status: { in: ["ACTIVE", "CANCELLING", "CANCELLED"] } }, _count: { _all: true } }),
  ]);
  const used = new Map(uses.map((u) => [u.promoId, u._count._all]));
  const today = toDbDate(londonNow().date);
  const state = (p: (typeof rows)[number]) =>
    !p.isActive ? (["Off", "gray"] as const) : p.endsOn && p.endsOn < today ? (["Expired", "gray"] as const) : p.startsOn && p.startsOn > today ? (["Not started", "blue"] as const) : p.maxUses != null && (used.get(p.id) ?? 0) >= p.maxUses ? (["Used up", "amber"] as const) : (["Active", "green"] as const);
  return (
    <>
      <PageHeader
        title="Promo Codes"
        icon="local_offer"
        description="Discounts and free sessions that customers get with a code when they book."
        actions={can(user, "promos.create") ? <LinkBtn href="/admin/promos/new/" icon="add">New promo code</LinkBtn> : null}
      />
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="local_offer" title="No promo codes yet" text="Create one to offer a discount or free sessions." />
        ) : (
          <Table head={["Code", "Customer gets", "Dates", "Per customer", "Used", "Status", ""]}>
            {rows.map((p) => {
              const [label, tone] = state(p);
              return (
                <tr key={p.id}>
                  <Td>
                    <Link href={`/admin/promos/${p.id}/`} className="font-mono font-semibold text-brand-700 hover:underline">
                      {p.code}
                    </Link>
                    {p.description && <span className="block text-xs text-muted">{p.description}</span>}
                  </Td>
                  <Td>{promoLabel(p)}</Td>
                  <Td className="whitespace-nowrap text-sm">
                    {p.startsOn ? fmtLongDate(dateStr(p.startsOn)) : "Any time"}
                    <span className="block text-xs text-muted">{p.endsOn ? `to ${fmtLongDate(dateStr(p.endsOn))}` : "no end date"}</span>
                  </Td>
                  <Td>{p.perCustomerLimit == null ? "Unlimited" : p.perCustomerLimit === 1 ? "One time" : `${p.perCustomerLimit} times`}</Td>
                  <Td className="whitespace-nowrap">
                    {used.get(p.id) ?? 0} {p.maxUses == null ? "(unlimited)" : `of ${p.maxUses}`}
                  </Td>
                  <Td>
                    <Badge tone={tone}>{label}</Badge>
                  </Td>
                  <Td>
                    <div className="flex items-center justify-end gap-1">
                      {can(user, "promos.edit") && (
                        <ActionButton action={togglePromo} fields={{ id: p.id }} icon={p.isActive ? "toggle_on" : "toggle_off"} variant="ghost">
                          {p.isActive ? "Switch off" : "Switch on"}
                        </ActionButton>
                      )}
                      {can(user, "promos.delete") && <DeleteButton action={deletePromo} id={p.id} confirm={`Delete promo code ${p.code}?`} />}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </>
  );
}
