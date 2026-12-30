"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { btnVariants, inputCls, type BtnVariant } from "./ui";

export type ActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
  redirectTo?: string;
  data?: unknown;
};
type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/* ───────── Toasts ───────── */
type Toast = { id: number; text: string; tone: "ok" | "err" };
let pushToast: (t: Omit<Toast, "id">) => void = () => {};
export function toast(text: string, tone: "ok" | "err" = "ok") {
  pushToast({ text, tone });
}
export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    pushToast = (t) => {
      const id = Date.now() + Math.random();
      setItems((x) => [...x, { ...t, id }]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4200);
    };
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[100] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:pr-6" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          className={cn(
            "pointer-events-auto flex max-w-md animate-fade-up items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lift",
            t.tone === "ok" ? "bg-brand-700" : "bg-red-600",
          )}
        >
          <Icon name={t.tone === "ok" ? "check_circle" : "error"} />
          {t.text}
        </div>
      ))}
    </div>
  );
}

/* ───────── Forms ───────── */

export function SubmitButton({ children = "Save", icon = "save", variant = "primary", className, pendingText = "Saving…" }: { children?: ReactNode; icon?: string; variant?: BtnVariant; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn("inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-60", btnVariants[variant], className)}
    >
      <Icon name={pending ? "hourglass_top" : icon} className={cn("text-lg", pending && "animate-spin")} />
      {pending ? pendingText : children}
    </button>
  );
}

