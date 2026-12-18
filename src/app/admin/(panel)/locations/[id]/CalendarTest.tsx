"use client";

import { useState, useTransition } from "react";
import { Icon } from "@/components/ui/Icon";
import { testLocationCalendar } from "../actions";

/** "Test connection" for a clinic's Google Calendar (a plain button, since it sits inside the clinic form). */
export function CalendarTest({ id }: { id: number }) {
  const [pending, start] = useTransition();
  const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const f = new FormData();
            f.set("id", String(id));
            const r = await testLocationCalendar({ ok: false }, f);
            setRes({ ok: !!r.ok, text: (r.ok ? r.message : r.error) || "" });
          })
        }
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-sm font-semibold text-brand-700 ring-1 ring-line transition hover:bg-brand-50 disabled:opacity-50"
      >
        <Icon name={pending ? "hourglass_top" : "sync"} className="text-lg" /> Test connection
      </button>
      {res && (
        <p role="status" className={res.ok ? "flex gap-1.5 text-brand-700" : "flex gap-1.5 text-red-700"}>
          <Icon name={res.ok ? "check_circle" : "error"} className="text-lg" /> {res.text}
        </p>
      )}
      <p className="text-xs text-muted">Save the clinic first, then test.</p>
    </div>
  );
}
