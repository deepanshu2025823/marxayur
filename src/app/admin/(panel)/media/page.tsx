import type { Metadata } from "next";
import type { ListProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, EmptyState, FilterBar, PageHeader, Pagination, SearchInput, Select, parsePage, sp1 } from "@/components/admin/ui";
import { BulkUpload } from "@/components/admin/cms/BulkUpload";
import { MediaCard } from "@/components/admin/cms/MediaCard";
import { deleteMedia, updateMedia } from "./actions";

export const metadata: Metadata = { title: "Media library" };

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("media.view");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const folder = sp1(sp, "folder");
  const { page, take, skip } = parsePage(sp, 48);
  const where = { ...(q ? { OR: [{ filename: { contains: q } }, { alt: { contains: q } }] } : {}), ...(folder ? { folder } : {}) };
  const [rows, total, folders] = await Promise.all([
    db.media.findMany({ where, orderBy: { createdAt: "desc" }, take, skip }),
    db.media.count({ where }),
    db.media.groupBy({ by: ["folder"], _count: true }),
  ]);
  return (
    <>
      <PageHeader title="Media library" icon="perm_media" description={`${total} file(s). Images are optimised automatically when displayed.`} actions={can(user, "media.create") && <BulkUpload folder={folder || "general"} />} />
      <FilterBar action="/admin/media/">
        <SearchInput defaultValue={q} placeholder="Search filename or alt…" />
        <Select name="folder" defaultValue={folder} aria-label="Folder" className="sm:w-44">
          <option value="">All folders</option>
          {folders.map((f) => (
            <option key={f.folder ?? "none"} value={f.folder ?? ""}>{f.folder ?? "(none)"} ({f._count})</option>
          ))}
        </Select>
      </FilterBar>
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon="perm_media" title="No files" text="Uploaded images appear here." />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {rows.map((m) => (
            <MediaCard key={m.id} m={m} update={can(user, "media.create") ? updateMedia : undefined} remove={can(user, "media.delete") ? deleteMedia : undefined} />
          ))}
        </div>
      )}
      <div className="mt-4 rounded-2xl border border-line bg-white">
        <Pagination page={page} pages={Math.ceil(total / take)} baseHref="/admin/media/" params={{ q, folder }} />
      </div>
    </>
  );
}
