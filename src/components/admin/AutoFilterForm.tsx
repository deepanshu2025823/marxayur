"use client";

import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { cn } from "@/lib/utils";

/**
 * GET filter form that applies itself: selects and date inputs submit on change,
 * text inputs on Enter. Shows a subtle busy state while the list reloads.
 */
export function AutoFilterForm({ action, children, className }: { action: string; children: React.ReactNode; className?: string }) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const go = () => {
    const form = ref.current;
    if (!form) return;
    const sp = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (typeof v === "string" && v.trim()) sp.set(k, v.trim());
    sp.delete("page");
    start(() => router.push(`${action}${sp.size ? `?${sp}` : ""}`, { scroll: false }));
  };
  return (
    <form
      ref={ref}
      action={action}
      method="get"
      aria-busy={pending}
      className={cn(className, "transition-opacity", pending && "opacity-70")}
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
      onChange={(e) => {
        const t = e.target as HTMLElement;
        if (t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && t.type === "date")) go();
      }}
    >
      {children}
    </form>
  );
}
