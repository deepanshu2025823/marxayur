import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { IdProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, Field, Input, PageHeader, Select, Toggle } from "@/components/admin/ui";
import { ActionForm } from "@/components/admin/client";
import { FormFooter } from "@/components/admin/cms/FormFooter";
import { saveRedirect } from "../actions";

export const metadata: Metadata = { title: "Edit redirect" };

export default async function Page({ params }: IdProps) {
  const { id } = await params;
  await requireUser("redirects.manage");
  const r = id === "new" ? null : await db.redirect.findUnique({ where: { id: Number(id) } });
  if (id !== "new" && !r) notFound();
  return (
    <ActionForm action={saveRedirect}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <input type="hidden" name="hasActive" value="1" />
      <PageHeader title={r ? "Edit redirect" : "New redirect"} back="/admin/redirects/" />
      <Card className="max-w-2xl">
        <div className="space-y-4">
          <Field label="From path" name="from" required>
            <Input name="from" defaultValue={r?.from} required />
          </Field>
          <Field label="To (path or full URL)" name="to" required>
            <Input name="to" defaultValue={r?.to} required />
          </Field>
          <Field label="Type" name="statusCode">
            <Select name="statusCode" defaultValue={String(r?.statusCode ?? 301)}>
              <option value="301">301 Permanent</option>
              <option value="302">302 Temporary</option>
              <option value="307">307 Temporary</option>
              <option value="308">308 Permanent</option>
              <option value="410">410 Gone</option>
            </Select>
          </Field>
          <Toggle name="isActive" label="Active" defaultChecked={r?.isActive ?? true} />
        </div>
      </Card>
      <FormFooter cancelHref="/admin/redirects/" />
    </ActionForm>
  );
}
