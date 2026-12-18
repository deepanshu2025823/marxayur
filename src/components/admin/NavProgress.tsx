"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Admin preloader: a slim progress bar at the top of the screen that starts the moment an
 * internal link is clicked (or a GET filter form is submitted) and completes when the new page arrives.
 */
export function NavProgress() {
  const path = usePathname();
  const search = useSearchParams()?.toString();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null);

  // New route rendered → finish the bar (state adjusted during render, React's recommended pattern).
  const routeKey = `${path}?${search}`;
  const [prevKey, setPrevKey] = useState(routeKey);
  if (prevKey !== routeKey) {
    setPrevKey(routeKey);
    if (state === "loading") setState("done");
  }
  useEffect(() => {
    if (state !== "done") return;
    const t = setTimeout(() => setState("idle"), 450);
    return () => clearTimeout(t);
  }, [state]);

  useEffect(() => {
    const start = () => {
      setState("loading");
      if (safety.current) clearTimeout(safety.current);
      safety.current = setTimeout(() => setState("idle"), 20_000);
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || !url.pathname.startsWith("/admin")) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      start();
    };
    const onSubmit = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement | null;
      if (f && (f.getAttribute("method") || "get").toLowerCase() === "get" && !f.getAttribute("action")?.startsWith("http")) start();
    };
    const onPop = () => start();
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("popstate", onPop);
      if (safety.current) clearTimeout(safety.current);
    };
  }, []);

  if (state === "idle") return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]">
      <div
        className={
          state === "loading"
            ? "h-full origin-left animate-[navprog_9s_cubic-bezier(.08,.75,.2,1)_forwards] bg-gradient-to-r from-gold-400 via-brand-500 to-brand-700 shadow-[0_0_10px_rgb(18_115_69/0.6)]"
            : "h-full origin-left scale-x-100 bg-gradient-to-r from-gold-400 via-brand-500 to-brand-700 opacity-0 transition-[transform,opacity] duration-300 [transition-delay:0ms,180ms]"
        }
      />
    </div>
  );
}
