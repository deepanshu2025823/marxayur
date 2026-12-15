import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { inputCls } from "./ui";

/* ───────── Range tabs (server-rendered links + custom popover) ───────── */

export const RANGES = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "month", label: "This month" },
  { key: "90d", label: "90 days" },
  { key: "all", label: "All time" },
] as const;

export function RangeTabs({ active, from, to }: { active: string; from: string; to: string }) {
  return (
    <div className="flex w-full min-w-0 items-center gap-2 md:w-auto">
      <nav aria-label="Date range" className="no-scrollbar -mx-3 flex min-w-0 flex-1 gap-1 overflow-x-auto px-3 md:mx-0 md:flex-none md:rounded-xl md:bg-white md:p-1 md:ring-1 md:ring-line">
        {RANGES.map((r) => (
          <Link
            key={r.key}
            href={`/admin/?range=${r.key}`}
            aria-current={active === r.key ? "true" : undefined}
            className={cn(
              "inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-sm whitespace-nowrap transition",
              active === r.key ? "bg-brand-700 font-medium text-white shadow-sm" : "bg-white text-muted ring-1 ring-line hover:text-ink md:bg-transparent md:ring-0 md:hover:bg-gray-50",
            )}
          >
            {r.label}
          </Link>
        ))}
      </nav>
      <details className="group relative shrink-0">
        <summary
          className={cn(
            "inline-flex h-11 cursor-pointer list-none items-center gap-1.5 rounded-xl px-3 text-sm ring-1 transition md:h-[46px]",
            active === "custom" ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-ink ring-line hover:bg-gray-50",
          )}
        >
          <Icon name="date_range" className="text-xl" />
          <span className="hidden sm:inline">{active === "custom" ? "Custom" : "Custom range"}</span>
          <span className="sr-only sm:hidden">Custom range</span>
        </summary>
        <form method="get" action="/admin/" className="absolute right-0 z-20 mt-2 w-[min(18rem,calc(100vw-1.5rem))] space-y-3 rounded-2xl border border-line bg-white p-4 shadow-lift">
          <input type="hidden" name="range" value="custom" />
          <label className="block text-xs font-medium text-muted">
            From
            <input type="date" name="from" defaultValue={active === "custom" ? from : ""} required className={cn(inputCls, "mt-1 h-11")} />
          </label>
          <label className="block text-xs font-medium text-muted">
            To
            <input type="date" name="to" defaultValue={active === "custom" ? to : ""} required className={cn(inputCls, "mt-1 h-11")} />
          </label>
          <button className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-700 text-sm font-medium text-white hover:bg-brand-800">
            <Icon name="check" className="text-xl" /> Apply range
          </button>
        </form>
      </details>
    </div>
  );
}

/* ───────── Trend bar chart (single series, one hue) ───────── */

export type TrendPoint = { key: string; label: string; short: string; value: number; href?: string };

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s * 4 >= v) ?? pow * 10;
  return step * 4;
}

