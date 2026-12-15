"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { SECTION_LIBRARY, newSectionId, type Section, type SectionType } from "@/lib/sections";
import { cn } from "@/lib/utils";
import { inputCls } from "../ui";
import { Modal } from "../client";
import { FieldControl, RepeaterRows, type RepField } from "./inputs";
import { BUTTON_FIELDS, COMMON_FIELDS, ITEM_FIELDS, SECTION_FIELDS, sectionSummary, type BField } from "./section-schema";

type S = Record<string, unknown> & { id: string; type: SectionType; hidden?: boolean };

/* ───────── HTML mini editor (controlled) ───────── */
function HtmlInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [el, setEl] = useState<HTMLTextAreaElement | null>(null);
  const [preview, setPreview] = useState(false);
  const wrap = (before: string, after: string, prompt?: string) => {
    if (!el) return;
    let extra = "";
    if (prompt) {
      const u = window.prompt(prompt);
      if (!u) return;
      extra = u;
    }
    const { selectionStart: a, selectionEnd: b } = el;
    const sel = value.slice(a, b) || "text";
    const next = value.slice(0, a) + before.replace("$1", extra) + sel + after + value.slice(b);
    onChange(next);
    requestAnimationFrame(() => el.focus());
  };
  const tools: [string, string, string, string, string?][] = [
    ["format_bold", "Bold", "<strong>", "</strong>"],
    ["format_italic", "Italic", "<em>", "</em>"],
    ["notes", "Paragraph", "<p>", "</p>"],
    ["format_list_bulleted", "List", "<ul>\n<li>", "</li>\n</ul>"],
    ["link", "Link", '<a href="$1">', "</a>", "Link URL"],
    ["keyboard_return", "Line break", "", "<br>"],
  ];
  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-medium text-ink">{label}</span>
      <div className="overflow-hidden rounded-xl border border-line focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
        <div className="flex items-center gap-0.5 border-b border-line bg-gray-50 p-1">
          {!preview &&
            tools.map(([i, t, b, a, pr]) => (
              <button key={i} type="button" title={t} aria-label={t} onClick={() => wrap(b, a, pr)} className="grid size-8 place-items-center rounded-md text-muted hover:bg-white hover:text-ink">
                <Icon name={i} className="text-lg" />
              </button>
            ))}
          <button type="button" onClick={() => setPreview((p) => !p)} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-muted hover:bg-white">
            <Icon name={preview ? "code" : "visibility"} className="text-base" /> {preview ? "Edit" : "Preview"}
          </button>
        </div>
        {preview ? (
          <div className="prose-ma min-h-24 bg-white p-3 text-sm" dangerouslySetInnerHTML={{ __html: value }} />
        ) : (
          <textarea ref={setEl} rows={4} value={value} onChange={(e) => onChange(e.target.value)} className="block w-full resize-y bg-white p-3 font-mono text-xs leading-relaxed outline-none" />
        )}
      </div>
    </div>
  );
}

