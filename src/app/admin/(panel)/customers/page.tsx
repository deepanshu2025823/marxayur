import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, EmptyState, FilterBar, LinkBtn, PageHeader, Pagination, parsePage, SearchInput, sp1, Table, Td } from "@/components/admin/ui";
import { customerWhere } from "./query";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const user = await requireUser("customers.view");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const { page, take, skip } = parsePage(sp, 25);
  const where = customerWhere(q);
  const [rows, total] = await Promise.all([
    db.customer.findMany({ where, include: { _count: { select: { bookings: true } }, bookings: { orderBy: { date: "desc" }, take: 1, select: { date: true } } }, orderBy: { createdAt: "desc" }, take, skip }),
    db.customer.count({ where }),
  ]);
  return (
    <>
      <PageHeader
        title="Customers"
        icon="people"
        description={`${total} customer${total === 1 ? "" : "s"}`}
        actions={
          <>
            {can(user, "customers.export") && (
              <a href={`/admin/customers/export/?q=${encodeURIComponent(q)}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-semibold hover:bg-gray-50">
                <span className="mi">download</span> Export
              </a>
            )}
            {can(user, "customers.create") && <LinkBtn href="/admin/customers/new/" icon="person_add">Add customer</LinkBtn>}
          </>
        }
      />
      <FilterBar action="/admin/customers/">
        <SearchInput defaultValue={q} placeholder="Search name, mobile or email" />
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="person_search" title="No customers found" />
        ) : (
          <>
            <Table head={["Name", "Mobile", "Email", "Bookings", "Last visit", "Since"]}>
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <Td>
                    <Link href={`/admin/customers/${c.id}/`} className="font-semibold text-brand-700 hover:underline">
                      {c.name}
                    </Link>
                  </Td>
                  <Td>{c.mobile}</Td>
                  <Td>{c.email ?? "—"}</Td>
                  <Td>{c._count.bookings}</Td>
                  <Td>{c.bookings[0] ? c.bookings[0].date.toISOString().slice(0, 10) : "—"}</Td>
                  <Td className="text-muted">{c.createdAt.toISOString().slice(0, 10)}</Td>
                </tr>
              ))}
            </Table>
            <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/customers/" params={{ q }} />
          </>
        )}
      </Card>
    </>
  );
}