export function TrendChart({ points, unit = "bookings" }: { points: TrendPoint[]; unit?: string }) {
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const ticks = [max, (max * 3) / 4, max / 2, max / 4, 0];
  const labelEvery = Math.max(1, Math.ceil(points.length / 6));
  const total = points.reduce((a, p) => a + p.value, 0);
  // Bars are only links when wide enough to be comfortable tap targets; the table view always links.
  const linkBars = points.length <= 12;
  return (
    <figure className="m-0">
      <div className="flex gap-2">
        {/* y-axis */}
        <div aria-hidden="true" className="flex h-48 w-7 shrink-0 flex-col justify-between text-right text-[11px] tabular-nums text-muted sm:h-56">
          {ticks.map((t) => (
            <span key={t} className="-translate-y-1/2 leading-none first:translate-y-0 last:-translate-y-full">
              {Number.isInteger(t) ? t : t.toFixed(1)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          {/* grid */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 flex h-48 flex-col justify-between sm:h-56">
            {ticks.map((t, i) => (
              <span key={t} className={cn("block border-t", i === ticks.length - 1 ? "border-gray-300" : "border-dashed border-gray-200")} />
            ))}
          </div>
          <ol className="relative flex h-48 items-end gap-[2px] sm:h-56">
            {points.map((p) => {
              const h = max ? (p.value / max) * 100 : 0;
              const barCls = "flex h-full w-full items-end justify-center rounded-t-[4px] outline-none hover:bg-brand-50/60 focus-visible:bg-brand-50";
              const fill = (
                <span
                  className={cn("block w-full max-w-7 rounded-t-[4px] transition-colors", p.value ? "bg-brand-600 group-hover:bg-brand-700" : "bg-transparent")}
                  style={{ height: p.value ? `max(${h}%, 3px)` : 0 }}
                />
              );
              return (
                <li key={p.key} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                  {linkBars && p.href ? (
                    <Link href={p.href} aria-label={`${p.label}: ${p.value} ${p.value === 1 ? unit.replace(/s$/, "") : unit}`} className={barCls}>
                      {fill}
                    </Link>
                  ) : (
                    <div className={barCls}>{fill}</div>
                  )}
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white shadow-lg group-hover:block group-focus-within:block">
                    <span className="block text-[11px] text-white/70">{p.label}</span>
                    <span className="font-medium tabular-nums">
                      {p.value} {p.value === 1 ? unit.replace(/s$/, "") : unit}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
          {/* x-axis labels (positioned, never truncated) */}
          <div aria-hidden="true" className="relative mt-2 h-4 text-[11px] text-muted">
            {points.map((p, i) =>
              i % labelEvery === 0 ? (
                <span
                  key={p.key}
                  className={cn("absolute top-0 whitespace-nowrap", i === 0 ? "translate-x-0" : "-translate-x-1/2")}
                  style={{ left: i === 0 ? 0 : `${((i + 0.5) / points.length) * 100}%` }}
                >
                  {p.short}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>
      <details className="mt-3 text-xs">
        <summary className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg px-2 text-muted hover:bg-gray-50 hover:text-ink">
          <Icon name="table_chart" className="text-base" /> View as table
        </summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">
              {unit} per period, total {total}
            </caption>
            <thead className="sticky top-0 bg-gray-50 text-xs text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Period</th>
                <th className="px-3 py-2 text-right font-medium">Bookings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {points.map((p) => (
                <tr key={p.key}>
                  <td className="px-3 py-1.5">
                    {p.href ? (
                      <Link href={p.href} className="inline-flex min-h-6 items-center text-brand-700 hover:underline">
                        {p.label}
                      </Link>
                    ) : (
                      p.label
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{p.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/* ───────── Status breakdown (segmented bar + labelled legend) ───────── */

// Validated categorical order (light surface): green, blue, amber, purple, red; gray = "other".
export const STATUS_META: { key: string; label: string; color: string; icon: string }[] = [
  { key: "CONFIRMED", label: "Confirmed", color: "#127345", icon: "check_circle" },
  { key: "COMPLETED", label: "Completed", color: "#2563eb", icon: "task_alt" },
  { key: "PENDING", label: "Pending", color: "#d97706", icon: "hourglass_top" },
  { key: "RESCHEDULED", label: "Rescheduled", color: "#7c3aed", icon: "update" },
  { key: "CANCELLED", label: "Cancelled", color: "#dc2626", icon: "cancel" },
  { key: "NO_SHOW", label: "No-show", color: "#9ca3af", icon: "person_off" },
];

export function StatusBreakdown({ counts, hrefFor }: { counts: Record<string, number>; hrefFor: (status: string) => string }) {
  const total = STATUS_META.reduce((a, s) => a + (counts[s.key] ?? 0), 0);
  const rows = STATUS_META.map((s) => ({ ...s, n: counts[s.key] ?? 0 }));
  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-gray-100" role="img" aria-label={total ? rows.filter((r) => r.n).map((r) => `${r.label} ${r.n}`).join(", ") : "No bookings"}>
        {total > 0 &&
          rows
            .filter((r) => r.n)
            .map((r) => <span key={r.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(r.n / total) * 100}%`, background: r.color }} />)}
      </div>
      <ul className="mt-4 grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2 xl:grid-cols-1">
        {rows.map((r) => (
          <li key={r.key}>
            <Link href={hrefFor(r.key)} className="flex min-h-11 items-center gap-2.5 rounded-xl px-2 transition hover:bg-gray-50">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm text-muted">{r.label}</span>
              <span className="text-sm font-medium tabular-nums text-ink">{r.n}</span>
              <span className="w-9 text-right text-xs tabular-nums text-muted">{total ? Math.round((r.n / total) * 100) : 0}%</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ───────── Ranked list with proportional bars ───────── */

export function RankList({ rows, empty }: { rows: { label: string; value: number; hint?: string; href?: string }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">{empty}</p>;
  return (
    <ol className="space-y-3.5">
      {rows.map((r, i) => {
        const inner = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">
                <span className="mr-2 text-xs tabular-nums text-muted">{i + 1}</span>
                {r.label}
              </span>
              <span className="shrink-0 font-medium tabular-nums">{r.value}</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-gray-100">
              <div className="h-full rounded-full bg-brand-600" style={{ width: `${(r.value / max) * 100}%` }} />
            </div>
          </>
        );
        return <li key={r.label}>{r.href ? <Link href={r.href} className="block rounded-lg hover:opacity-80">{inner}</Link> : inner}</li>;
      })}
    </ol>
  );
}
