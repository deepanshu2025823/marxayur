"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { btnVariants, inputCls } from "../ui";
import { toast, type ActionState } from "../client";
import { uploadFile } from "./inputs";

/** Multi-file uploader. Uploads each file then calls `onDone(urls)` server action (optional). */
export function BulkUpload({
  folder,
  categories,
  action,
}: {
  folder: string;
  categories?: string[];
  action?: (p: ActionState, fd: FormData) => Promise<ActionState>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [cat, setCat] = useState(categories?.[0] ?? "");
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  async function run(files: FileList) {
    const urls: string[] = [];
    let i = 0;
    for (const f of Array.from(files)) {
      setBusy(`Uploading ${++i}/${files.length}…`);
      try {
        urls.push(await uploadFile(f, folder));
      } catch (e) {
        toast(`${f.name}: ${e instanceof Error ? e.message : "failed"}`, "err");
      }
    }
    if (action && urls.length) {
      const body = new FormData();
      body.set("urls", JSON.stringify(urls));
      body.set("category", cat);
      const res = await action({}, body);
      if (res.error) toast(res.error, "err");
      else toast(res.message || "Uploaded");
    } else if (urls.length) toast(`${urls.length} file(s) uploaded`);
    setBusy(null);
    if (input.current) input.current.value = "";
    router.refresh();
  }
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      {categories && (
        <input list="gallery-cats" value={cat} onChange={(e) => setCat(e.target.value)} className={cn(inputCls, "sm:w-44")} placeholder="Category" aria-label="Category" />
      )}
      {categories && (
        <datalist id="gallery-cats">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      )}
      <label className={cn("inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold", btnVariants.primary)}>
        <Icon name={busy ? "hourglass_top" : "cloud_upload"} className={cn("text-lg", busy && "animate-spin")} />
        {busy ?? "Upload files"}
        <input ref={input} type="file" multiple accept="image/*,application/pdf" className="sr-only" disabled={!!busy} onChange={(e) => e.target.files?.length && run(e.target.files)} />
      </label>
    </div>
  );
}
