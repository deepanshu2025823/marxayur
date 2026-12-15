import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import type { ListProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, FilterBar, LinkBtn, PageHeader, Pagination, SearchInput, Select, Table, Td, parsePage, sp1, type Tone } from "@/components/admin/ui";
import { ActionButton, DeleteButton } from "@/components/admin/client";
import { Icon } from "@/components/ui/Icon";
import { fmtDate } from "@/lib/utils";
import { deletePost, duplicatePost } from "./actions";

export const metadata: Metadata = { title: "Blog posts" };
const TONE: Record<string, Tone> = { PUBLISHED: "green", DRAFT: "amber", ARCHIVED: "gray" };

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("posts.view");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const status = sp1(sp, "status");
  const cat = sp1(sp, "category");
  const { page, take, skip } = parsePage(sp, 20);
  const where: Prisma.PostWhereInput = {
    ...(q ? { OR: [{ title: { contains: q } }, { slug: { contains: q } }] } : {}),
    ...(status ? { status: status as "DRAFT" | "PUBLISHED" | "ARCHIVED" } : {}),
    ...(cat ? { categoryId: Number(cat) } : {}),
  };
  const [rows, total, cats] = await Promise.all([
    db.post.findMany({ where, orderBy: { publishedAt: "desc" }, take, skip, select: { id: true, title: true, slug: true, status: true, publishedAt: true, coverImage: true, isFeatured: true, category: { select: { name: true } } } }),
    db.post.count({ where }),
    db.category.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title="Blog posts" icon="article" description={`${total} post(s)`} actions={can(user, "posts.create") && <LinkBtn href="/admin/posts/new/" icon="add">New post</LinkBtn>} />
      <FilterBar action="/admin/posts/">
        <SearchInput defaultValue={q} placeholder="Search title or slug…" />
        <Select name="status" defaultValue={status} aria-label="Status" className="sm:w-40">
          <option value="">Any status</option>
          <option value="PUBLISHED">Published</option>
          <option value="DRAFT">Draft</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
        <Select name="category" defaultValue={cat} aria-label="Category" className="sm:w-48">
          <option value="">All categories</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="article" title="No posts found" />
        ) : (
          <Table head={["Post", "Category", "Published", "Status", ""]}>
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50/60">
                <Td>
                  <div className="flex items-center gap-3">
                    {r.coverImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.coverImage} alt="" className="h-11 w-16 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <span className="h-11 w-16 shrink-0 rounded-lg bg-gray-100" />
                    )}
                    <div className="min-w-0">
                      <Link href={`/admin/posts/${r.id}/`} className="line-clamp-1 font-semibold hover:text-brand-700">
                        {r.isFeatured && <Icon name="star" className="mr-1 text-gold-500" />}
                        {r.title}
                      </Link>
                      <p className="truncate font-mono text-xs text-muted">/{r.slug}/</p>
                    </div>
                  </div>
                </Td>
                <Td className="text-sm">{r.category?.name ?? "—"}</Td>
                <Td className="whitespace-nowrap text-sm">{fmtDate(r.publishedAt)}</Td>
                <Td><Badge tone={TONE[r.status]}>{r.status.toLowerCase()}</Badge></Td>
                <Td>
                  <div className="flex justify-end gap-0.5">
                    <a href={`/${r.slug}/`} target="_blank" rel="noreferrer" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100" aria-label="View"><Icon name="open_in_new" /></a>
                    {can(user, "posts.create") && <ActionButton action={duplicatePost} fields={{ id: r.id }} icon="content_copy" variant="ghost" title="Duplicate" />}
                    <Link href={`/admin/posts/${r.id}/`} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100" aria-label="Edit"><Icon name="edit" /></Link>
                    {can(user, "posts.delete") && <DeleteButton action={deletePost} id={r.id} />}
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
        <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/posts/" params={{ q, status, category: cat }} />
      </Card>
    </>
  );
}