/**
 * Form bound to a server action returning ActionState.
 * Shows toast on success/error, exposes fieldErrors to children via render-prop, optional redirect.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  onSuccess,
  id,
}: {
  action: Action;
  children: ReactNode | ((s: ActionState) => ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: (s: ActionState) => void;
  id?: string;
}) {
  const [state, formAction] = useActionState(action, {} as ActionState);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state.ok) {
      if (state.message) toast(state.message, "ok");
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.(state);
      // Always clear the client cache after a save, so lists/details opened next show fresh data.
      router.refresh();
      if (state.redirectTo) router.push(state.redirectTo);
    } else if (state.error) toast(state.error, "err");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form ref={ref} action={formAction} className={className} id={id} noValidate={false}>
      {typeof children === "function" ? (
        children(state)
      ) : (
        <>
          {!state.ok && state.fieldErrors && Object.keys(state.fieldErrors).length > 0 && (
            <ul role="alert" className="mb-4 space-y-1 rounded-xl bg-red-50 p-3 text-sm text-red-800">
              {Object.entries(state.fieldErrors).map(([k, v]) => (
                <li key={k}>
                  <span className="font-semibold capitalize">{k}:</span> {v}
                </li>
              ))}
            </ul>
          )}
          {children}
        </>
      )}
    </form>
  );
}

/** Small inline form button that runs an action with hidden fields, with optional confirm(). */
export function ActionButton({
  action,
  fields,
  children,
  icon,
  variant = "secondary",
  confirm: confirmText,
  className,
  title,
}: {
  action: Action;
  fields: Record<string, string | number>;
  children?: ReactNode;
  icon?: string;
  variant?: BtnVariant;
  confirm?: string;
  className?: string;
  title?: string;
}) {
  return (
    <ActionForm action={action} className="inline">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={String(v)} />
      ))}
      <InnerBtn icon={icon} variant={variant} confirmText={confirmText} className={className} title={title}>
        {children}
      </InnerBtn>
    </ActionForm>
  );
}
function InnerBtn({ icon, variant, confirmText, className, children, title }: { icon?: string; variant: BtnVariant; confirmText?: string; className?: string; children?: ReactNode; title?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      title={title}
      aria-label={title}
      disabled={pending}
      onClick={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
      className={cn(
        "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition disabled:opacity-50",
        children ? "px-3" : "size-9",
        btnVariants[variant],
        className,
      )}
    >
      {icon && <Icon name={pending ? "hourglass_top" : icon} className="text-lg" />}
      {children}
    </button>
  );
}

export function DeleteButton({ action, id, label = "Delete", confirm = "Delete this item permanently?" }: { action: Action; id: number | string; label?: string; confirm?: string }) {
  return <ActionButton action={action} fields={{ id }} icon="delete" variant="ghost" confirm={confirm} title={label} className="text-red-600 hover:bg-red-50 hover:text-red-700" />;
}

/* ───────── Image field with upload + preview ───────── */

export function ImageField({ name, label, defaultValue, hint, folder = "general" }: { name: string; label: string; defaultValue?: string | null; hint?: string; folder?: string }) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  async function upload(file: File) {
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("folder", folder);
      const res = await fetch("/api/admin/upload/", { method: "POST", body });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Upload failed");
      setUrl(j.url);
      toast("Image uploaded");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Upload failed", "err");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-medium text-ink">{label}</span>
      <div className="flex items-start gap-3">
        <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-gray-50">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="size-full object-cover" />
          ) : (
            <Icon name="image" className="text-3xl text-gray-300" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <input name={name} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="/uploads/… or https://…" className={inputCls} />
          <div className="flex gap-2">
            <label className={cn("inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-semibold", btnVariants.soft)}>
              <Icon name={busy ? "hourglass_top" : "upload"} className={cn("text-lg", busy && "animate-spin")} />
              {busy ? "Uploading…" : "Upload"}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            </label>
            {url && (
              <button type="button" onClick={() => setUrl("")} className={cn("inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-sm font-semibold", btnVariants.ghost)}>
                <Icon name="close" /> Clear
              </button>
            )}
          </div>
        </div>
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

/* ───────── String list editor (serialises to JSON in a hidden input) ───────── */

export function ListField({ name, label, defaultValue = [], placeholder, hint }: { name: string; label: string; defaultValue?: string[]; placeholder?: string; hint?: string }) {
  const [items, setItems] = useState<string[]>(defaultValue);
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (v) setItems((x) => [...x, v]);
    setDraft("");
  };
  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-medium text-ink">{label}</span>
      <input type="hidden" name={name} value={JSON.stringify(items)} />
      <div className="flex flex-wrap gap-1.5">
        {items.map((it, i) => (
          <span key={i} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pl-3 pr-1 text-xs font-medium text-brand-800">
            {it}
            <button type="button" aria-label={`Remove ${it}`} onClick={() => setItems((x) => x.filter((_, j) => j !== i))} className="grid size-5 place-items-center rounded-full hover:bg-brand-100">
              <Icon name="close" className="text-sm" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder ?? "Type and press Enter"}
          className={inputCls}
        />
        <button type="button" onClick={add} className={cn("rounded-xl px-3 text-sm font-semibold", btnVariants.soft)}>
          Add
        </button>
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

/* ───────── Minimal rich-text (HTML) editor ───────── */

export function RichTextField({ name, label, defaultValue = "", minHeight = 220, hint }: { name: string; label: string; defaultValue?: string; minHeight?: number; hint?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState(defaultValue);
  const [source, setSource] = useState(false);
  const exec = (cmd: string, arg?: string) => {
    document.execCommand(cmd, false, arg);
    setHtml(ref.current?.innerHTML ?? "");
    ref.current?.focus();
  };
  const tools: [string, string, () => void][] = [
    ["format_bold", "Bold", () => exec("bold")],
    ["format_italic", "Italic", () => exec("italic")],
    ["title", "Heading 2", () => exec("formatBlock", "<h2>")],
    ["text_fields", "Heading 3", () => exec("formatBlock", "<h3>")],
    ["notes", "Paragraph", () => exec("formatBlock", "<p>")],
    ["format_list_bulleted", "Bullet list", () => exec("insertUnorderedList")],
    ["format_list_numbered", "Numbered list", () => exec("insertOrderedList")],
    ["format_quote", "Quote", () => exec("formatBlock", "<blockquote>")],
    [
      "link",
      "Link",
      () => {
        const u = window.prompt("Link URL");
        if (u) exec("createLink", u);
      },
    ],
    [
      "image",
      "Image",
      () => {
        const u = window.prompt("Image URL");
        if (u) exec("insertImage", u);
      },
    ],
    ["format_clear", "Clear formatting", () => exec("removeFormat")],
  ];
  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-medium text-ink">{label}</span>
      <input type="hidden" name={name} value={html} />
      <div className="overflow-hidden rounded-xl border border-line focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
        <div className="flex flex-wrap items-center gap-0.5 border-b border-line bg-gray-50 p-1">
          {!source &&
            // eslint-disable-next-line react-hooks/refs -- ref is only read inside click handlers
            tools.map(([icon, title, fn]) => (
              <button key={icon} type="button" title={title} aria-label={title} onMouseDown={(e) => e.preventDefault()} onClick={fn} className="grid size-8 place-items-center rounded-md text-muted hover:bg-white hover:text-ink">
                <Icon name={icon} className="text-lg" />
              </button>
            ))}
          <button type="button" onClick={() => setSource((s) => !s)} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-muted hover:bg-white hover:text-ink">
            <Icon name="code" className="text-base" /> {source ? "Visual" : "HTML"}
          </button>
        </div>
        {source ? (
          <textarea value={html} onChange={(e) => setHtml(e.target.value)} className="block w-full resize-y bg-white p-3 font-mono text-xs leading-relaxed outline-none" style={{ minHeight }} />
        ) : (
          <div
            ref={ref}
            contentEditable
            suppressContentEditableWarning
            className="prose-ma max-w-none bg-white p-4 text-sm outline-none"
            style={{ minHeight }}
            onInput={(e) => setHtml((e.target as HTMLDivElement).innerHTML)}
            dangerouslySetInnerHTML={{ __html: defaultValue }}
          />
        )}
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

/* ───────── Tabs ───────── */
export function Tabs({ tabs }: { tabs: { key: string; label: string; icon?: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.key);
  return (
    <div>
      <div className="no-scrollbar -mx-1 mb-4 flex gap-1 overflow-x-auto border-b border-line px-1" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={active === t.key}
            onClick={() => setActive(t.key)}
            className={cn(
              "-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition",
              active === t.key ? "border-brand-600 text-brand-700" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {t.icon && <Icon name={t.icon} className="text-lg" />}
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.key} hidden={active !== t.key} role="tabpanel">
          {t.content}
        </div>
      ))}
    </div>
  );
}

/* ───────── Modal ───────── */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div onClick={(e) => e.stopPropagation()} className={cn("max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-lift sm:rounded-2xl", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-5 py-3.5">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100">
            <Icon name="close" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/** Read-only link with a Copy button. */
export function CopyField({ value, label }: { value: string; label?: string }) {
  return (
    <div className="flex items-stretch gap-2">
      <input readOnly value={value} aria-label={label ?? "Link"} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-lg border border-line bg-gray-50 px-3 py-2 font-mono text-xs text-ink" />
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            toast("Link copied");
          } catch {
            toast("Copy failed – select the link and copy it", "err");
          }
        }}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white transition hover:bg-brand-700"
      >
        <Icon name="content_copy" className="text-base" />
        Copy
      </button>
    </div>
  );
}
