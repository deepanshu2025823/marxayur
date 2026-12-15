import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { caseVariants } from "@/lib/booking";
import { Badge, Card, EmptyState, Field, FilterBar, inputCls, LinkBtn, PageHeader, SearchInput, sp1, Table, Td } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/client";
import { toggleUserActive } from "./actions";

export const metadata: Metadata = { title: "Users & Staff" };

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const user = await requireUser("users.view");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const role = sp1(sp, "role");
  const status = sp1(sp, "status");
  const where: Prisma.UserWhereInput = {
    AND: [
      q ? { OR: caseVariants(q).flatMap((v) => [{ name: { contains: v } }, { email: { contains: v } }]) } : {},
      role ? { role: { key: role } } : {},
      status === "active" ? { isActive: true } : status === "inactive" ? { isActive: false } : {},
    ],
  };
  const [rows, roles] = await Promise.all([
    db.user.findMany({ where, include: { role: true, location: { select: { shortName: true } } }, orderBy: [{ isActive: "desc" }, { name: "asc" }] }),
    db.role.findMany({ orderBy: { level: "desc" } }),
  ]);
  return (
    <>
      <PageHeader title="Users & Staff" icon="manage_accounts" description="Every person has an individual login. Shared accounts are not permitted." actions={can(user, "users.create") && <LinkBtn href="/admin/users/new/" icon="person_add">Add user</LinkBtn>} />
      <FilterBar action="/admin/users/">
        <SearchInput defaultValue={q} placeholder="Name or email" />
        <Field label="Role" className="sm:w-44">
          <select name="role" defaultValue={role} className={inputCls} aria-label="Role">
            <option value="">All roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.key}>
                {r.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status" className="sm:w-36">
          <select name="status" defaultValue={status} className={inputCls} aria-label="Status">
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </Field>
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="group_off" title="No users found" />
        ) : (
          <Table head={["User", "Role", "Clinic", "Last login", "Status", ""]}>
            {rows.map((u) => {
              const manageable = user.isSuperAdmin || (u.role.level < user.roleLevel && u.role.key !== "SUPER_ADMIN");
              return (
                <tr key={u.id} className="hover:bg-gray-50">
                  <Td>
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">{u.name.slice(0, 1)}</span>
                      <div>
                        <Link href={`/admin/users/${u.id}/`} className="font-semibold text-brand-700 hover:underline">
                          {u.name}
                        </Link>
                        {u.id === user.id && <Badge tone="blue" className="ml-2">You</Badge>}
                        <span className="block text-xs text-muted">{u.email}</span>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <Badge tone={u.role.key === "SUPER_ADMIN" ? "purple" : u.role.key === "DOCTOR" ? "teal" : "gray"}>{u.role.name}</Badge>
                  </Td>
                  <Td>{u.location?.shortName ?? "—"}</Td>
                  <Td className="text-xs text-muted">{u.lastLoginAt ? u.lastLoginAt.toLocaleString("en-GB", { timeZone: "Europe/London" }) : "Never"}</Td>
                  <Td>
                    <Badge tone={u.isActive ? "green" : "red"}>{u.isActive ? "Active" : "Inactive"}</Badge>
                  </Td>
                  <Td>
                    {can(user, "users.edit") && manageable && u.id !== user.id && (
                      <ActionButton action={toggleUserActive} fields={{ id: u.id }} icon={u.isActive ? "person_off" : "person"} variant="ghost" title={u.isActive ? "Deactivate" : "Activate"} confirm={u.isActive ? `Deactivate ${u.name}? They will be signed out.` : undefined} />
                    )}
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
