"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

type Img = { id: number; url: string; alt: string; category: string };

export function GalleryGrid({ images, showFilters }: { images: Img[]; showFilters: boolean }) {
  const cats = useMemo(() => ["All", ...Array.from(new Set(images.map((i) => i.category)))], [images]);
  const [cat, setCat] = useState("All");
  const [open, setOpen] = useState<number | null>(null);
  const list = cat === "All" ? images : images.filter((i) => i.category === cat);
  const move = useCallback((d: number) => setOpen((o) => (o === null ? o : (o + d + list.length) % list.length)), [list.length]);
  useEffect(() => {
    if (open === null) return;
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", f);
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", f);
      document.documentElement.style.overflow = "";
    };
  }, [open, move]);

  return (
    <>
      {showFilters && cats.length > 2 && (
        <div className="mb-8 flex flex-wrap justify-center gap-2" role="tablist" aria-label="Gallery categories">
          {cats.map((c) => (
            <button
              key={c}
              role="tab"
              aria-selected={cat === c}
              onClick={() => setCat(c)}
              className={cn("min-h-10 rounded-full px-5 text-sm font-semibold ring-1 transition", cat === c ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-ink ring-line hover:ring-brand-300")}
            >
              {c}
            </button>
          ))}
        </div>
      )}
      <ul className="columns-2 gap-3 sm:gap-4 md:columns-3 lg:columns-4">
        {list.map((img, i) => (
          <li key={img.id} className="mb-3 break-inside-avoid sm:mb-4">
            <button onClick={() => setOpen(i)} className="group relative block w-full overflow-hidden rounded-2xl bg-brand-50" aria-label={`Open image: ${img.alt}`}>
              <Image src={img.url} alt={img.alt} width={600} height={i % 3 === 0 ? 800 : 450} sizes="(min-width:1024px) 25vw, (min-width:768px) 33vw, 50vw" className="h-auto w-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" />
              <span className="absolute inset-0 grid place-items-center bg-brand-900/0 opacity-0 transition group-hover:bg-brand-900/40 group-hover:opacity-100">
                <Icon name="zoom_in" className="text-4xl text-white" />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open !== null && list[open] && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 p-4" role="dialog" aria-modal="true" aria-label="Image viewer" onClick={() => setOpen(null)}>
          <button className="absolute right-4 top-4 grid size-12 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Close" onClick={() => setOpen(null)}>
            <Icon name="close" />
          </button>
          <button className="absolute left-2 grid size-12 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:left-6" aria-label="Previous" onClick={(e) => (e.stopPropagation(), move(-1))}>
            <Icon name="chevron_left" className="text-3xl" />
          </button>
          <figure className="relative h-[80dvh] w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <Image src={list[open].url} alt={list[open].alt} fill sizes="100vw" className="object-contain" />
          </figure>
          <button className="absolute right-2 grid size-12 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:right-6" aria-label="Next" onClick={(e) => (e.stopPropagation(), move(1))}>
            <Icon name="chevron_right" className="text-3xl" />
          </button>
          <p className="absolute bottom-4 text-sm text-white/70">
            {open + 1} / {list.length}
          </p>
        </div>
      )}
    </>
  );
}
