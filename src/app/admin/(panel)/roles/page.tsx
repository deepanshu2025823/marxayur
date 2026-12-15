import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import { Badge, Card, Field, Input, inputCls, PageHeader, Table, Td, Textarea } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/client";
import { ModalAction } from "@/components/booking/admin";
import { saveRole } from "./actions";

export const metadata: Metadata = { title: "Roles & Permissions" };

export default async function RolesPage() {
  const user = await requireUser(["roles.view", "permissions.manage"]);
  const roles = await db.role.findMany({ include: { _count: { select: { users: true, permissions: true } } }, orderBy: { level: "desc" } });
  const manage = can(user, "permissions.manage");
  return (
    <>
      <PageHeader
        title="Roles & Permissions"
        icon="admin_panel_settings"
        description={manage ? "Grant, restrict or revoke access per role and per user. Changes apply on the user's next request." : "Read-only view. Only a Super Admin can change permissions."}
        actions={
          manage && (
            <ModalAction label="New role" icon="add" title="Create custom role" variant="primary" action={saveRole} hidden={{}}>
              <Field label="Role name" name="name" required>
                <Input name="name" required placeholder="e.g. Clinic Manager" />
              </Field>
              <Field label="Key" name="key" required hint="UPPER_SNAKE_CASE, unique">
                <Input name="key" required placeholder="CLINIC_MANAGER" />
              </Field>
              <Field label="Access level (1–99)" name="level" hint="Users can only manage users with a lower level. Admin = 80, Receptionist = 50.">
                <Input name="level" type="number" min={1} max={99} defaultValue={40} />
              </Field>
              <Field label="Copy permissions from" name="copyFrom">
                <select name="copyFrom" id="copyFrom" className={inputCls}>
                  <option value="">Start empty</option>
                  {roles.filter((r) => r.key !== "SUPER_ADMIN").map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Description" name="description">
                <Textarea name="description" rows={2} />
              </Field>
              <SubmitButton icon="add">Create role</SubmitButton>
            </ModalAction>
          )
        }
      />
      <Card padded={false}>
        <Table head={["Role", "Level", "Users", "Permissions", "Type", ""]}>
          {roles.map((r) => (
            <tr key={r.id} className="hover:bg-gray-50">
              <Td>
                <Link href={`/admin/roles/${r.id}/`} className="font-semibold text-brand-700 hover:underline">
                  {r.name}
                </Link>
                <span className="block text-xs text-muted">{r.description}</span>
              </Td>
              <Td>{r.level}</Td>
              <Td>{r._count.users}</Td>
              <Td>{r.key === "SUPER_ADMIN" ? <Badge tone="purple">All</Badge> : `${r._count.permissions} / ${ALL_PERMISSIONS.length}`}</Td>
              <Td>{r.isSystem ? <Badge>System</Badge> : <Badge tone="blue">Custom</Badge>}</Td>
              <Td>
                <Link href={`/admin/roles/${r.id}/`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
                  {manage && r.key !== "SUPER_ADMIN" ? "Edit permissions" : "View"} <span className="mi">chevron_right</span>
                </Link>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      <p className="mt-4 flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs text-blue-900">
        <span className="mi">shield</span>
        Permissions are enforced on the server for every page, action, API and export — a disabled permission is denied even via direct URL. Doctors only ever see bookings assigned to them. Per-user overrides are set from each user&apos;s page.
      </p>
    </>
  );
}
