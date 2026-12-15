"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

export type BottomItem = { id: number; label: string; href: string; icon: string | null; highlight: boolean };

/** App-style bottom navigation for phones & small tablets. Last slot opens the full menu. */
export function BottomNav({ items }: { items: BottomItem[] }) {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const list = items.slice(0, 4);
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-white/95 shadow-[0_-8px_24px_-16px_rgb(0_0_0/0.25)] backdrop-blur-md lg:hidden" aria-label="Bottom navigation">
      <ul className="mx-auto grid max-w-lg grid-cols-5 items-end px-1">
        {list.map((i) =>
          i.highlight ? (
            <li key={i.id} className="flex justify-center">
              <Link href={i.href} className="-mt-6 flex flex-col items-center gap-1 text-[11px] font-semibold text-brand-700" aria-current={active(i.href) ? "page" : undefined}>
                <span className="grid size-14 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lift ring-4 ring-white">
                  <Icon name={i.icon || "event_available"} className="text-[26px]" />
                </span>
                {i.label}
              </Link>
            </li>
          ) : (
            <li key={i.id}>
              <Link
                href={i.href}
                aria-current={active(i.href) ? "page" : undefined}
                className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition", active(i.href) ? "text-brand-700" : "text-muted")}
              >
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition", active(i.href) && "bg-brand-50")}>
                  <Icon name={i.icon || "circle"} className="text-[22px]" />
                </span>
                {i.label}
              </Link>
            </li>
          ),
        )}
        <li>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("ma:open-menu"))}
            className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold text-muted"
          >
            <span className="grid h-7 w-12 place-items-center rounded-full">
              <Icon name="menu" className="text-[22px]" />
            </span>
            Menu
          </button>
        </li>
      </ul>
    </nav>
  );
}
