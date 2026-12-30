import { Field, Input, Textarea, Toggle } from "../ui";
import { ImageField, ListField } from "../client";
import { JsonRepeater } from "./inputs";
import { SETTINGS_META, humanLabel } from "./settings-meta";
import { cn } from "@/lib/utils";

type Obj = Record<string, unknown>;

/** Flatten an object into dotted leaf paths (arrays are leaves). */
function leaves(o: Obj, prefix = ""): [string, unknown][] {
  const out: [string, unknown][] = [];
  for (const [k, v] of Object.entries(o)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) out.push(...leaves(v as Obj, p));
    else out.push([p, v]);
  }
  return out;
}

/** Renders every field of a settings object, typed by its default value + SETTINGS_META. */
export function SettingsFields({ settingKey, value, defaults }: { settingKey: string; value: Obj; defaults: Obj }) {
  const meta = SETTINGS_META[settingKey] ?? {};
  const get = (path: string) => path.split(".").reduce<unknown>((a, k) => (a && typeof a === "object" ? (a as Obj)[k] : undefined), value);
  const fields = leaves(defaults);
  const bools = fields.filter(([, d]) => typeof d === "boolean");
  const others = fields.filter(([, d]) => typeof d !== "boolean");
  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        {others.map(([path, def]) => {
          const m = meta[path] ?? {};
          const label = m.label ?? humanLabel(path);
          const v = get(path);
          const wide = m.wide || m.type === "code" || m.type === "repeater";
          const cls = cn(wide && "md:col-span-2");
          if (Array.isArray(def)) {
            if (m.type === "repeater")
              return (
                <div key={path} className={cls}>
                  <JsonRepeater name={path} label={label} fields={(m.fields ?? []).map((f) => ({ ...f, type: f.type === "url" ? "text" : f.type }))} defaultValue={(Array.isArray(v) ? v : []) as Obj[]} addLabel="Add link" />
                </div>
              );
            return (
              <div key={path} className={cls}>
                <ListField name={path} label={label} hint={m.hint} defaultValue={(Array.isArray(v) ? v : []).map(String)} />
              </div>
            );
          }
          if (m.type === "image")
            return (
              <div key={path} className={cls}>
                <ImageField name={path} label={label} hint={m.hint} defaultValue={String(v ?? "")} folder="brand" />
                {m.download && (
                  <a href={m.download.href} download className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-800">
                    {m.download.label}
                  </a>
                )}
              </div>
            );
          if (m.type === "color")
            return (
              <Field key={path} label={label} name={path} hint={m.hint} className={cls}>
                <div className="flex gap-2">
                  <input type="color" name={path} defaultValue={String(v ?? def ?? "#000000")} className="h-11 w-16 cursor-pointer rounded-xl border border-line bg-white p-1" aria-label={label} />
                </div>
              </Field>
            );
          if (m.type === "textarea" || m.type === "code")
            return (
              <Field key={path} label={label} name={path} hint={m.hint} className={cls}>
                <Textarea name={path} defaultValue={String(v ?? "")} rows={m.type === "code" ? 6 : 3} className={m.type === "code" ? "font-mono text-xs" : ""} />
              </Field>
            );
          return (
            <Field key={path} label={label} name={path} hint={m.hint} className={cls}>
              <Input name={path} type={typeof def === "number" || m.type === "number" ? "number" : m.type === "email" ? "email" : "text"} defaultValue={v == null ? "" : String(v)} />
            </Field>
          );
        })}
      </div>
      {bools.length > 0 && (
        <div className="grid gap-2 md:grid-cols-2">
          {bools.map(([path]) => {
            const m = meta[path] ?? {};
            return <Toggle key={path} name={path} label={m.label ?? humanLabel(path)} hint={m.hint} defaultChecked={!!get(path)} />;
          })}
        </div>
      )}
    </div>
  );
}

/** Rebuild a settings object from FormData using the default value's shape. */
export function parseSettingsForm(defaults: Obj, f: FormData, prefix = ""): Obj {
  const out: Obj = {};
  for (const [k, d] of Object.entries(defaults)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (Array.isArray(d)) {
      const raw = f.get(p);
      try {
        out[k] = typeof raw === "string" && raw ? JSON.parse(raw) : [];
      } catch {
        out[k] = [];
      }
    } else if (d && typeof d === "object") out[k] = parseSettingsForm(d as Obj, f, p);
    else if (typeof d === "boolean") out[k] = f.get(p) === "on";
    else if (typeof d === "number") {
      const n = Number(f.get(p));
      out[k] = Number.isFinite(n) ? n : d;
    } else out[k] = String(f.get(p) ?? "").trim();
  }
  return out;
}
