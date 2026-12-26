"use client";

import { useEffect } from "react";

/**
 * Signs staff out after `minutes` without any keyboard, mouse or touch activity (shared clinic computers / tablets).
 * While someone is working, a light keep-alive request every few minutes keeps the session going.
 */
export function IdleGuard({ minutes, loginPath }: { minutes: number; loginPath: string }) {
  useEffect(() => {
    let last = Date.now();
    let lastPing = Date.now();
    const mark = () => {
      last = Date.now();
    };
    const events = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const timer = window.setInterval(async () => {
      const now = Date.now();
      if (now - last >= minutes * 60_000) {
        window.location.assign(`${loginPath}?timeout=1&next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      if (last > lastPing && now - lastPing >= 4 * 60_000) {
        lastPing = now;
        const r = await fetch("/api/admin/ping/", { cache: "no-store" }).catch(() => null);
        if (r && r.status === 401) window.location.assign(`${loginPath}?timeout=1`);
      }
    }, 30_000);
    return () => {
      window.clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, mark));
    };
  }, [minutes, loginPath]);
  return null;
}
