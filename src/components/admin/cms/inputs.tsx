"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { btnVariants, inputCls } from "../ui";
import { toast } from "../client";

export async function uploadFile(file: File, folder = "general"): Promise<string> {
  const body = new FormData();
  body.append("file", file);
  body.append("folder", folder);
  const res = await fetch("/api/admin/upload/", { method: "POST", body });
  const j = await res.json();
  if (!res.ok) throw new Error(j.error || "Upload failed");
  return j.url as string;
}

/** Controlled image URL input with upload + preview. */
export function MiniImage({ label, value, onChange, name, folder = "general" }: { label?: string; value: string; onChange: (v: string) => void; name?: string; folder?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-1.5">
      {label && <span className="block text-sm font-medium text-ink">{label}</span>}
      <div className="flex items-center gap-2">
        <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-gray-50">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className="size-full object-cover" />
          ) : (
            <Icon name="image" className="text-gray-300" />
          )}
        </div>
        <input name={name} value={value} onChange={(e) => onChange(e.target.value)} placeholder="/uploads/… or https://…" className={cn(inputCls, "py-2")} aria-label={label ?? "Image URL"} />
        <label className={cn("grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl", btnVariants.soft)} title="Upload">
          <Icon name={busy ? "hourglass_top" : "upload"} className={cn(busy && "animate-spin")} />
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setBusy(true);
              try {
                onChange(await uploadFile(f, folder));
                toast("Image uploaded");
              } catch (err) {
                toast(err instanceof Error ? err.message : "Upload failed", "err");
              } finally {
                setBusy(false);
                e.target.value = "";
              }
            }}
          />
        </label>
      </div>
    </div>
  );
}

/** Material Icons name input with live preview. */
export function IconInput({ label = "Icon", value, onChange, name }: { label?: string; value: string; onChange: (v: string) => void; name?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-center justify-between text-sm font-medium text-ink">
        {label}
        <a href="https://fonts.google.com/icons?icon.set=Material+Icons" target="_blank" rel="noreferrer" className="text-xs font-semibold text-brand-700 hover:underline">
          Browse icons
        </a>
      </span>
      <div className="flex items-center gap-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">{value ? <Icon name={value} className="text-2xl" /> : <Icon name="help_outline" className="text-gray-300" />}</span>
        <input name={name} value={value} onChange={(e) => onChange(e.target.value.trim().toLowerCase().replace(/\s+/g, "_"))} placeholder="e.g. spa" className={inputCls} />
      </div>
    </label>
  );
}

export type RepField = {
  k: string;
  label: string;
  type?: "text" | "textarea" | "image" | "icon" | "number" | "url" | "bool" | "select" | "lines";
  placeholder?: string;
  wide?: boolean;
  options?: { value: string; label: string }[];
  hint?: string;
};

