import type { Metadata } from "next";
import Link from "next/link";
import { SafeImg } from "@/components/admin/SafeImg";
import type { ListProps } from "@/components/admin/cms/types";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Card, EmptyState, PageHeader, sp1 } from "@/components/admin/ui";
import { RowActions } from "@/components/admin/cms/RowActions";
import { BulkUpload } from "@/components/admin/cms/BulkUpload";
import { cn } from "@/lib/utils";
import { addGalleryImages, deleteGalleryImage, moveGalleryImage, toggleGalleryImage } from "./actions";

export const metadata: Metadata = { title: "Gallery" };

export default async function Page({ searchParams }: ListProps) {
  const user = await requireUser("gallery.view");
  const sp = await searchParams;
  const cat = sp1(sp, "category");
  const [rows, cats] = await Promise.all([
    db.galleryImage.findMany({ where: cat ? { category: cat } : {}, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    db.galleryImage.groupBy({ by: ["category"], _count: true }),
  ]);
  const categories = Array.from(new Set(["Our Centre", "Treatments", ...cats.map((c) => c.category)]));
  const edit = can(user, "gallery.edit");
  return (
    <>
      <PageHeader title="Gallery" icon="photo_library" description="Photos shown on the Gallery page, grouped by category filter." actions={can(user, "gallery.create") && <BulkUpload folder="gallery" categories={categories} action={addGalleryImages} />} />
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
        {[{ category: "", _count: rows.length }, ...cats].map((c) => (
          <Link key={c.category || "all"} href={c.category ? `/admin/gallery/?category=${encodeURIComponent(c.category)}` : "/admin/gallery/"} className={cn("shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold", cat === c.category ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-muted hover:text-ink")}>
            {c.category || "All"}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon="photo_library" title="No images yet" text="Upload photos of your centres and treatments." />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {rows.map((r) => (
            <figure key={r.id} className={cn("overflow-hidden rounded-2xl border border-line bg-white", !r.isActive && "opacity-60")}>
              <Link href={`/admin/gallery/${r.id}/`} className="block aspect-square bg-gray-100">
                <SafeImg src={r.url} alt={r.alt ?? ""} className="size-full object-cover" />
              </Link>
              <figcaption className="space-y-1 p-2">
                <p className="truncate text-xs font-semibold">{r.category}</p>
                <p className={cn("truncate text-xs", r.alt ? "text-muted" : "text-amber-700")}>{r.alt || "Missing alt text"}</p>
                <RowActions id={r.id} editHref={`/admin/gallery/${r.id}/`} move={edit && !cat ? moveGalleryImage : undefined} toggle={edit ? toggleGalleryImage : undefined} active={r.isActive} remove={can(user, "gallery.delete") ? deleteGalleryImage : undefined} />
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </>
  );
}
