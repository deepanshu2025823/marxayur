import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

/* ───────── Layout primitives (server-safe) ───────── */

export function PageHeader({
  title,
  description,
  icon,
  actions,
  back,
}: {
  title: string;
  description?: ReactNode;
  icon?: string;
  actions?: ReactNode;
  back?: string;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        {back && (
          <Link href={back} className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-white text-muted transition hover:text-ink hover:shadow-soft" aria-label="Back">
            <Icon name="arrow_back" />
          </Link>
        )}
        {icon && !back && (
          <span className="hidden size-12 shrink-0 place-items-center rounded-2xl bg-white text-brand-700 shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 ring-line sm:grid">
            <Icon name={icon} className="text-[26px]" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-[22px] font-bold leading-tight tracking-tight text-ink sm:text-2xl">{title}</h1>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className, title, actions, padded = true, subtitle }: { children: ReactNode; className?: string; title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; padded?: boolean }) {
  return (
    <section className={cn("min-w-0 rounded-2xl border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_40_28/0.04)]", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line/80 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            {typeof title === "string" ? <h2 className="text-[15px] font-medium text-ink">{title}</h2> : title}
            {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={cn(padded && "p-4 sm:p-5")}>{children}</div>
    </section>
  );
}

const tones = {
  gray: "bg-gray-100 text-gray-700",
  green: "bg-brand-50 text-brand-700 ring-brand-200",
  blue: "bg-blue-50 text-blue-700",
  amber: "bg-amber-50 text-amber-800",
  red: "bg-red-50 text-red-700",
  purple: "bg-purple-50 text-purple-700",
  teal: "bg-teal-50 text-teal-700",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ children, tone = "gray", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

export const BOOKING_STATUS_TONE: Record<string, Tone> = {
  PENDING: "amber",
  CONFIRMED: "green",
  RESCHEDULED: "blue",
  COMPLETED: "teal",
  CANCELLED: "red",
  NO_SHOW: "gray",
};
export const PAYMENT_STATUS_TONE: Record<string, Tone> = {
  UNPAID: "gray",
  PENDING: "amber",
  PAID: "green",
  PARTIALLY_PAID: "blue",
  REFUNDED: "purple",
  FAILED: "red",
};
export function humanize(s: string) {
  return s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

export function StatCard({
  label,
  value,
  icon,
  tone = "green",
  hint,
  href,
  delta,
  invertDelta,
}: {
  label: string;
  value: ReactNode;
  icon: string;
  tone?: Tone;
  hint?: ReactNode;
  href?: string;
  /** Percentage change vs the previous period (null = no comparison). */
  delta?: number | null;
  /** When true a rise is bad (e.g. cancellations). */
  invertDelta?: boolean;
}) {
  const good = delta == null || delta === 0 ? null : invertDelta ? delta < 0 : delta > 0;
  const body = (
    <div className={cn("flex h-full flex-col gap-3 rounded-2xl border border-line/80 bg-white p-4 shadow-[0_1px_2px_rgb(16_40_28/0.04)] transition sm:p-5", href && "group-hover:border-brand-200 group-hover:shadow-soft")}>
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 text-[13px] leading-snug text-muted">{label}</p>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", tones[tone])}>
          <Icon name={icon} className="text-[20px]" />
        </span>
      </div>
      <p className="text-[26px] font-bold leading-none tracking-tight text-ink tabular-nums sm:text-[28px]">{value}</p>
      {(delta != null || hint) && (
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
          {delta != null && (
            <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium", good == null ? "bg-gray-100 text-gray-600" : good ? "bg-brand-50 text-brand-700" : "bg-red-50 text-red-700")}>
              <Icon name={delta > 0 ? "trending_up" : delta < 0 ? "trending_down" : "trending_flat"} className="text-sm" />
              {delta > 0 ? "+" : ""}
              {delta}%
            </span>
          )}
          {hint}
        </p>
      )}
    </div>
  );
  return href ? (
    <Link href={href} className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-100">
      {body}
    </Link>
  ) : (
    body
  );
}

export function EmptyState({ icon = "inbox", title, text, action }: { icon?: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <Icon name={icon} className="text-3xl" />
      </span>
      <h3 className="mt-4 text-base font-medium text-ink">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ───────── Tables ───────── */

export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-line/80 bg-[#f7f9f8] text-xs text-muted">
            {head.map((h, i) => (
              <th key={i} className="px-4 py-3 font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}
export function Td({ children, className, ...rest }: ComponentProps<"td">) {
  return (
    <td className={cn("px-4 py-3 align-middle", className)} {...rest}>
      {children}
    </td>
  );
}

/* ───────── Buttons & links ───────── */

const btnBase =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition disabled:pointer-events-none disabled:opacity-50";
export const btnVariants = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 shadow-sm",
  secondary: "border border-line bg-white text-ink hover:bg-gray-50",
  danger: "bg-red-600 text-white hover:bg-red-700",
  ghost: "text-muted hover:bg-gray-100 hover:text-ink",
  soft: "bg-brand-50 text-brand-700 hover:bg-brand-100",
} as const;
export type BtnVariant = keyof typeof btnVariants;

export function Btn({ variant = "primary", icon, className, children, ...rest }: ComponentProps<"button"> & { variant?: BtnVariant; icon?: string }) {
  return (
    <button className={cn(btnBase, btnVariants[variant], className)} {...rest}>
      {icon && <Icon name={icon} className="text-lg" />}
      {children}
    </button>
  );
}

export function LinkBtn({ variant = "primary", icon, className, children, ...rest }: ComponentProps<typeof Link> & { variant?: BtnVariant; icon?: string }) {
  return (
    <Link className={cn(btnBase, btnVariants[variant], className)} {...rest}>
      {icon && <Icon name={icon} className="text-lg" />}
      {children}
    </Link>
  );
}

export function IconLink({ href, icon, label, className }: { href: string; icon: string; label: string; className?: string }) {
  return (
    <Link href={href} title={label} aria-label={label} className={cn("grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100 hover:text-ink", className)}>
      <Icon name={icon} />
    </Link>
  );
}

/* ───────── Form fields (uncontrolled, work with FormData) ───────── */

export function Field({ label, name, hint, error, children, className, required }: { label: string; name?: string; hint?: string; error?: string; children: ReactNode; className?: string; required?: boolean }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={name} className="block text-sm font-medium text-ink">
        {label}
        {required && <span className="ml-0.5 text-red-600">*</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

export const inputCls =
  "block w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-gray-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:bg-gray-50";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input id={rest.id ?? rest.name} className={cn(inputCls, className)} {...rest} />;
}
export function Textarea({ className, rows = 4, ...rest }: ComponentProps<"textarea">) {
  return <textarea id={rest.id ?? rest.name} rows={rows} className={cn(inputCls, "leading-relaxed", className)} {...rest} />;
}
export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select id={rest.id ?? rest.name} className={cn(inputCls, "pr-9", className)} {...rest}>
      {children}
    </select>
  );
}
export function Toggle({ name, defaultChecked, label, hint }: { name: string; defaultChecked?: boolean; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 hover:bg-gray-50">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
      <span className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-gray-300 transition peer-checked:bg-brand-600 after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4 peer-focus-visible:ring-4 peer-focus-visible:ring-brand-100" />
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

/* ───────── Toolbar: search + filters (GET form) ───────── */

export function FilterBar({ children, action }: { children: ReactNode; action?: string }) {
  return (
    <form action={action} method="get" className="mb-4 flex flex-col gap-2 rounded-2xl border border-line bg-white p-3 sm:flex-row sm:flex-wrap sm:items-end">
      {children}
      <div className="flex gap-2">
        <Btn type="submit" variant="soft" icon="filter_alt">
          Apply
        </Btn>
        {action && (
          <LinkBtn href={action} variant="ghost">
            Reset
          </LinkBtn>
        )}
      </div>
    </form>
  );
}

export function SearchInput({ defaultValue, placeholder = "Search…", name = "q" }: { defaultValue?: string; placeholder?: string; name?: string }) {
  return (
    <div className="relative min-w-0 flex-1 sm:min-w-56">
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
      <input type="search" name={name} defaultValue={defaultValue} placeholder={placeholder} aria-label={placeholder} className={cn(inputCls, "pl-10")} />
    </div>
  );
}

export function Pagination({ page, pages, baseHref, params }: { page: number; pages: number; baseHref: string; params?: Record<string, string | undefined> }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params ?? {})) if (v) sp.set(k, v);
    sp.set("page", String(p));
    return `${baseHref}?${sp.toString()}`;
  };
  return (
    <nav className="flex items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm" aria-label="Pagination">
      <span className="text-muted">
        Page {page} of {pages}
      </span>
      <div className="flex gap-2">
        {page > 1 && (
          <LinkBtn href={href(page - 1)} variant="secondary" icon="chevron_left">
            Prev
          </LinkBtn>
        )}
        {page < pages && (
          <LinkBtn href={href(page + 1)} variant="secondary">
            Next <Icon name="chevron_right" />
          </LinkBtn>
        )}
      </div>
    </nav>
  );
}

export function parsePage(sp: Record<string, string | string[] | undefined>, perPage = 20) {
  const page = Math.max(1, parseInt(String(sp.page ?? "1"), 10) || 1);
  return { page, take: perPage, skip: (page - 1) * perPage };
}
export function sp1(sp: Record<string, string | string[] | undefined>, k: string) {
  const v = sp[k];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}
