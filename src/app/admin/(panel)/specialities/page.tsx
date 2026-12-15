import type { Metadata } from "next";
import type { ListProps } from "@/components/admin/cms/types";
import Link from "next/link";
import { SafeImg } from "@/components/admin/SafeImg";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, FilterBar, LinkBtn, PageHeader, SearchInput, Table, Td, sp1 } from "@/components/admin/ui";
import { RowActions } from "@/components/admin/cms/RowActions";
import { deleteSpeciality, moveSpeciality, toggleSpeciality } from "./actions";

export const metadata: Metadata = { title: "Specialities" };

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("specialities.view");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const rows = await db.speciality.findMany({
    where: q ? { OR: [{ title: { contains: q } }, { subtitle: { contains: q } }] } : {},
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
  const edit = can(user, "specialities.edit");
  return (
    <>
      <PageHeader title="Specialities" icon="healing" description="Areas of expertise shown on the home and specialities pages." actions={can(user, "specialities.create") && <LinkBtn href="/admin/specialities/new/" icon="add">Add speciality</LinkBtn>} />
      <FilterBar action="/admin/specialities/">
        <SearchInput defaultValue={q} placeholder="Search specialities…" />
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="healing" title="No specialities yet" />
        ) : (
          <Table head={["", "Title", "Link", "Home", "Status", ""]}>
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50/60">
                <Td className="w-16">
                  {r.image ? (
                    <SafeImg src={r.image} className="size-11 rounded-lg object-cover" />
                  ) : (
                    <span className="block size-11 rounded-lg bg-gray-100" />
                  )}
                </Td>
                <Td>
                  <Link href={`/admin/specialities/${r.id}/`} className="font-semibold hover:text-brand-700">{r.title}</Link>
                  <p className="text-xs text-muted">{r.subtitle}</p>
                </Td>
                <Td className="text-xs text-muted">{r.href}</Td>
                <Td>{r.showOnHome ? <Badge tone="green">Yes</Badge> : <Badge>No</Badge>}</Td>
                <Td>{r.isActive ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>}</Td>
                <Td>
                  <RowActions
                    id={r.id}
                    editHref={`/admin/specialities/${r.id}/`}
                    move={edit && !q ? moveSpeciality : undefined}
                    toggle={edit ? toggleSpeciality : undefined}
                    active={r.isActive}
                    remove={can(user, "specialities.delete") ? deleteSpeciality : undefined}
                  />
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
