import type { Metadata } from "next";
import Link from "next/link";
import type { ListProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Card, EmptyState, FilterBar, LinkBtn, PageHeader, SearchInput, Select, Table, Td, sp1, type Tone } from "@/components/admin/ui";
import { ActionButton, DeleteButton } from "@/components/admin/client";
import { Icon } from "@/components/ui/Icon";
import { fmtDate, pageSlugToPath } from "@/lib/utils";
import { scoreTone, seoScore } from "@/components/admin/cms/seo-score";
import { sectionsInfo } from "@/components/admin/cms/section-info";
import type { Section } from "@/lib/sections";
import { deletePage, duplicatePage } from "./actions";

export const metadata: Metadata = { title: "Pages" };
const TONE: Record<string, Tone> = { PUBLISHED: "green", DRAFT: "amber", ARCHIVED: "gray" };

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("pages.view");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const status = sp1(sp, "status");
  const [rows, seo] = await Promise.all([
    db.page.findMany({
      where: { ...(q ? { OR: [{ title: { contains: q } }, { slug: { contains: q } }] } : {}), ...(status ? { status: status as "DRAFT" | "PUBLISHED" | "ARCHIVED" } : {}) },
      orderBy: [{ slug: "asc" }],
    }),
    db.seoMeta.findMany(),
  ]);
  const seoBy = new Map(seo.map((s) => [s.path, s]));
  return (
    <>
      <PageHeader title="Pages" icon="web" description="Every website page is built from sections you can edit, reorder and hide." actions={can(user, "pages.create") && <LinkBtn href="/admin/pages/new/" icon="add">New page</LinkBtn>} />
      <FilterBar action="/admin/pages/">
        <SearchInput defaultValue={q} placeholder="Search title or URL…" />
        <Select name="status" defaultValue={status} aria-label="Status" className="sm:w-40">
          <option value="">Any status</option>
          <option value="PUBLISHED">Published</option>
          <option value="DRAFT">Draft</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
      </FilterBar>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon="web" title="No pages found" />
        ) : (
          <Table head={["Page", "Sections", "SEO", "Updated", "Status", ""]}>
            {rows.map((r) => {
              const path = pageSlugToPath(r.slug);
              const s = seoBy.get(path);
              const secs = (Array.isArray(r.sections) ? r.sections : []) as unknown as Section[];
              const info = sectionsInfo(secs);
              const { score } = seoScore({ path, title: s?.title || r.title, description: s?.description, focusKeyword: s?.focusKeyword, canonical: s?.canonical, robotsIndex: s?.robotsIndex ?? true, ogImage: s?.ogImage, ogImageAlt: s?.ogImageAlt, schemaType: s?.schemaType, h1: info.h1 ?? "", images: info.images });
              return (
                <tr key={r.id} className="hover:bg-gray-50/60">
                  <Td>
                    <Link href={`/admin/pages/${r.id}/`} className="font-semibold hover:text-brand-700">
                      {r.slug === "" && <Icon name="home" className="mr-1 text-brand-600" />}
                      {r.title}
                    </Link>
                    <p className="font-mono text-xs text-muted">{path}</p>
                  </Td>
                  <Td className="text-sm">{secs.length}</Td>
                  <Td><Badge tone={scoreTone(score)}>{score}</Badge></Td>
                  <Td className="whitespace-nowrap text-sm text-muted">{fmtDate(r.updatedAt)}</Td>
                  <Td><Badge tone={TONE[r.status]}>{r.status.toLowerCase()}</Badge></Td>
                  <Td>
                    <div className="flex justify-end gap-0.5">
                      <a href={path} target="_blank" rel="noreferrer" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100" aria-label="View"><Icon name="open_in_new" /></a>
                      {can(user, "pages.create") && <ActionButton action={duplicatePage} fields={{ id: r.id }} icon="content_copy" variant="ghost" title="Duplicate" />}
                      <Link href={`/admin/pages/${r.id}/`} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100" aria-label="Edit"><Icon name="edit" /></Link>
                      {can(user, "pages.delete") && r.slug !== "" && <DeleteButton action={deletePage} id={r.id} confirm="Delete this page? Its URL will return 404." />}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </>
  );
}
