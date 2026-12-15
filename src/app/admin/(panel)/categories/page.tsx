import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, LinkBtn, PageHeader, Table, Td } from "@/components/admin/ui";
import { RowActions } from "@/components/admin/cms/RowActions";
import { deleteCategory, moveCategory } from "./actions";

export const metadata: Metadata = { title: "Blog categories" };

export default async function Page() {
  const user = await requireUser("categories.view");
  const rows = await db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }], include: { _count: { select: { posts: true } } } });
  return (
    <>
      <PageHeader title="Blog categories" icon="category" actions={can(user, "categories.create") && <LinkBtn href="/admin/categories/new/" icon="add">Add category</LinkBtn>} />
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="category" title="No categories" />
        ) : (
          <Table head={["Name", "URL", "Posts", ""]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td>
                  <Link href={`/admin/categories/${r.id}/`} className="font-semibold hover:text-brand-700">{r.name}</Link>
                  {r.description && <p className="line-clamp-1 text-xs text-muted">{r.description}</p>}
                </Td>
                <Td className="text-xs text-muted">/category/{r.slug}/</Td>
                <Td><Badge tone="blue">{r._count.posts}</Badge></Td>
                <Td>
                  <RowActions id={r.id} editHref={`/admin/categories/${r.id}/`} viewHref={`/category/${r.slug}/`} move={can(user, "categories.edit") ? moveCategory : undefined} remove={can(user, "categories.delete") ? deleteCategory : undefined} />
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
