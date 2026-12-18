"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

type Loc = { id: number; slug: string; name: string; shortName: string; address: string; hoursText: string | null; landline: string | null; mobile: string | null };
type Svc = {
  id: number;
  slug: string;
  name: string;
  subtitle: string | null;
  shortDesc: string | null;
  category: string;
  durationMin: number;
  durationLabel: string | null;
  price: number | null;
  priceLabel: string | null;
  image: string | null;
  imageAlt: string | null;
};
type Options = {
  enabled: boolean;
  locations: Loc[];
  services: Svc[];
  settings: { advanceDays: number; requireEmail: boolean; intro: string; cancellationPolicy: string; successMessage: string };
  today: string;
};
type Slot = { time: string; available: boolean; remaining: number; reason?: string };

const STEPS = [
  { key: "clinic", label: "Clinic", icon: "location_on" },
  { key: "service", label: "Treatment", icon: "spa" },
  { key: "time", label: "Date & Time", icon: "event" },
  { key: "details", label: "Details", icon: "person" },
] as const;

const gbp = (n: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
const addDays = (s: string, n: number) => new Date(Date.parse(s + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const dayLabel = (s: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(s + "T00:00:00Z"));
const t12 = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const priceText = (s: Svc) => (s.price != null ? gbp(s.price) : s.priceLabel || "Price on consultation");

export function BookingWizard({ initialService, initialLocation }: { initialService?: string; initialLocation?: string }) {
  const [opts, setOpts] = useState<Options | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [step, setStep] = useState(0);
  const [locationId, setLocationId] = useState<number | null>(null);
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [date, setDate] = useState<string>("");
  const [nonce, setNonce] = useState(0);
  const slotKey = `${locationId}|${serviceId}|${date}|${nonce}`;
  const [pick, setPick] = useState({ key: "", time: "" });
  const time = pick.key === slotKey ? pick.time : "";
  const setTime = (t: string) => setPick({ key: slotKey, time: t });
  const [slotData, setSlotData] = useState<{ key: string; slots: Slot[]; closed: string }>({ key: "", slots: [], closed: "" });
  const slotsLoading = slotData.key !== slotKey;
  const slots = slotData.slots;
  const closed = slotData.closed;
  const [form, setForm] = useState({ name: "", mobile: "", email: "", notes: "", agree: false, website: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState("");
  const [done, setDone] = useState<{ reference: string; status: string | null } | null>(null);
  const [cat, setCat] = useState("All");
  const [idem] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`));
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/booking/options/")
      .then((r) => r.json())
      .then((o: Options) => {
        setOpts(o);
        setDate(o.today);
        const loc = o.locations.find((l) => String(l.id) === initialLocation || l.slug === initialLocation) ?? (o.locations.length === 1 ? o.locations[0] : undefined);
        const svc = o.services.find((s) => String(s.id) === initialService || s.slug === initialService);
        if (loc) setLocationId(loc.id);
        if (svc) setServiceId(svc.id);
        if (loc && svc) setStep(2);
        else if (loc) setStep(1);
      })
      .catch(() => setLoadErr("We couldn't load booking options. Please refresh or call us."));
  }, [initialLocation, initialService]);

  const location = opts?.locations.find((l) => l.id === locationId) ?? null;
  const service = opts?.services.find((s) => s.id === serviceId) ?? null;

  useEffect(() => {
    if (!locationId || !date || step !== 2) return;
    let alive = true;
    fetch(`/api/booking/slots/?location=${locationId}&date=${date}${serviceId ? `&service=${serviceId}` : ""}`)
      .then((r) => r.json())
      .then((j) => alive && setSlotData({ key: slotKey, slots: j.slots ?? [], closed: j.open ? "" : j.closedReason || "No availability" }))
      .catch(() => alive && setSlotData({ key: slotKey, slots: [], closed: "Couldn't load times" }));
    return () => {
      alive = false;
    };
  }, [slotKey, locationId, serviceId, date, step]);

  const days = useMemo(() => (opts ? Array.from({ length: Math.min(opts.settings.advanceDays + 1, 90) }, (_, i) => addDays(opts.today, i)) : []), [opts]);
  const categories = useMemo(() => ["All", ...Array.from(new Set(opts?.services.map((s) => s.category) ?? []))], [opts]);

  const go = (n: number) => {
    setStep(n);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  function validate() {
    const e: Record<string, string> = {};
    if (form.name.trim().length < 2) e.name = "Please enter your full name";
    const m = form.mobile.replace(/[\s()\-.]/g, "");
    if (!/^(?:(?:\+44|0044|44)0?|0)7\d{9}$/.test(m)) e.mobile = "Enter a valid UK mobile, e.g. 07123 456789";
    if ((opts?.settings.requireEmail || form.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = "Enter a valid email address";
    if (!form.agree) e.agree = "Please accept the cancellation policy";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setSubmitErr("");
    if (!validate() || !locationId || !serviceId || !date || !time) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/booking/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, locationId, serviceId, date, time, idempotencyKey: idem }),
      });
      const j = await res.json();
      if (!res.ok) {
        if (j.fieldErrors) setErrors(j.fieldErrors);
        setSubmitErr(j.error || "Booking failed");
        if (res.status === 409) {
          // slot taken meanwhile → refresh availability and go back to time step
          setNonce((n) => n + 1);
          go(2);
        }
        return;
      }
      setDone({ reference: j.reference, status: j.status });
      topRef.current?.scrollIntoView({ behavior: "smooth" });
    } catch {
      setSubmitErr("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loadErr) return <div className="card p-6 text-center text-red-700">{loadErr}</div>;
  if (!opts)
    return (
      <div className="card animate-pulse space-y-4 p-6" aria-busy="true" aria-label="Loading booking form">
        <div className="h-6 w-1/3 rounded bg-sand" />
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-sand" />
          ))}
        </div>
      </div>
    );
  if (!opts.enabled)
    return (
      <div className="card p-8 text-center">
        <Icon name="event_busy" className="text-4xl text-gold-500" />
        <p className="mt-3 font-semibold">Online booking is temporarily unavailable.</p>
        <p className="mt-1 text-muted">Please call your nearest clinic to book.</p>
      </div>
    );

  if (done)
    return (
      <div ref={topRef} className="card overflow-hidden">
        <div className="bg-gradient-to-br from-brand-600 to-brand-800 px-6 py-10 text-center text-white">
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-white/15">
            <Icon name="check_circle" className="text-5xl" />
          </span>
          <h2 className="mt-4 text-2xl font-semibold sm:text-3xl">{done.status === "CONFIRMED" ? "Your appointment is confirmed" : "Booking request received"}</h2>
          <p className="mx-auto mt-2 max-w-md text-brand-100">{opts.settings.successMessage}</p>
          <p className="mt-6 text-xs uppercase tracking-widest text-brand-200">Your booking reference</p>
          <p className="mt-1 font-mono text-3xl font-bold tracking-wider">{done.reference}</p>
        </div>
        <dl className="grid gap-4 p-6 sm:grid-cols-2">
          <Summary icon="spa" label="Treatment" value={service?.name} />
          <Summary icon="location_on" label="Clinic" value={location ? `${location.name} – ${location.address}` : ""} />
          <Summary icon="event" label="Date" value={dayLabel(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} />
          <Summary icon="schedule" label="Time" value={t12(time)} />
          <Summary icon="person" label="Name" value={form.name} />
          <Summary icon="payments" label="Price" value={service ? priceText(service) : ""} />
        </dl>
        <div className="flex flex-col gap-3 border-t border-line p-6 sm:flex-row">
          <Link href={`/booking-status/?ref=${done.reference}`} className="btn btn-primary">
            <Icon name="manage_search" /> Track booking
          </Link>
          <Link href="/" className="btn btn-outline">
            Back to home
          </Link>
        </div>
      </div>
    );

  const canNext = [!!locationId, !!serviceId, !!date && !!time, true][step];

  return (
    <div ref={topRef} className="scroll-mt-24">
      {/* Stepper */}
      <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Booking steps">
        {STEPS.map((s, i) => (
          <li key={s.key}>
            <button
              type="button"
              disabled={i > step}
              onClick={() => i < step && go(i)}
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "flex w-full flex-col items-center gap-1.5 rounded-2xl px-1 py-2 text-center transition sm:flex-row sm:gap-2 sm:px-3",
                i === step ? "bg-brand-600 text-white shadow-soft" : i < step ? "bg-brand-50 text-brand-800 hover:bg-brand-100" : "bg-sand/60 text-muted",
              )}
            >
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", i === step ? "bg-white/20" : i < step ? "bg-brand-600 text-white" : "bg-white")}>
                <Icon name={i < step ? "check" : s.icon} className="text-lg" />
              </span>
              <span className="text-[11px] font-semibold leading-tight sm:text-sm">{s.label}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="card min-w-0 p-4 sm:p-6">
          {step === 0 && (
            <fieldset className="min-w-0">
              <legend className="text-xl font-semibold">Choose your clinic</legend>
              <p className="mt-1 text-sm text-muted">{opts.settings.intro}</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {opts.locations.map((l) => (
                  <Choice key={l.id} active={locationId === l.id} onClick={() => setLocationId(l.id)}>
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                      <Icon name="storefront" className="text-2xl" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{l.name}</span>
                      <span className="mt-0.5 block text-sm text-muted">{l.address}</span>
                      {l.hoursText && (
                        <span className="mt-1.5 flex items-center gap-1 text-xs font-medium text-brand-700">
                          <Icon name="schedule" className="text-sm" /> {l.hoursText}
                        </span>
                      )}
                    </span>
                  </Choice>
                ))}
              </div>
            </fieldset>
          )}

          {step === 1 && (
            <fieldset className="min-w-0">
              <legend className="text-xl font-semibold">Select a treatment</legend>
              <div className="no-scrollbar -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1">
                {categories.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCat(c)}
                    className={cn("shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition", cat === c ? "bg-brand-600 text-white" : "bg-sand text-ink/80 hover:bg-brand-50")}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {opts.services
                  .filter((s) => cat === "All" || s.category === cat)
                  .map((s) => (
                    <Choice key={s.id} active={serviceId === s.id} onClick={() => setServiceId(s.id)}>
                      {s.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.image} alt={s.imageAlt || s.name} loading="lazy" className="size-16 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                          <Icon name="spa" className="text-2xl" />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold leading-snug text-ink">{s.name}</span>
                        {s.subtitle && <span className="block text-xs text-muted">{s.subtitle}</span>}
                        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
                          <span className="inline-flex items-center gap-1 text-brand-700">
                            <Icon name="timer" className="text-sm" /> {s.durationLabel || `${s.durationMin} min`}
                          </span>
                          <span className="text-gold-600">{priceText(s)}</span>
                        </span>
                      </span>
                    </Choice>
                  ))}
              </div>
            </fieldset>
          )}

          {step === 2 && (
            <fieldset className="min-w-0">
              <legend className="text-xl font-semibold">Pick a date & time</legend>
              <DateStrip days={days} value={date} onChange={setDate} />
              <div className="mt-5" aria-live="polite">
                {slotsLoading ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="h-11 animate-pulse rounded-xl bg-sand" />
                    ))}
                  </div>
                ) : closed ? (
                  <p className="flex items-center gap-2 rounded-xl bg-gold-50 px-4 py-3 text-sm text-gold-600">
                    <Icon name="event_busy" /> {closed}. Please choose another date.
                  </p>
                ) : slots && slots.filter((s) => s.available).length === 0 ? (
                  <p className="flex items-center gap-2 rounded-xl bg-gold-50 px-4 py-3 text-sm text-gold-600">
                    <Icon name="event_busy" /> No times left on this day. Please choose another date.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {slots?.map((s) => (
                      <button
                        key={s.time}
                        type="button"
                        disabled={!s.available}
                        onClick={() => setTime(s.time)}
                        aria-pressed={time === s.time}
                        className={cn(
                          "min-h-11 rounded-xl border text-sm font-semibold transition",
                          !s.available
                            ? "cursor-not-allowed border-transparent bg-gray-100 text-gray-400 line-through"
                            : time === s.time
                              ? "border-brand-600 bg-brand-600 text-white shadow-soft"
                              : "border-line bg-white hover:border-brand-400 hover:bg-brand-50",
                        )}
                      >
                        {t12(s.time)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {submitErr && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{submitErr}</p>}
            </fieldset>
          )}

          {step === 3 && (
            <form onSubmit={submit} noValidate>
              <h2 className="text-xl font-semibold">Your details</h2>
              <p className="mt-1 text-sm text-muted">We only collect what we need to manage your appointment.</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <TextField label="Full name" name="name" autoComplete="name" value={form.name} error={errors.name} onChange={(v) => setForm({ ...form, name: v })} required />
                <TextField label="Mobile number" name="mobile" type="tel" autoComplete="tel" inputMode="tel" placeholder="07123 456789" value={form.mobile} error={errors.mobile} onChange={(v) => setForm({ ...form, mobile: v })} required />
                <TextField
                  className="sm:col-span-2"
                  label={`Email${opts.settings.requireEmail ? "" : " (optional, for confirmation)"}`}
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  error={errors.email}
                  onChange={(v) => setForm({ ...form, email: v })}
                  required={opts.settings.requireEmail}
                />
                <div className="sm:col-span-2">
                  <label htmlFor="notes" className="mb-1.5 block text-sm font-medium">
                    Notes for the clinic <span className="text-muted">(optional)</span>
                  </label>
                  <textarea
                    id="notes"
                    rows={3}
                    maxLength={2000}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="block w-full rounded-xl border border-line px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
                    placeholder="Anything we should know before your visit?"
                  />
                </div>
                <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} aria-hidden />
                <label className="flex items-start gap-3 rounded-xl bg-sand/60 p-3 text-sm sm:col-span-2">
                  <input type="checkbox" checked={form.agree} onChange={(e) => setForm({ ...form, agree: e.target.checked })} className="mt-0.5 size-5 accent-[var(--color-brand-600)]" />
                  <span>
                    {opts.settings.cancellationPolicy}{" "}
                    <Link href="/cancellation-policy/" className="font-semibold text-brand-700 underline">
                      Read policy
                    </Link>
                    {errors.agree && <span className="mt-1 block font-medium text-red-600">{errors.agree}</span>}
                  </span>
                </label>
              </div>
              {submitErr && (
                <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {submitErr}
                </p>
              )}
              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                <button type="button" onClick={() => go(2)} className="btn btn-ghost">
                  <Icon name="arrow_back" /> Back
                </button>
                <button type="submit" disabled={submitting} className="btn btn-primary">
                  <Icon name={submitting ? "hourglass_top" : "event_available"} className={submitting ? "animate-spin" : ""} />
                  {submitting ? "Booking…" : "Confirm booking"}
                </button>
              </div>
            </form>
          )}

          {step < 3 && (
            <div className="mt-6 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-between">
              {step > 0 ? (
                <button type="button" onClick={() => go(step - 1)} className="btn btn-ghost">
                  <Icon name="arrow_back" /> Back
                </button>
              ) : (
                <span />
              )}
              <button type="button" disabled={!canNext} onClick={() => go(step + 1)} className="btn btn-primary">
                Continue <Icon name="arrow_forward" />
              </button>
            </div>
          )}
        </div>

        {/* Summary */}
        <aside className="h-max rounded-2xl border border-brand-100 bg-brand-50/60 p-5 lg:sticky lg:top-24" aria-label="Booking summary">
          <p className="eyebrow">Your appointment</p>
          <dl className="mt-4 space-y-3">
            <Summary icon="location_on" label="Clinic" value={location?.name} />
            <Summary icon="spa" label="Treatment" value={service ? `${service.name} · ${service.durationLabel || service.durationMin + " min"}` : undefined} />
            <Summary icon="event" label="Date" value={date && step >= 2 ? dayLabel(date, { weekday: "long", day: "numeric", month: "long" }) : undefined} />
            <Summary icon="schedule" label="Time" value={time ? t12(time) : undefined} />
          </dl>
          {service && (
            <div className="mt-4 flex items-center justify-between border-t border-brand-100 pt-4">
              <span className="text-sm text-muted">Price</span>
              <span className="text-lg font-bold text-brand-800">{priceText(service)}</span>
            </div>
          )}
          {location && (location.landline || location.mobile) && (
            <a href={`tel:${(location.landline || location.mobile || "").replace(/\s/g, "")}`} className="mt-4 flex items-center gap-2 text-sm font-semibold text-brand-700">
              <Icon name="call" /> Prefer to call? {location.landline || location.mobile}
            </a>
          )}
        </aside>
      </div>
    </div>
  );
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "relative flex w-full items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition",
        active ? "border-brand-600 bg-brand-50/70 shadow-soft" : "border-line bg-white hover:border-brand-300",
      )}
    >
      {children}
      {active && <Icon name="check_circle" className="absolute right-3 top-3 text-xl text-brand-600" />}
    </button>
  );
}

function Summary({ icon, label, value }: { icon: string; label: string; value?: string | null }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-brand-700 shadow-sm">
        <Icon name={icon} className="text-lg" />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
        <dd className={cn("text-sm font-semibold", value ? "text-ink" : "text-gray-400")}>{value || "Not selected"}</dd>
      </div>
    </div>
  );
}

function TextField({
  label,
  name,
  value,
  onChange,
  error,
  className,
  ...rest
}: { label: string; name: string; value: string; onChange: (v: string) => void; error?: string; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  return (
    <div className={className}>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium">
        {label}
        {rest.required && <span className="text-red-600"> *</span>}
      </label>
      <input
        id={name}
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error}
        aria-describedby={error ? `${name}-err` : undefined}
        className={cn(
          "block w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-4",
          error ? "border-red-400 focus:ring-red-100" : "border-line focus:border-brand-500 focus:ring-brand-100",
        )}
        {...rest}
      />
      {error && (
        <p id={`${name}-err`} className="mt-1 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

/** Horizontally scrollable date picker that never widens its container. */
function DateStrip({ days, value, onChange }: { days: string[]; value: string; onChange: (d: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const [month, setMonth] = useState(days[0] ? dayLabel(days[0], { month: "long", year: "numeric" }) : "");

  const sync = () => {
    const el = ref.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 4 });
    const first = Array.from(el.children).find((c) => (c as HTMLElement).offsetLeft + (c as HTMLElement).offsetWidth > el.scrollLeft + 8) as HTMLElement | undefined;
    if (first?.dataset.day) setMonth(dayLabel(first.dataset.day, { month: "long", year: "numeric" }));
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sel = value ? (el.querySelector(`[data-day="${value}"]`) as HTMLElement | null) : null;
    if (sel) el.scrollTo({ left: Math.max(0, sel.offsetLeft - el.clientWidth / 2 + sel.offsetWidth / 2), behavior: "smooth" });
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, days.length]);

  const page = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-brand-800" aria-live="polite">{month}</p>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => page(-1)} disabled={edge.start} aria-label="Earlier dates" className="grid size-9 place-items-center rounded-full border border-line bg-white text-brand-700 transition hover:border-brand-300 disabled:opacity-35">
            <Icon name="chevron_left" className="text-xl" />
          </button>
          <button type="button" onClick={() => page(1)} disabled={edge.end} aria-label="Later dates" className="grid size-9 place-items-center rounded-full border border-line bg-white text-brand-700 transition hover:border-brand-300 disabled:opacity-35">
            <Icon name="chevron_right" className="text-xl" />
          </button>
        </div>
      </div>
      <div className="relative">
        <div ref={ref} onScroll={sync} className="no-scrollbar flex w-full snap-x gap-2 overflow-x-auto scroll-smooth pb-1" role="listbox" aria-label="Dates">
          {days.map((d) => (
            <button
              key={d}
              data-day={d}
              type="button"
              role="option"
              aria-selected={d === value}
              onClick={() => onChange(d)}
              className={cn(
                "flex w-[4.25rem] shrink-0 snap-start flex-col items-center rounded-2xl border py-2.5 transition",
                d === value ? "border-brand-600 bg-brand-600 text-white shadow-soft" : "border-line bg-white hover:border-brand-300",
              )}
            >
              <span className="text-[11px] font-semibold uppercase opacity-80">{dayLabel(d, { weekday: "short" })}</span>
              <span className="text-xl font-bold leading-tight">{dayLabel(d, { day: "numeric" })}</span>
              <span className="text-[11px] opacity-80">{dayLabel(d, { month: "short" })}</span>
            </button>
          ))}
        </div>
        {!edge.start && <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-white to-transparent" />}
        {!edge.end && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent" />}
      </div>
    </div>
  );
}
