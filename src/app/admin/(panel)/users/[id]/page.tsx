import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { ACTION_LABELS, MODULES } from "@/lib/permissions";
import { assignableRoles } from "@/lib/rbac-admin";
import { Badge, Card, Field, Input, inputCls, PageHeader, Toggle } from "@/components/admin/ui";
import { ActionButton, ActionForm, DeleteButton, SubmitButton } from "@/components/admin/client";
import { OverrideMatrix } from "@/components/booking/PermissionMatrix";
import { saveUserOverrides } from "../../roles/actions";
import { deleteUser, forceLogout, resetTwoFactor, saveUser } from "../actions";

export const metadata: Metadata = { title: "User" };

export default async function UserDetail({ params }: PageProps<"/admin/users/[id]">) {
  const { id: raw } = await params;
  const isNew = raw === "new";
  const actor = await requireUser(isNew ? "users.create" : "users.view");
  const u = isNew
    ? null
    : await db.user.findUnique({ where: { id: Number(raw) || 0 }, include: { role: { include: { permissions: { include: { permission: true } } } }, permissions: { include: { permission: true } }, teamMember: true } });
  if (!isNew && !u) notFound();
  const self = u?.id === actor.id;
  const manageable = isNew || self || actor.isSuperAdmin || (u!.role.level < actor.roleLevel && u!.role.key !== "SUPER_ADMIN");
  const editable = manageable && can(actor, isNew ? "users.create" : "users.edit");
  const [roles, locations, team] = await Promise.all([
    assignableRoles(actor),
    db.location.findMany({ select: { id: true, name: true }, orderBy: { sortOrder: "asc" } }),
    db.teamMember.findMany({ where: { OR: [{ userId: null }, ...(u ? [{ userId: u.id }] : [])] }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } }),
  ]);
  const roleOptions = u && !roles.some((r) => r.id === u.roleId) ? [u.role, ...roles] : roles;
  const recent = u ? await db.auditLog.findMany({ where: { OR: [{ userId: u.id }, { entity: "user", entityId: String(u.id) }] }, orderBy: { createdAt: "desc" }, take: 10 }) : [];

  return (
    <>
      <PageHeader
        back="/admin/users/"
        title={isNew ? "Add user" : u!.name}
        description={u ? `${u.email} · ${u.role.name}` : "Each person gets an individual login."}
        actions={
          u &&
          editable &&
          !self && (
            <>
              <ActionButton action={forceLogout} fields={{ id: u.id }} icon="logout" confirm="Sign this user out of all devices?">
                Sign out everywhere
              </ActionButton>
              <ActionButton action={resetTwoFactor} fields={{ id: u.id }} icon="phonelink_lock" confirm={`Reset two-factor sign-in for ${u.name}? Use this if they lost or changed their phone. They will scan a new QR code at their next sign-in.`}>
                Reset 2FA{u.totpEnabledAt ? "" : " (not set up yet)"}
              </ActionButton>
              {can(actor, "users.delete") && <DeleteButton action={deleteUser} id={u.id} confirm={`Delete ${u.name}? Their assigned bookings will become unassigned.`} />}
            </>
          )
        }
      />
      {!manageable && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">This user is at or above your access level — view only.</p>}
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Account" className="xl:col-span-1">
          <ActionForm action={saveUser}>
            <>
              <fieldset disabled={!editable} className="space-y-4">
                {u && <input type="hidden" name="id" value={u.id} />}
                <Field label="Full name" name="name" required>
                  <Input name="name" defaultValue={u?.name} required />
                </Field>
                <Field label="Email (login)" name="email" required>
                  <Input name="email" type="email" defaultValue={u?.email} required autoComplete="off" />
                </Field>
                <Field label="Phone" name="phone">
                  <Input name="phone" type="tel" defaultValue={u?.phone ?? ""} />
                </Field>
                <Field label="Role" name="roleId" required hint={self ? "You cannot change your own role." : "You can only assign roles below your own level."}>
                  <select name="roleId" id="roleId" defaultValue={u?.roleId ?? roles.find((r) => r.key === "RECEPTIONIST")?.id} disabled={self} className={inputCls}>
                    {roleOptions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  {self && <input type="hidden" name="roleId" value={u!.roleId} />}
                </Field>
                <Field label="Clinic" name="locationId">
                  <select name="locationId" id="locationId" defaultValue={u?.locationId ?? ""} className={inputCls}>
                    <option value="">All / none</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Linked team profile" name="teamMemberId" hint="Links a doctor login to their public Our Team profile.">
                  <select name="teamMemberId" id="teamMemberId" defaultValue={u?.teamMember?.id ?? ""} className={inputCls}>
                    <option value="">None</option>
                    {team.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} — {t.role}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={isNew ? "Password" : "New password"} name="password" required={isNew} hint={isNew ? "Min 8 characters" : "Leave empty to keep the current password. Setting one signs the user out."}>
                  <Input name="password" type="password" minLength={8} required={isNew} autoComplete="new-password" />
                </Field>
                {!self && <Toggle name="isActive" label="Active" hint="Inactive users cannot sign in" defaultChecked={u?.isActive ?? true} />}
                {self && <input type="hidden" name="isActive" value="on" />}
                {editable && <SubmitButton>{isNew ? "Create user" : "Save user"}</SubmitButton>}
              </fieldset>
            </>
          </ActionForm>
        </Card>
        {u && (
          <div className="space-y-6 xl:col-span-2">
            {u.role.key !== "SUPER_ADMIN" && (can(actor, "permissions.manage") || can(actor, "roles.view")) && (
              <Card title="Individual permission overrides" actions={<Badge tone="gray">Base role: {u.role.name}</Badge>}>
                <p className="mb-3 text-sm text-muted">Grant or revoke specific permissions for this user only. Revokes always beat the role.</p>
                <ActionForm action={saveUserOverrides} className="space-y-4">
                  <input type="hidden" name="userId" value={u.id} />
                  <OverrideMatrix
                    modules={MODULES}
                    actionLabels={ACTION_LABELS}
                    rolePerms={u.role.permissions.map((p) => p.permission.key)}
                    overrides={Object.fromEntries(u.permissions.map((p) => [p.permission.key, p.allow ? "allow" : "deny"]))}
                    readOnly={!can(actor, "permissions.manage")}
                  />
                  {can(actor, "permissions.manage") && <SubmitButton icon="shield">Save overrides</SubmitButton>}
                </ActionForm>
              </Card>
            )}
            <Card title="Recent activity">
              <ul className="space-y-2 text-xs">
                {recent.length === 0 && <li className="text-muted">No activity.</li>}
                {recent.map((a) => (
                  <li key={a.id} className="flex justify-between gap-3">
                    <span>
                      <span className="font-semibold">{a.action}</span> · {a.summary}
                    </span>
                    <span className="shrink-0 text-muted">{a.createdAt.toLocaleString("en-GB", { timeZone: "Europe/London" })}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
