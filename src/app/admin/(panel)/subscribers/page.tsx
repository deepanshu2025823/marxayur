import type { Metadata } from "next";
import type { ListProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, FilterBar, LinkBtn, PageHeader, Pagination, SearchInput, Table, Td, parsePage, sp1 } from "@/components/admin/ui";
import { DeleteButton } from "@/components/admin/client";
import { fmtDate } from "@/lib/utils";
import { deleteSubscriber } from "./actions";

export const metadata: Metadata = { title: "Subscribers" };

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("subscribers.view");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const { page, take, skip } = parsePage(sp, 50);
  const where = q ? { email: { contains: q } } : {};
  const [rows, total] = await Promise.all([db.subscriber.findMany({ where, orderBy: { createdAt: "desc" }, take, skip }), db.subscriber.count({ where })]);
  return (
    <>
      <PageHeader title="Subscribers" icon="mark_email_read" description={`${total} newsletter subscriber(s).`} actions={can(user, "subscribers.export") && <LinkBtn href="/admin/subscribers/export/" variant="secondary" icon="download" prefetch={false}>Export CSV</LinkBtn>} />
      <FilterBar action="/admin/subscribers/">
        <SearchInput defaultValue={q} placeholder="Search email…" />
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="mark_email_read" title="No subscribers yet" />
        ) : (
          <Table head={["Email", "Subscribed", "Status", ""]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="font-medium">{r.email}</Td>
                <Td className="text-sm text-muted">{fmtDate(r.createdAt)}</Td>
                <Td>{r.isActive ? <Badge tone="green">Active</Badge> : <Badge>Unsubscribed</Badge>}</Td>
                <Td className="text-right">{can(user, "subscribers.delete") && <DeleteButton action={deleteSubscriber} id={r.id} confirm="Remove this subscriber?" />}</Td>
              </tr>
            ))}
          </Table>
        )}
        <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/subscribers/" params={{ q }} />
      </Card>
    </>
  );
}
