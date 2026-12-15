import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { ACTION_LABELS, MODULES } from "@/lib/permissions";
import { Badge, Card, Field, Input, PageHeader, Textarea } from "@/components/admin/ui";
import { ActionForm, DeleteButton, SubmitButton } from "@/components/admin/client";
import { PermissionMatrix } from "@/components/booking/PermissionMatrix";
import { deleteRole, saveRole, saveRolePermissions } from "../actions";

export const metadata: Metadata = { title: "Role permissions" };

export default async function RoleDetail({ params }: PageProps<"/admin/roles/[id]">) {
  const user = await requireUser(["roles.view", "permissions.manage"]);
  const role = await db.role.findUnique({
    where: { id: Number((await params).id) || 0 },
    include: { permissions: { include: { permission: true } }, users: { select: { id: true, name: true, email: true, isActive: true } } },
  });
  if (!role) notFound();
  const manage = can(user, "permissions.manage");
  const isSuper = role.key === "SUPER_ADMIN";
  const granted = isSuper ? MODULES.flatMap((m) => m.actions.map((a) => `${m.key}.${a}`)) : role.permissions.map((p) => p.permission.key);
  const recent = await db.auditLog.findMany({ where: { entity: "role", entityId: String(role.id) }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 8 });
  return (
    <>
      <PageHeader
        back="/admin/roles/"
        title={role.name}
        description={role.description ?? undefined}
        actions={
          <>
            <Badge tone="gray">Level {role.level}</Badge>
            {manage && !role.isSystem && <DeleteButton action={deleteRole} id={role.id} confirm="Delete this role?" />}
          </>
        }
      />
      {isSuper && <p className="mb-4 rounded-xl bg-purple-50 p-3 text-sm text-purple-900">Super Admin always has full system and permission control. This cannot be changed.</p>}
      <div className="grid gap-6 2xl:grid-cols-4">
        <div className="2xl:col-span-3">
          <ActionForm action={saveRolePermissions} className="space-y-4">
            <input type="hidden" name="roleId" value={role.id} />
            <PermissionMatrix modules={MODULES} actionLabels={ACTION_LABELS} granted={granted} readOnly={!manage || isSuper} />
            {manage && !isSuper && (
              <div className="sticky bottom-20 z-10 flex justify-end lg:bottom-4">
                <SubmitButton icon="save" className="shadow-lift">
                  Save permissions
                </SubmitButton>
              </div>
            )}
          </ActionForm>
        </div>
        <div className="space-y-6">
          {manage && !isSuper && (
            <Card title="Role details">
              <ActionForm action={saveRole} className="space-y-3">
                <input type="hidden" name="id" value={role.id} />
                <Field label="Name" name="name">
                  <Input name="name" defaultValue={role.name} required />
                </Field>
                <Field label="Level" name="level">
                  <Input name="level" type="number" min={1} max={99} defaultValue={role.level} />
                </Field>
                <Field label="Description" name="description">
                  <Textarea name="description" rows={2} defaultValue={role.description ?? ""} />
                </Field>
                <SubmitButton>Save details</SubmitButton>
              </ActionForm>
            </Card>
          )}
          <Card title={`Users with this role (${role.users.length})`}>
            <ul className="space-y-2 text-sm">
              {role.users.map((u) => (
                <li key={u.id}>
                  <Link href={`/admin/users/${u.id}/`} className="font-medium text-brand-700 hover:underline">
                    {u.name}
                  </Link>{" "}
                  <span className="text-xs text-muted">{u.email}</span> {!u.isActive && <Badge tone="red">Inactive</Badge>}
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Recent changes">
            <ul className="space-y-2 text-xs">
              {recent.length === 0 && <li className="text-muted">No changes recorded.</li>}
              {recent.map((a) => (
                <li key={a.id}>
                  <span className="font-semibold">{a.user?.name ?? "System"}</span> · {a.summary}
                  <span className="block text-muted">{a.createdAt.toLocaleString("en-GB", { timeZone: "Europe/London" })}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
