import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { money } from "@/lib/booking";
import { Badge, Card, EmptyState, LinkBtn, PageHeader, Table, Td } from "@/components/admin/ui";
import { ActionButton, DeleteButton } from "@/components/admin/client";
import { deletePackagePlan, togglePackagePlan } from "./actions";

export const metadata: Metadata = { title: "Package Plans" };

export default async function PackagePlansPage() {
  const user = await requireUser("services.view");
  const [rows, sold] = await Promise.all([
    db.packagePlan.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }], include: { service: { select: { name: true, durationMin: true } } } }),
    db.bookingOrder.groupBy({ by: ["packageId"], where: { packageId: { not: null }, status: { in: ["ACTIVE", "CANCELLING", "CANCELLED"] } }, _count: { _all: true } }),
  ]);
  const count = new Map(sold.map((s) => [s.packageId, s._count._all]));
  return (
    <>
      <PageHeader
        title="Package Plans"
        icon="redeem"
        description="Platinum, Gold, Couple's and other packages customers can buy in online booking: a number of sessions of one treatment, used within a set number of months. Bought packages are listed under Packages & Sessions."
        actions={can(user, "services.create") ? <LinkBtn href="/admin/package-plans/new/" icon="add">New package</LinkBtn> : null}
      />
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="redeem" title="No packages yet" text="Create one to sell several sessions at a package price." />
        ) : (
          <Table head={["Package", "Treatment", "Sessions", "Valid for", "Price", "Sold", "Status", ""]}>
            {rows.map((p) => (
              <tr key={p.id}>
                <Td>
                  <Link href={`/admin/package-plans/${p.id}/`} className="font-semibold text-brand-700 hover:underline">
                    {p.name}
                  </Link>
                  {p.includes && <span className="block text-xs text-muted">{p.includes}</span>}
                </Td>
                <Td className="text-sm">
                  {p.service.name}
                  <span className="block text-xs text-muted">{p.service.durationMin} min</span>
                </Td>
                <Td>
                  {p.sessions}
                  {p.persons > 1 && <span className="block text-xs text-muted">couple</span>}
                </Td>
                <Td className="whitespace-nowrap">{p.validityMonths} months</Td>
                <Td className="whitespace-nowrap">
                  {p.regularPrice != null && <s className="mr-1.5 text-xs text-muted">{money(p.regularPrice)}</s>}
                  <strong>{money(p.price)}</strong>
                </Td>
                <Td>{count.get(p.id) ?? 0}</Td>
                <Td>{p.isActive ? <Badge tone="green">In booking</Badge> : <Badge>Hidden</Badge>}</Td>
                <Td>
                  <div className="flex items-center justify-end gap-1">
                    {can(user, "services.edit") && (
                      <ActionButton action={togglePackagePlan} fields={{ id: p.id }} icon={p.isActive ? "toggle_on" : "toggle_off"} variant="ghost">
                        {p.isActive ? "Hide" : "Show"}
                      </ActionButton>
                    )}
                    {can(user, "services.delete") && <DeleteButton action={deletePackagePlan} id={p.id} confirm={`Delete ${p.name}? Customers who bought it keep their sessions.`} />}
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
