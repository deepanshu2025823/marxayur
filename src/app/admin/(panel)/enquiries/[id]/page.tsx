import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { IdProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, PageHeader } from "@/components/admin/ui";
import { ActionButton, DeleteButton } from "@/components/admin/client";
import { Icon } from "@/components/ui/Icon";
import { fmtDate, telHref, waHref } from "@/lib/utils";
import { deleteEnquiry, setEnquiryStatus } from "../actions";

export const metadata: Metadata = { title: "Enquiry" };

export default async function Page({ params }: IdProps) {
  const { id } = await params;
  const user = await requireUser("enquiries.view");
  let r = await db.enquiry.findUnique({ where: { id: Number(id) } });
  if (!r) notFound();
  if (r.status === "NEW" && can(user, "enquiries.edit")) r = await db.enquiry.update({ where: { id: r.id }, data: { status: "READ" } });
  const edit = can(user, "enquiries.edit");
  return (
    <>
      <PageHeader
        title={r.subject || `Message from ${r.name}`}
        back="/admin/enquiries/"
        actions={
          <>
            <Badge tone="blue">{r.status}</Badge>
            {edit &&
              (["REPLIED", "CLOSED"] as const).filter((s) => s !== r!.status).map((s) => (
                <ActionButton key={s} action={setEnquiryStatus} fields={{ id: r!.id, status: s }} icon={s === "REPLIED" ? "mark_email_read" : "task_alt"}>
                  Mark {s.toLowerCase()}
                </ActionButton>
              ))}
            {can(user, "enquiries.delete") && <DeleteButton action={deleteEnquiry} id={r.id} />}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Message">
          <p className="whitespace-pre-wrap leading-relaxed">{r.message}</p>
        </Card>
        <Card title="Contact">
          <dl className="space-y-3 text-sm">
            <div><dt className="text-xs text-muted">Name</dt><dd className="font-semibold">{r.name}</dd></div>
            {r.email && <div><dt className="text-xs text-muted">Email</dt><dd><a className="text-brand-700 hover:underline" href={`mailto:${r.email}?subject=${encodeURIComponent("Re: " + (r.subject || "Your enquiry"))}`}>{r.email}</a></dd></div>}
            {r.phone && (
              <div>
                <dt className="text-xs text-muted">Phone</dt>
                <dd className="flex items-center gap-3">
                  <a className="text-brand-700 hover:underline" href={telHref(r.phone)}>{r.phone}</a>
                  <a href={waHref(r.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#1faa53]"><Icon name="chat" /> WhatsApp</a>
                </dd>
              </div>
            )}
            <div><dt className="text-xs text-muted">Received</dt><dd>{fmtDate(r.createdAt, { dateStyle: "medium", timeStyle: "short" })}</dd></div>
            {r.source && <div><dt className="text-xs text-muted">Source</dt><dd>{r.source}</dd></div>}
          </dl>
        </Card>
      </div>
    </>
  );
}
