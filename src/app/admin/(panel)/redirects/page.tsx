import type { Metadata } from "next";
import type { ListProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, FilterBar, Input, PageHeader, Pagination, SearchInput, Select, Table, Td, parsePage, sp1 } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/client";
import { RowActions } from "@/components/admin/cms/RowActions";
import { Icon } from "@/components/ui/Icon";
import { deleteRedirect, saveRedirect, toggleRedirect } from "./actions";

export const metadata: Metadata = { title: "Redirects" };

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("redirects.view");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const { page, take, skip } = parsePage(sp, 30);
  const where = q ? { OR: [{ from: { contains: q } }, { to: { contains: q } }] } : {};
  const [rows, total] = await Promise.all([db.redirect.findMany({ where, orderBy: { createdAt: "desc" }, take, skip }), db.redirect.count({ where })]);
  const manage = can(user, "redirects.manage");
  return (
    <>
      <PageHeader title="Redirects" icon="alt_route" description="301/302 redirects preserve SEO when URLs change. Slug changes create them automatically." />
      {manage && (
        <Card className="mb-4" title="Add redirect">
          <ActionForm action={saveRedirect} resetOnSuccess className="grid gap-3 sm:grid-cols-[1fr_auto_1fr_120px_auto] sm:items-end">
            <Input name="from" placeholder="/old-url/" required aria-label="From path" />
            <Icon name="arrow_forward" className="hidden self-center text-muted sm:block" />
            <Input name="to" placeholder="/new-url/ or https://…" required aria-label="To" />
            <Select name="statusCode" defaultValue="301" aria-label="Type">
              <option value="301">301</option>
              <option value="302">302</option>
              <option value="307">307</option>
              <option value="308">308</option>
              <option value="410">410 Gone</option>
            </Select>
            <SubmitButton icon="add">Add</SubmitButton>
          </ActionForm>
        </Card>
      )}
      <FilterBar action="/admin/redirects/">
        <SearchInput defaultValue={q} placeholder="Search paths…" />
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="alt_route" title="No redirects" />
        ) : (
          <Table head={["From", "To", "Type", "Hits", "Status", ""]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="font-mono text-xs">{r.from}</Td>
                <Td className="max-w-xs truncate font-mono text-xs">{r.to}</Td>
                <Td><Badge tone="blue">{r.statusCode}</Badge></Td>
                <Td>{r.hits}</Td>
                <Td>{r.isActive ? <Badge tone="green">Active</Badge> : <Badge>Off</Badge>}</Td>
                <Td>
                  <RowActions id={r.id} editHref={manage ? `/admin/redirects/${r.id}/` : undefined} toggle={manage ? toggleRedirect : undefined} active={r.isActive} remove={manage ? deleteRedirect : undefined} />
                </Td>
              </tr>
            ))}
          </Table>
        )}
        <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/redirects/" params={{ q }} />
      </Card>
    </>
  );
}
