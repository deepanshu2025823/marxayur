"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

type Mod = { key: string; label: string; group: string; actions: string[] };

/** Module × action checkbox grid. Emits `perm` fields (multi-value) for checked keys. */
export function PermissionMatrix({ modules, actionLabels, granted, readOnly }: { modules: Mod[]; actionLabels: Record<string, string>; granted: string[]; readOnly?: boolean }) {
  const [set, setSet] = useState(() => new Set(granted));
  const actions = useMemo(() => Array.from(new Set(modules.flatMap((m) => m.actions))), [modules]);
  const groups = useMemo(() => Array.from(new Set(modules.map((m) => m.group))), [modules]);
  const toggle = (k: string, on?: boolean) =>
    setSet((s) => {
      const n = new Set(s);
      if (on ?? !n.has(k)) n.add(k);
      else n.delete(k);
      return n;
    });
  const rowAll = (m: Mod) => m.actions.every((a) => set.has(`${m.key}.${a}`));
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-white">
      {[...set].map((k) => (
        <input key={k} type="hidden" name="perm" value={k} />
      ))}
      <table className="w-full min-w-[900px] text-sm">
        <thead className="sticky top-0 bg-gray-50 text-xs">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">Module</th>
            <th className="px-2 py-2 font-semibold">All</th>
            {actions.map((a) => (
              <th key={a} className="px-1 py-2 text-center font-semibold [writing-mode:vertical-rl] sm:[writing-mode:horizontal-tb]">
                {actionLabels[a] ?? a}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <FragmentRows key={g}>
              <tr className="bg-brand-50/50">
                <td colSpan={actions.length + 2} className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-brand-800">
                  {g}
                </td>
              </tr>
              {modules
                .filter((m) => m.group === g)
                .map((m) => (
                  <tr key={m.key} className="border-t border-line hover:bg-gray-50/60">
                    <td className="whitespace-nowrap px-3 py-2 font-medium">{m.label}</td>
                    <td className="px-2 text-center">
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => {
                          const on = !rowAll(m);
                          m.actions.forEach((a) => toggle(`${m.key}.${a}`, on));
                        }}
                        aria-label={`Toggle all ${m.label}`}
                        className={cn("grid size-7 place-items-center rounded-lg", rowAll(m) ? "bg-brand-600 text-white" : "bg-gray-100 text-gray-400")}
                      >
                        <Icon name="done_all" className="text-base" />
                      </button>
                    </td>
                    {actions.map((a) => {
                      const k = `${m.key}.${a}`;
                      const applies = m.actions.includes(a);
                      return (
                        <td key={a} className="px-1 text-center">
                          {applies ? (
                            <input
                              type="checkbox"
                              checked={set.has(k)}
                              disabled={readOnly}
                              onChange={() => toggle(k)}
                              aria-label={`${m.label}: ${actionLabels[a] ?? a}`}
                              className="size-4 cursor-pointer accent-[var(--color-brand-600)] disabled:cursor-default"
                            />
                          ) : (
                            <span className="text-gray-200">·</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
            </FragmentRows>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FragmentRows({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

/** Per-user override selector: inherit / allow / deny for each permission. */
export function OverrideMatrix({
  modules,
  actionLabels,
  rolePerms,
  overrides,
  readOnly,
}: {
  modules: Mod[];
  actionLabels: Record<string, string>;
  rolePerms: string[];
  overrides: Record<string, "allow" | "deny">;
  readOnly?: boolean;
}) {
  const [ov, setOv] = useState<Record<string, string>>(overrides);
  const [filter, setFilter] = useState("");
  const role = new Set(rolePerms);
  return (
    <div className="space-y-3">
      {Object.entries(ov)
        .filter(([, v]) => v === "allow" || v === "deny")
        .map(([k, v]) => (
          <input key={k} type="hidden" name={`ov_${k}`} value={v} />
        ))}
      <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter modules…" className="w-full rounded-xl border border-line px-3 py-2 text-sm sm:w-64" aria-label="Filter modules" />
      <div className="divide-y divide-line rounded-2xl border border-line">
        {modules
          .filter((m) => !filter || m.label.toLowerCase().includes(filter.toLowerCase()))
          .map((m) => (
            <div key={m.key} className="p-3">
              <p className="mb-2 text-sm font-semibold">{m.label}</p>
              <div className="flex flex-wrap gap-2">
                {m.actions.map((a) => {
                  const k = `${m.key}.${a}`;
                  const v = ov[k] ?? "inherit";
                  const effective = v === "allow" || (v === "inherit" && role.has(k));
                  return (
                    <label key={k} className={cn("flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs", effective ? "border-brand-300 bg-brand-50" : "border-line bg-white")}>
                      <Icon name={effective ? "check_circle" : "block"} className={cn("text-sm", effective ? "text-brand-600" : "text-gray-400")} />
                      <span className="font-medium">{actionLabels[a] ?? a}</span>
                      <select
                        value={v}
                        disabled={readOnly}
                        onChange={(e) => setOv({ ...ov, [k]: e.target.value })}
                        className="rounded border-0 bg-transparent py-0 text-xs font-semibold text-brand-800 focus:ring-0"
                        aria-label={`${m.label} ${actionLabels[a] ?? a} override`}
                      >
                        <option value="inherit">Role ({role.has(k) ? "on" : "off"})</option>
                        <option value="allow">Grant</option>
                        <option value="deny">Revoke</option>
                      </select>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
