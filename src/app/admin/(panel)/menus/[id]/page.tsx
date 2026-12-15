import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { IdProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, Field, Input, PageHeader, Select, Toggle, sp1 } from "@/components/admin/ui";
import { ActionForm } from "@/components/admin/client";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { saveMenuItem } from "../actions";
import { MENUS } from "../constants";
import { IconPicker } from "@/components/admin/cms/IconPicker";

export const metadata: Metadata = { title: "Menu item" };

export default async function Page({ params, searchParams }: IdProps) {
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === "new";
  const user = await requireUser(isNew ? "menus.create" : "menus.view");
  const r = isNew ? null : await db.menuItem.findUnique({ where: { id: Number(id) } });
  if (!isNew && !r) notFound();
  const menu = r?.menu ?? ((MENUS as readonly string[]).includes(sp1(sp, "menu")) ? sp1(sp, "menu") : "header");
  const parents = await db.menuItem.findMany({ where: { menu, parentId: null, NOT: r ? { id: r.id } : undefined }, orderBy: { sortOrder: "asc" } });
  return (
    <ActionForm action={saveMenuItem}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <PageHeader title={isNew ? "New menu item" : r!.label} back={`/admin/menus/?menu=${menu}`} />
      <Card className="max-w-3xl">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Menu" name="menu">
            <Select name="menu" defaultValue={menu}>
              {MENUS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </Select>
          </Field>
          <Field label="Parent (dropdown)" name="parentId" hint="Header menu only">
            <Select name="parentId" defaultValue={r?.parentId ? String(r.parentId) : sp1(sp, "parent")}>
              <option value="">— top level —</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Label" name="label" required>
            <Input name="label" defaultValue={r?.label} required />
          </Field>
          <Field label="Link" name="href" required hint="/about/ · tel:+44… · https://…">
            <Input name="href" defaultValue={r?.href} required />
          </Field>
          <Field label="Subtitle" name="subtitle" hint="Small line under dropdown items, e.g. London, UK" className="sm:col-span-2">
            <Input name="subtitle" defaultValue={r?.subtitle ?? ""} />
          </Field>
          <div className="sm:col-span-2">
            <IconPicker name="icon" defaultValue={r?.icon ?? ""} />
          </div>
          <Toggle name="isActive" label="Active" defaultChecked={r?.isActive ?? true} />
          <Toggle name="newTab" label="Open in new tab" defaultChecked={r?.newTab ?? false} />
          <Toggle name="highlight" label="Highlight" hint="Button style / centre action on mobile bar" defaultChecked={r?.highlight ?? false} />
        </div>
      </Card>
      <FormFooter cancelHref={`/admin/menus/?menu=${menu}`} canSave={can(user, isNew ? "menus.create" : "menus.edit")} />
    </ActionForm>
  );
}
