"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { inputCls } from "../ui";
import { ActionForm, DeleteButton, SubmitButton, toast, type ActionState } from "../client";

type A = (p: ActionState, fd: FormData) => Promise<ActionState>;
type M = { id: number; url: string; filename: string; alt: string | null; title: string | null; mime: string | null; size: number | null };

export function MediaCard({ m, update, remove }: { m: M; update?: A; remove?: A }) {
  const [open, setOpen] = useState(false);
  const isImg = (m.mime ?? "").startsWith("image/") || /\.(png|jpe?g|webp|avif|gif|svg)$/i.test(m.url);
  return (
    <figure className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="relative aspect-square bg-gray-100">
        {isImg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.url} alt={m.alt ?? ""} loading="lazy" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center text-muted">
            <Icon name="description" className="text-5xl" />
          </div>
        )}
      </div>
      <figcaption className="space-y-1 p-2.5">
        <p className="truncate text-xs font-semibold" title={m.filename}>{m.filename}</p>
        <p className="text-[11px] text-muted">{m.size ? `${Math.round(m.size / 1024)} KB` : ""} {m.alt ? "" : "· no alt"}</p>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="Copy URL"
            aria-label="Copy URL"
            onClick={async () => {
              await navigator.clipboard.writeText(m.url.startsWith("http") ? m.url : location.origin + m.url);
              toast("URL copied");
            }}
            className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100 hover:text-ink"
          >
            <Icon name="link" />
          </button>
          {update && (
            <button type="button" title="Edit details" aria-label="Edit details" onClick={() => setOpen((o) => !o)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100 hover:text-ink">
              <Icon name="edit" />
            </button>
          )}
          <a href={m.url} target="_blank" rel="noreferrer" title="Open" aria-label="Open" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100 hover:text-ink">
            <Icon name="open_in_new" />
          </a>
          {remove && <DeleteButton action={remove} id={m.id} confirm="Delete this file? Pages using it will show a broken image." />}
        </div>
        {open && update && (
          <ActionForm action={update} onSuccess={() => setOpen(false)} className="space-y-2 pt-1">
            <input type="hidden" name="id" value={m.id} />
            <input name="alt" defaultValue={m.alt ?? ""} placeholder="Alt text" className={inputCls} aria-label="Alt text" />
            <input name="title" defaultValue={m.title ?? ""} placeholder="Title" className={inputCls} aria-label="Title" />
            <SubmitButton className="w-full">Save</SubmitButton>
          </ActionForm>
        )}
      </figcaption>
    </figure>
  );
}
