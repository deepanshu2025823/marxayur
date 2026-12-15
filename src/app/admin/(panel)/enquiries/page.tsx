import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import type { ListProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, FilterBar, LinkBtn, PageHeader, Pagination, SearchInput, Select, Table, Td, parsePage, sp1, type Tone } from "@/components/admin/ui";
import { DeleteButton } from "@/components/admin/client";
import { fmtDate } from "@/lib/utils";
import { deleteEnquiry } from "./actions";

export const metadata: Metadata = { title: "Enquiries" };
const TONE: Record<string, Tone> = { NEW: "amber", READ: "blue", REPLIED: "green", CLOSED: "gray" };

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("enquiries.view");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const status = sp1(sp, "status");
  const { page, take, skip } = parsePage(sp, 25);
  const where: Prisma.EnquiryWhereInput = {
    ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }, { phone: { contains: q } }, { subject: { contains: q } }] } : {}),
    ...(status ? { status } : {}),
  };
  const [rows, total, newCount] = await Promise.all([
    db.enquiry.findMany({ where, orderBy: { createdAt: "desc" }, take, skip }),
    db.enquiry.count({ where }),
    db.enquiry.count({ where: { status: "NEW" } }),
  ]);
  const exportHref = `/admin/enquiries/export/?${new URLSearchParams({ ...(q && { q }), ...(status && { status }) })}`;
  return (
    <>
      <PageHeader title="Enquiries" icon="mail" description={`${newCount} new message(s) from the contact form.`} actions={can(user, "enquiries.export") && <LinkBtn href={exportHref} variant="secondary" icon="download" prefetch={false}>Export CSV</LinkBtn>} />
      <FilterBar action="/admin/enquiries/">
        <SearchInput defaultValue={q} placeholder="Search name, email, phone…" />
        <Select name="status" defaultValue={status} aria-label="Status" className="sm:w-44">
          <option value="">All statuses</option>
          {["NEW", "READ", "REPLIED", "CLOSED"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="mail" title="No enquiries" />
        ) : (
          <Table head={["From", "Subject", "Received", "Status", ""]}>
            {rows.map((r) => (
              <tr key={r.id} className={r.status === "NEW" ? "bg-amber-50/40" : ""}>
                <Td>
                  <Link href={`/admin/enquiries/${r.id}/`} className="font-semibold hover:text-brand-700">{r.name}</Link>
                  <p className="text-xs text-muted">{[r.email, r.phone].filter(Boolean).join(" · ")}</p>
                </Td>
                <Td className="max-w-sm">
                  <p className="truncate font-medium">{r.subject || "—"}</p>
                  <p className="truncate text-xs text-muted">{r.message}</p>
                </Td>
                <Td className="whitespace-nowrap text-sm">{fmtDate(r.createdAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</Td>
                <Td><Badge tone={TONE[r.status] ?? "gray"}>{r.status}</Badge></Td>
                <Td className="text-right">{can(user, "enquiries.delete") && <DeleteButton action={deleteEnquiry} id={r.id} />}</Td>
              </tr>
            ))}
          </Table>
        )}
        <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/enquiries/" params={{ q, status }} />
      </Card>
    </>
  );
}