/** Repeater that serialises an array of objects into a hidden input (JSON). Uncontrolled from the outside. */
export function JsonRepeater({
  name,
  label,
  fields,
  defaultValue = [],
  addLabel = "Add item",
  hint,
}: {
  name: string;
  label: string;
  fields: RepField[];
  defaultValue?: Record<string, unknown>[];
  addLabel?: string;
  hint?: string;
}) {
  const [rows, setRows] = useState<Record<string, unknown>[]>(defaultValue);
  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={JSON.stringify(rows)} />
      <span className="block text-sm font-medium text-ink">{label}</span>
      <RepeaterRows rows={rows} setRows={setRows} fields={fields} addLabel={addLabel} />
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Controlled repeater body (used by JsonRepeater and the section builder). */
export function RepeaterRows<T extends Record<string, unknown>>({
  rows,
  setRows,
  fields,
  addLabel = "Add item",
  titleKey,
}: {
  rows: T[];
  setRows: (r: T[]) => void;
  fields: RepField[];
  addLabel?: string;
  titleKey?: string;
}) {
  const upd = (i: number, k: string, val: unknown) => setRows(rows.map((r, j) => (j === i ? ({ ...r, [k]: val } as T) : r)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const c = [...rows];
    [c[i], c[j]] = [c[j], c[i]];
    setRows(c);
  };
  const tk = titleKey ?? fields[0]?.k;
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <details key={i} className="group rounded-xl border border-line bg-gray-50/60 open:bg-white" open={rows.length <= 2}>
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2">
            <Icon name="drag_indicator" className="text-gray-300" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{String(r[tk] ?? "") || `Item ${i + 1}`}</span>
            <button type="button" onClick={(e) => (e.preventDefault(), move(i, -1))} className="grid size-7 place-items-center rounded-md text-muted hover:bg-gray-100" aria-label="Move up">
              <Icon name="arrow_upward" className="text-base" />
            </button>
            <button type="button" onClick={(e) => (e.preventDefault(), move(i, 1))} className="grid size-7 place-items-center rounded-md text-muted hover:bg-gray-100" aria-label="Move down">
              <Icon name="arrow_downward" className="text-base" />
            </button>
            <button type="button" onClick={(e) => (e.preventDefault(), setRows([...rows.slice(0, i + 1), { ...r }, ...rows.slice(i + 1)]))} className="grid size-7 place-items-center rounded-md text-muted hover:bg-gray-100" aria-label="Duplicate">
              <Icon name="content_copy" className="text-base" />
            </button>
            <button type="button" onClick={(e) => (e.preventDefault(), setRows(rows.filter((_, j) => j !== i)))} className="grid size-7 place-items-center rounded-md text-red-600 hover:bg-red-50" aria-label="Remove">
              <Icon name="delete" className="text-base" />
            </button>
          </summary>
          <div className="grid gap-3 border-t border-line p-3 sm:grid-cols-2">
            {fields.map((f) => (
              <div key={f.k} className={cn((f.wide || f.type === "textarea") && "sm:col-span-2")}>
                <FieldControl f={f} value={r[f.k]} onChange={(val) => upd(i, f.k, val)} />
              </div>
            ))}
          </div>
        </details>
      ))}
      <button type="button" onClick={() => setRows([...rows, {} as T])} className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">
        <Icon name="add" /> {addLabel}
      </button>
    </div>
  );
}

export function FieldControl({ f, value, onChange }: { f: RepField; value: unknown; onChange: (v: unknown) => void }) {
  const str = value == null ? "" : String(value);
  if (f.type === "image") return <MiniImage label={f.label} value={str} onChange={onChange} />;
  if (f.type === "icon") return <IconInput label={f.label} value={str} onChange={onChange} />;
  if (f.type === "select")
    return (
      <label className="block space-y-1.5">
        <span className="block text-sm font-medium text-ink">{f.label}</span>
        <select value={str} onChange={(e) => onChange(e.target.value || undefined)} className={inputCls}>
          {(f.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {f.hint && <span className="block text-xs text-muted">{f.hint}</span>}
      </label>
    );
  if (f.type === "lines")
    return (
      <label className="block space-y-1.5">
        <span className="block text-sm font-medium text-ink">{f.label}</span>
        <textarea
          rows={3}
          value={Array.isArray(value) ? (value as string[]).join("\n") : str}
          placeholder={f.placeholder ?? "One per line"}
          onChange={(e) => {
            const arr = e.target.value.split("\n");
            onChange(arr.some((x) => x.trim()) ? arr : undefined);
          }}
          onBlur={(e) => {
            const arr = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean);
            onChange(arr.length ? arr : undefined);
          }}
          className={inputCls}
        />
        <span className="block text-xs text-muted">{f.hint ?? "One item per line"}</span>
      </label>
    );
  if (f.type === "bool")
    return (
      <label className="flex items-center gap-2 pt-6 text-sm font-medium">
        <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-brand-600" /> {f.label}
      </label>
    );
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium text-ink">{f.label}</span>
      {f.type === "textarea" ? (
        <textarea rows={3} value={str} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} className={inputCls} />
      ) : (
        <input
          type={f.type === "number" ? "number" : f.type === "url" ? "text" : "text"}
          value={str}
          placeholder={f.placeholder}
          onChange={(e) => onChange(f.type === "number" ? (e.target.value === "" ? undefined : Number(e.target.value)) : e.target.value)}
          className={inputCls}
        />
      )}
      {f.hint && <span className="block text-xs text-muted">{f.hint}</span>}
    </label>
  );
}