/* ───────── One field of a section ───────── */
function BuilderField({ f, value, onChange }: { f: BField; value: unknown; onChange: (v: unknown) => void }) {
  switch (f.type) {
    case "html":
      return <HtmlInput label={f.label} value={String(value ?? "")} onChange={onChange} />;
    case "buttons":
      return (
        <div className="space-y-1.5">
          <span className="block text-sm font-medium">{f.label}</span>
          <RepeaterRows rows={(value as Record<string, unknown>[]) ?? []} setRows={(r) => onChange(r.length ? r : undefined)} fields={BUTTON_FIELDS} addLabel="Add button" />
        </div>
      );
    case "items":
      return (
        <div className="space-y-1.5">
          <span className="block text-sm font-medium">{f.label}</span>
          <RepeaterRows rows={(value as Record<string, unknown>[]) ?? []} setRows={(r) => onChange(r)} fields={f.itemFields ?? ITEM_FIELDS} addLabel="Add card" />
        </div>
      );
    case "stats":
      return (
        <div className="space-y-1.5">
          <span className="block text-sm font-medium">{f.label}</span>
          <RepeaterRows rows={(value as Record<string, unknown>[]) ?? []} setRows={(r) => onChange(r)} fields={[{ k: "value", label: "Value", placeholder: "5000+" }, { k: "label", label: "Label" }, { k: "icon", label: "Icon", type: "icon" }]} addLabel="Add stat" titleKey="label" />
        </div>
      );
    case "faq":
      return (
        <div className="space-y-1.5">
          <span className="block text-sm font-medium">{f.label}</span>
          <RepeaterRows rows={(value as Record<string, unknown>[]) ?? []} setRows={(r) => onChange(r)} fields={[{ k: "q", label: "Question", wide: true }, { k: "a", label: "Answer (HTML allowed)", type: "textarea" }]} addLabel="Add question" />
        </div>
      );
    case "rows": {
      const rows = (value as string[][]) ?? [];
      return (
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium">{f.label}</span>
          <textarea
            rows={5}
            defaultValue={rows.map((r) => r.join(" | ")).join("\n")}
            onBlur={(e) => onChange(e.target.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => l.split("|").map((c) => c.trim())))}
            className={cn(inputCls, "font-mono text-xs")}
          />
          {f.hint && <span className="block text-xs text-muted">{f.hint}</span>}
        </label>
      );
    }
    case "object": {
      const obj = (value as Record<string, unknown>) ?? {};
      return (
        <fieldset className="rounded-xl border border-dashed border-line p-3">
          <legend className="px-1 text-sm font-medium">{f.label}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {f.fields.map((sf) => (
              <div key={sf.k} className={cn(sf.type === "textarea" && "sm:col-span-2")}>
                <FieldControl
                  f={sf}
                  value={obj[sf.k]}
                  onChange={(v) => {
                    const next = { ...obj, [sf.k]: v };
                    const empty = Object.values(next).every((x) => x === undefined || x === "");
                    onChange(empty ? undefined : next);
                  }}
                />
              </div>
            ))}
          </div>
        </fieldset>
      );
    }
    default: {
      const rf = f as RepField;
      return (
        <FieldControl
          f={rf}
          value={rf.k === "columns" && value != null ? String(value) : rf.k === "showPhones" && value === false ? "" : value}
          onChange={(v) => {
            if (rf.k === "columns") return onChange(v ? Number(v) : undefined);
            if (rf.k === "showPhones") return onChange(v ? v : false);
            onChange(v === "" ? undefined : v);
          }}
        />
      );
    }
  }
}

