import type { Metadata } from "next";
import Link from "next/link";
import { SafeImg } from "@/components/admin/SafeImg";
import type { ListProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, FilterBar, LinkBtn, PageHeader, SearchInput, Select, Table, Td, sp1 } from "@/components/admin/ui";
import { RowActions } from "@/components/admin/cms/RowActions";
import { deleteTeamMember, moveTeamMember, toggleTeamMember } from "./actions";

export const metadata: Metadata = { title: "Team" };

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("team.view");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const loc = sp1(sp, "location");
  const [rows, locations] = await Promise.all([
    db.teamMember.findMany({
      where: { ...(q ? { OR: [{ name: { contains: q } }, { role: { contains: q } }] } : {}), ...(loc ? { locationId: Number(loc) } : {}) },
      orderBy: [{ locationId: "asc" }, { sortOrder: "asc" }, { id: "asc" }],
      include: { location: true, user: { select: { email: true } } },
    }),
    db.location.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const edit = can(user, "team.edit");
  return (
    <>
      <PageHeader title="Team" icon="badge" description="Doctors and therapists shown on the Our Team page, grouped by clinic." actions={can(user, "team.create") && <LinkBtn href="/admin/team/new/" icon="add">Add member</LinkBtn>} />
      <FilterBar action="/admin/team/">
        <SearchInput defaultValue={q} placeholder="Search name or role…" />
        <Select name="location" defaultValue={loc} aria-label="Clinic" className="sm:w-56">
          <option value="">All clinics</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </Select>
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="badge" title="No team members" />
        ) : (
          <Table head={["Member", "Clinic", "Experience", "Login", "Status", ""]}>
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50/60">
                <Td>
                  <div className="flex items-center gap-3">
                    {r.photo ? (
                      <SafeImg src={r.photo} className="size-11 rounded-full object-cover object-top" fallback={<span className="grid size-11 place-items-center rounded-full bg-brand-100 font-bold text-brand-700">{r.name[0]}</span>} />
                    ) : (
                      <span className="grid size-11 place-items-center rounded-full bg-brand-100 font-bold text-brand-700">{r.name[0]}</span>
                    )}
                    <div>
                      <Link href={`/admin/team/${r.id}/`} className="font-semibold hover:text-brand-700">{r.name}</Link>
                      <p className="text-xs text-muted">{r.role}</p>
                    </div>
                  </div>
                </Td>
                <Td className="text-sm">{r.location?.name ?? <span className="text-muted">—</span>}</Td>
                <Td className="text-sm">{r.experience}</Td>
                <Td>{r.user ? <Badge tone="purple">{r.user.email}</Badge> : <span className="text-xs text-muted">—</span>}</Td>
                <Td>{r.isActive ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>}</Td>
                <Td>
                  <RowActions id={r.id} editHref={`/admin/team/${r.id}/`} move={edit && !q ? moveTeamMember : undefined} toggle={edit ? toggleTeamMember : undefined} active={r.isActive} remove={can(user, "team.delete") ? deleteTeamMember : undefined} />
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
