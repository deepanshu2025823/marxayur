"use client";

import { useState } from "react";
import { inputCls } from "@/components/admin/ui";

export type Hours = Record<string, { open: string; close: string } | null> | null;
const DAYS = [
  [1, "Monday"],
  [2, "Tuesday"],
  [3, "Wednesday"],
  [4, "Thursday"],
  [5, "Friday"],
  [6, "Saturday"],
  [0, "Sunday"],
] as const;

export function PractitionerHours({ value }: { value: Hours }) {
  const [own, setOwn] = useState(!!value);
  return (
    <fieldset className="mt-5">
      <legend className="text-sm font-medium">Working hours</legend>
      <div className="mt-2 flex flex-wrap gap-4 text-sm">
        <label className="flex min-h-9 items-center gap-2">
          <input type="radio" name="hoursMode" value="clinic" checked={!own} onChange={() => setOwn(false)} className="size-4 accent-[var(--color-brand-600)]" /> Same as the clinic
        </label>
        <label className="flex min-h-9 items-center gap-2">
          <input type="radio" name="hoursMode" value="own" checked={own} onChange={() => setOwn(true)} className="size-4 accent-[var(--color-brand-600)]" /> Own days and hours
        </label>
      </div>
      {own && (
        <div className="mt-3 space-y-2">
          {DAYS.map(([d, label]) => {
            const h = value ? value[d] : undefined;
            return (
              <div key={d} className="grid grid-cols-[7.5rem_1fr_1fr] items-center gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name={`wh_on_${d}`} defaultChecked={h !== null} className="size-4 accent-[var(--color-brand-600)]" /> {label}
                </label>
                <input type="time" name={`wh_open_${d}`} defaultValue={h?.open ?? "10:00"} aria-label={`${label} from`} className={inputCls} />
                <input type="time" name={`wh_close_${d}`} defaultValue={h?.close ?? "20:00"} aria-label={`${label} until`} className={inputCls} />
              </div>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