/* ───────── Builder ───────── */
export function SectionBuilder({ value, onChange }: { value: S[]; onChange: (v: S[]) => void }) {
  const [open, setOpen] = useState<string | null>(value[0]?.id ?? null);
  const [adding, setAdding] = useState<number | null>(null); // insert index

  const update = (i: number, patch: Record<string, unknown>) => onChange(value.map((s, j) => (j === i ? ({ ...s, ...patch } as S) : s)));
  const setField = (i: number, k: string, v: unknown) => {
    const next = { ...value[i] } as Record<string, unknown>;
    if (v === undefined) delete next[k];
    else next[k] = v;
    onChange(value.map((s, j) => (j === i ? (next as S) : s)));
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const c = [...value];
    [c[i], c[j]] = [c[j], c[i]];
    onChange(c);
  };
  const insert = (type: SectionType) => {
    const lib = SECTION_LIBRARY[type];
    const s = { ...(JSON.parse(JSON.stringify(lib.defaults)) as object), id: newSectionId(), type } as S;
    const at = adding ?? value.length;
    onChange([...value.slice(0, at), s, ...value.slice(at)]);
    setOpen(s.id);
    setAdding(null);
  };

  const AddBtn = ({ at }: { at: number }) => (
    <div className="group relative flex justify-center py-1">
      <span className="absolute inset-x-0 top-1/2 h-px bg-transparent group-hover:bg-brand-200" />
      <button type="button" onClick={() => setAdding(at)} className="relative inline-flex items-center gap-1 rounded-full border border-dashed border-brand-300 bg-white px-3 py-1 text-xs font-semibold text-brand-700 opacity-60 hover:opacity-100">
        <Icon name="add" className="text-base" /> Add section
      </button>
    </div>
  );

  return (
    <div>
      {value.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-line p-10 text-center">
          <Icon name="dashboard_customize" className="text-4xl text-brand-400" />
          <p className="mt-2 font-semibold">This page has no sections yet</p>
          <button type="button" onClick={() => setAdding(0)} className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white">
            <Icon name="add" /> Add first section
          </button>
        </div>
      )}
      {value.map((s, i) => {
        const lib = SECTION_LIBRARY[s.type];
        const isOpen = open === s.id;
        const fields = SECTION_FIELDS[s.type] ?? [];
        return (
          <div key={s.id}>
            {i === 0 && <AddBtn at={0} />}
            <div className={cn("overflow-hidden rounded-2xl border bg-white transition", isOpen ? "border-brand-300 shadow-soft" : "border-line", s.hidden && "opacity-60")}>
              <div className="flex items-center gap-2 px-3 py-2.5">
                <button type="button" onClick={() => setOpen(isOpen ? null : s.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={isOpen}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                    <Icon name={lib?.icon ?? "widgets"} />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                      {i + 1}. {lib?.label ?? s.type}
                      {s.hidden && <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[10px] text-gray-700">Hidden</span>}
                    </span>
                    <span className="block truncate text-sm font-semibold text-ink">{sectionSummary(s) || "Untitled"}</span>
                  </span>
                </button>
                <div className="flex shrink-0 items-center">
                  {(
                    [
                      ["arrow_upward", "Move up", () => move(i, -1), i === 0],
                      ["arrow_downward", "Move down", () => move(i, 1), i === value.length - 1],
                      ["content_copy", "Duplicate", () => onChange([...value.slice(0, i + 1), { ...JSON.parse(JSON.stringify(s)), id: newSectionId() }, ...value.slice(i + 1)]), false],
                      [s.hidden ? "visibility_off" : "visibility", s.hidden ? "Show section" : "Hide section", () => update(i, { hidden: !s.hidden }), false],
                    ] as [string, string, () => void, boolean][]
                  ).map(([icon, t, fn, dis]) => (
                    <button key={t} type="button" title={t} aria-label={t} disabled={dis} onClick={fn} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-gray-100 hover:text-ink disabled:opacity-30">
                      <Icon name={icon} className="text-lg" />
                    </button>
                  ))}
                  <button
                    type="button"
                    title="Delete section"
                    aria-label="Delete section"
                    onClick={() => window.confirm(`Delete this ${lib?.label ?? "section"}?`) && onChange(value.filter((_, j) => j !== i))}
                    className="grid size-8 place-items-center rounded-lg text-red-600 hover:bg-red-50"
                  >
                    <Icon name="delete" className="text-lg" />
                  </button>
                  <button type="button" onClick={() => setOpen(isOpen ? null : s.id)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-gray-100" aria-label={isOpen ? "Collapse" : "Expand"}>
                    <Icon name={isOpen ? "expand_less" : "expand_more"} />
                  </button>
                </div>
              </div>
              {isOpen && (
                <div className="border-t border-line bg-gray-50/40 p-4">
                  {lib?.description && <p className="mb-4 text-xs text-muted">{lib.description}</p>}
                  <div className="grid gap-4 md:grid-cols-2">
                    {fields.map((f) => (
                      <div key={f.k} className={cn((f.wide || ["html", "items", "buttons", "faq", "stats", "rows", "object", "textarea", "lines"].includes(String(f.type))) && "md:col-span-2")}>
                        <BuilderField f={f} value={s[f.k]} onChange={(v) => setField(i, f.k, v)} />
                      </div>
                    ))}
                  </div>
                  <details className="mt-4 rounded-xl border border-line bg-white">
                    <summary className="cursor-pointer px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">Section appearance</summary>
                    <div className="grid gap-4 border-t border-line p-3 md:grid-cols-2">
                      {COMMON_FIELDS.map((f) => (
                        <BuilderField key={f.k} f={f} value={s[f.k]} onChange={(v) => setField(i, f.k, v)} />
                      ))}
                    </div>
                  </details>
                </div>
              )}
            </div>
            <AddBtn at={i + 1} />
          </div>
        );
      })}

      <Modal open={adding !== null} onClose={() => setAdding(null)} title="Add a section" wide>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(SECTION_LIBRARY) as SectionType[]).map((t) => {
            const l = SECTION_LIBRARY[t];
            return (
              <button key={t} type="button" onClick={() => insert(t)} className="flex items-start gap-3 rounded-xl border border-line p-3 text-left hover:border-brand-300 hover:bg-brand-50/50">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                  <Icon name={l.icon} />
                </span>
                <span>
                  <span className="block text-sm font-semibold">{l.label}</span>
                  <span className="block text-xs text-muted">{l.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}

export type { S as BuilderSection };
export type SectionsValue = Section[];
