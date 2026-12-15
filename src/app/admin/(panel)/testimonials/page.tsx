import type { Metadata } from "next";
import Link from "next/link";
import { SafeImg } from "@/components/admin/SafeImg";
import type { ListProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, FilterBar, LinkBtn, PageHeader, Pagination, SearchInput, Table, Td, parsePage, sp1 } from "@/components/admin/ui";
import { RowActions } from "@/components/admin/cms/RowActions";
import { Icon } from "@/components/ui/Icon";
import { deleteTestimonial, moveTestimonial, toggleTestimonial } from "./actions";

export const metadata: Metadata = { title: "Testimonials" };

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("testimonials.view");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const { page, take, skip } = parsePage(sp, 25);
  const where = q ? { OR: [{ name: { contains: q } }, { text: { contains: q } }] } : {};
  const [rows, total] = await Promise.all([db.testimonial.findMany({ where, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], take, skip }), db.testimonial.count({ where })]);
  const edit = can(user, "testimonials.edit");
  return (
    <>
      <PageHeader title="Testimonials" icon="reviews" description="Client reviews shown in the testimonials sections." actions={can(user, "testimonials.create") && <LinkBtn href="/admin/testimonials/new/" icon="add">Add testimonial</LinkBtn>} />
      <FilterBar action="/admin/testimonials/">
        <SearchInput defaultValue={q} placeholder="Search name or text…" />
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="reviews" title="No testimonials" />
        ) : (
          <Table head={["Client", "Review", "Rating", "Status", ""]}>
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50/60">
                <Td>
                  <div className="flex items-center gap-3">
                    {r.avatar ? (
                      <SafeImg
                        src={r.avatar}
                        className="size-10 shrink-0 rounded-full object-cover ring-1 ring-line"
                        fallback={<span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">{r.name[0]?.toUpperCase()}</span>}
                      />
                    ) : (
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">{r.name[0]?.toUpperCase()}</span>
                    )}
                    <div>
                      <Link href={`/admin/testimonials/${r.id}/`} className="font-semibold hover:text-brand-700">{r.name}</Link>
                      <p className="text-xs text-muted">{r.source} · {r.dateLabel}</p>
                    </div>
                  </div>
                </Td>
                <Td className="max-w-md">
                  <p className="line-clamp-2 text-muted">{r.text}</p>
                </Td>
                <Td className="whitespace-nowrap text-gold-500">
                  {Array.from({ length: r.rating }).map((_, i) => (
                    <Icon key={i} name="star" className="text-base" />
                  ))}
                </Td>
                <Td>{r.isActive ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>}</Td>
                <Td>
                  <RowActions id={r.id} editHref={`/admin/testimonials/${r.id}/`} move={edit && !q ? moveTestimonial : undefined} toggle={edit ? toggleTestimonial : undefined} active={r.isActive} remove={can(user, "testimonials.delete") ? deleteTestimonial : undefined} />
                </Td>
              </tr>
            ))}
          </Table>
        )}
        <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/testimonials/" params={{ q }} />
      </Card>
    </>
  );
}
