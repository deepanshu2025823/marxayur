"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

type Result = {
  reference: string;
  status: string;
  paymentStatus: string;
  name: string;
  service: string;
  date: string;
  time: string;
  durationMin: number;
  price: number | null;
  location: { name: string; address: string; phone: string | null };
};

const STATUS: Record<string, { label: string; icon: string; cls: string; text: string }> = {
  PENDING: { label: "Awaiting confirmation", icon: "hourglass_top", cls: "bg-amber-50 text-amber-800", text: "We've received your request and will confirm shortly." },
  CONFIRMED: { label: "Confirmed", icon: "verified", cls: "bg-brand-50 text-brand-800", text: "Your appointment is confirmed. Please arrive 10 minutes early." },
  RESCHEDULED: { label: "Rescheduled", icon: "update", cls: "bg-blue-50 text-blue-800", text: "Your appointment has been moved to the time shown below." },
  COMPLETED: { label: "Completed", icon: "task_alt", cls: "bg-teal-50 text-teal-800", text: "Thank you for visiting Marx Ayur." },
  CANCELLED: { label: "Cancelled", icon: "cancel", cls: "bg-red-50 text-red-700", text: "This appointment has been cancelled." },
  NO_SHOW: { label: "Missed", icon: "event_busy", cls: "bg-gray-100 text-gray-700", text: "This appointment was marked as missed." },
};
const FLOW = ["PENDING", "CONFIRMED", "COMPLETED"];
const fmt = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"));
const t12 = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

export function StatusLookup({ initialRef = "" }: { initialRef?: string }) {
  const [reference, setReference] = useState(initialRef);
  const [mobile, setMobile] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [res, setRes] = useState<Result | null>(null);

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setRes(null);
    try {
      const r = await fetch("/api/booking/status/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reference, mobile }) });
      const j = await r.json();
      if (!r.ok) setErr(j.error || "Not found");
      else setRes(j);
    } catch {
      setErr("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const st = res ? STATUS[res.status] ?? STATUS.PENDING : null;
  const flowIdx = res ? FLOW.indexOf(res.status === "RESCHEDULED" ? "CONFIRMED" : res.status) : -1;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <form onSubmit={lookup} className="card grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-6">
        <div>
          <label htmlFor="ref" className="mb-1.5 block text-sm font-medium">Booking reference</label>
          <input id="ref" required value={reference} onChange={(e) => setReference(e.target.value.toUpperCase())} placeholder="MA-XXXXXX" className="block w-full rounded-xl border border-line px-3.5 py-2.5 font-mono text-sm uppercase focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" />
        </div>
        <div>
          <label htmlFor="mob" className="mb-1.5 block text-sm font-medium">Mobile number</label>
          <input id="mob" required type="tel" inputMode="tel" autoComplete="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="07123 456789" className="block w-full rounded-xl border border-line px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" />
        </div>
        <button type="submit" disabled={busy} className="btn btn-primary">
          <Icon name={busy ? "hourglass_top" : "search"} className={busy ? "animate-spin" : ""} /> Check
        </button>
      </form>

      {err && (
        <p role="alert" className="flex items-center gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <Icon name="error" /> {err}
        </p>
      )}

      {res && st && (
        <div className="card overflow-hidden" aria-live="polite">
          <div className={cn("flex items-center gap-3 px-5 py-4", st.cls)}>
            <Icon name={st.icon} className="text-3xl" />
            <div>
              <p className="text-lg font-bold">{st.label}</p>
              <p className="text-sm opacity-90">{st.text}</p>
            </div>
          </div>
          {flowIdx >= 0 && (
            <ol className="flex items-center gap-2 px-5 pt-5">
              {FLOW.map((f, i) => (
                <li key={f} className="flex flex-1 items-center gap-2">
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold", i <= flowIdx ? "bg-brand-600 text-white" : "bg-sand text-muted")}>
                    {i < flowIdx ? <Icon name="check" className="text-base" /> : i + 1}
                  </span>
                  <span className="hidden text-xs font-semibold text-muted sm:inline">{STATUS[f].label}</span>
                  {i < FLOW.length - 1 && <span className={cn("h-0.5 flex-1 rounded", i < flowIdx ? "bg-brand-500" : "bg-sand")} />}
                </li>
              ))}
            </ol>
          )}
          <dl className="grid gap-4 p-5 sm:grid-cols-2">
            {[
              ["confirmation_number", "Reference", res.reference],
              ["person", "Name", res.name],
              ["spa", "Treatment", `${res.service} · ${res.durationMin} min`],
              ["event", "Date & time", `${fmt(res.date)}, ${t12(res.time)}`],
              ["location_on", "Clinic", `${res.location.name}, ${res.location.address}`],
              ["payments", "Price", res.price != null ? `£${res.price.toFixed(2)}` : "On consultation"],
            ].map(([icon, label, value]) => (
              <div key={label} className="flex gap-3">
                <Icon name={icon} className="mt-0.5 text-xl text-brand-600" />
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
                  <dd className="text-sm font-semibold">{value}</dd>
                </div>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-3 border-t border-line p-5 sm:flex-row">
            {res.location.phone && (
              <a href={`tel:${res.location.phone.replace(/\s/g, "")}`} className="btn btn-outline">
                <Icon name="call" /> Call {res.location.name}
              </a>
            )}
            <Link href="/book/" className="btn btn-primary">
              <Icon name="add" /> Book another
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
