"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { CONSENT } from "@/lib/consent";

type Loc = { id: number; slug: string; name: string; shortName: string; address: string; hoursText: string | null; landline: string | null; mobile: string | null; bookingNote: string | null };
type Pkg = {
  id: number;
  name: string;
  includes: string | null;
  description: string | null;
  serviceId: number;
  sessions: number;
  validityMonths: number;
  regularPrice: number | null;
  price: number;
  persons: number;
  durationMin: number;
};
type Svc = {
  id: number;
  slug: string;
  name: string;
  subtitle: string | null;
  shortDesc: string | null;
  category: string;
  durationMin: number;
  durationLabel: string | null;
  price: number;
  image: string | null;
  imageAlt: string | null;
};
type Gender = "MALE" | "FEMALE";
type Doctor = { id: number; name: string; role: string; photo: string | null; experience: string | null; gender: Gender; locationId: number };
type Options = {
  enabled: boolean;
  payOnline: boolean;
  locations: Loc[];
  services: Svc[];
  packages: Pkg[];
  notice: string;
  closedNotes: { name: string; note: string }[];
  doctors: Doctor[];
  settings: { advanceDays: number; requireEmail: boolean; maxSessions: number; intro: string; cancellationPolicy: string; successMessage: string };
  today: string;
};
type Slot = { time: string; available: boolean; doctorIds: number[] };
type Quote = { subtotal: number; discount: number; freeSessions: number; total: number; promo: { code: string; label: string } | null };

const STEPS = [
  { key: "clinic", label: "Clinic", icon: "location_on" },
  { key: "service", label: "Treatment", icon: "spa" },
  { key: "doctor", label: "Doctor", icon: "medical_services" },
  { key: "time", label: "Date & Time", icon: "event" },
  { key: "details", label: "Details", icon: "person" },
] as const;
const TIME = 3;
const DETAILS = 4;

const gbp = (n: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
const addDays = (s: string, n: number) => new Date(Date.parse(s + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const dayLabel = (s: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(s + "T00:00:00Z"));
const t12 = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const plural = (n: number) => `${n} session${n === 1 ? "" : "s"}`;

export function BookingWizard({ initialService, initialLocation, unfinished }: { initialService?: string; initialLocation?: string; unfinished?: { state: string; order?: string; token?: string } }) {
  const [opts, setOpts] = useState<Options | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [step, setStep] = useState(0);
  const [locationId, setLocationId] = useState<number | null>(null);
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [sessions, setSessions] = useState(1);
  const [packageId, setPackageId] = useState<number | null>(null);
  const [gender, setGender] = useState<Gender | null>(null);
  const [doctorPick, setDoctorPick] = useState<number | null>(null); // null = any available
  const [date, setDate] = useState<string>("");
  const [nonce, setNonce] = useState(0);

  const location = opts?.locations.find((l) => l.id === locationId) ?? null;
  const service = opts?.services.find((s) => s.id === serviceId) ?? null;
  const pkg = (packageId && opts?.packages.find((p) => p.id === packageId && p.serviceId === serviceId)) || null;
  /** "Gold Package (Full body massage …)" or the treatment name. */
  const treatmentLabel = service ? (pkg ? `${pkg.name}: ${service.name}` : service.name) : "";
  const doctors = opts?.doctors.filter((d) => d.locationId === locationId && d.gender === gender) ?? [];
  const doctorId = doctors.some((d) => d.id === doctorPick) ? doctorPick : null;

  const slotKey = `${locationId}|${serviceId}|${gender}|${doctorId}|${date}|${nonce}`;
  const [pick, setPick] = useState<{ key: string; time: string; doctorId: number | null }>({ key: "", time: "", doctorId: null });
  const [slotData, setSlotData] = useState<{ key: string; slots: Slot[]; closed: string }>({ key: "", slots: [], closed: "" });
  const slotsLoading = slotData.key !== slotKey;
  const { slots, closed } = slotData;
  const time = pick.key === slotKey ? pick.time : "";
  const finalDoctor = doctorId ?? (time ? pick.doctorId : null);
  const doctor = doctors.find((d) => d.id === finalDoctor) ?? null;

  const [form, setForm] = useState({ name: "", mobile: "", email: "", notes: "", agree: false, healthConsent: false, website: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState("");
  const [done, setDone] = useState<{ reference: string; status: string | null } | null>(null);
  const [cat, setCat] = useState("All");
  const [idem, setIdem] = useState(newKey);
  const topRef = useRef<HTMLDivElement>(null);

  // Promo code: the quote belongs to one treatment + session count and is dropped when either changes.
  const quoteKey = `${serviceId}|${sessions}`;
  const [promo, setPromo] = useState("");
  const [quoteState, setQuoteState] = useState<{ key: string; quote: Quote | null; error: string }>({ key: "", quote: null, error: "" });
  const [quoting, setQuoting] = useState(false);
  const quote = quoteState.key === quoteKey ? quoteState.quote : null;
  const promoErr = quoteState.key === quoteKey ? quoteState.error : "";
  const subtotal = pkg ? pkg.price : service ? service.price * sessions : 0;
  const total = quote?.total ?? subtotal;
  const totalSessions = sessions + (quote?.freeSessions ?? 0);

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
        if (loc) setStep(1);
      })
      .catch(() => setLoadErr("We couldn't load booking options. Please refresh or call us."));
  }, [initialLocation, initialService]);

  useEffect(() => {
    if (!locationId || !date || !gender || step !== TIME) return;
    let alive = true;
    const q = new URLSearchParams({ location: String(locationId), date, gender });
    if (serviceId) q.set("service", String(serviceId));
    if (doctorId) q.set("doctor", String(doctorId));
    fetch(`/api/booking/slots/?${q}`)
      .then((r) => r.json())
      .then((j) => alive && setSlotData({ key: slotKey, slots: j.slots ?? [], closed: j.open ? "" : j.closedReason || "No availability" }))
      .catch(() => alive && setSlotData({ key: slotKey, slots: [], closed: "Couldn't load times" }));
    return () => {
      alive = false;
    };
  }, [slotKey, locationId, serviceId, gender, doctorId, date, step]);

  const days = useMemo(() => (opts ? Array.from({ length: Math.min(opts.settings.advanceDays + 1, 90) }, (_, i) => addDays(opts.today, i)) : []), [opts]);
  const categories = useMemo(() => ["All", ...Array.from(new Set(opts?.services.map((s) => s.category) ?? []))], [opts]);

  const go = (n: number) => {
    setStep(n);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  async function applyPromo() {
    if (!promo.trim()) {
      setQuoteState({ key: "", quote: null, error: "" });
      return;
    }
    setQuoting(true);
    try {
      const r = await fetch("/api/booking/quote/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ serviceId, sessions, promoCode: promo, mobile: form.mobile, email: form.email }) });
      const j = await r.json();
      setQuoteState({ key: quoteKey, quote: r.ok ? j : null, error: r.ok ? "" : j.error || "This promo code can't be used." });
    } catch {
      setQuoteState({ key: quoteKey, quote: null, error: "Couldn't check the code. Please try again." });
    } finally {
      setQuoting(false);
    }
  }

  function validate() {
    const e: Record<string, string> = {};
    if (form.name.trim().length < 2) e.name = "Please enter your full name";
    const m = form.mobile.replace(/[\s()\-.]/g, "");
    if (!/^(?:(?:\+44|0044|44)0?|0)7\d{9}$/.test(m)) e.mobile = "Enter a valid UK mobile, e.g. 07123 456789";
    if ((opts?.settings.requireEmail || form.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = "Enter a valid email address";
    if (!form.agree) e.agree = "Please accept the terms to continue";
    if (form.notes.trim() && !form.healthConsent) e.healthConsent = "Please tick this box to send us your notes, or leave the notes empty";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setSubmitErr("");
    if (!validate()) {
      // "Error should show near the button": say so here, and take them to the first field to fix.
      setSubmitErr("Please correct the details marked in red above, then press the button again.");
      requestAnimationFrame(() => {
        const bad = document.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]');
        bad?.scrollIntoView({ behavior: "smooth", block: "center" });
        bad?.focus({ preventScroll: true });
      });
      return;
    }
    if (!locationId || !serviceId || !gender || !date || !time) {
      setSubmitErr("Some booking details are missing. Please go back and choose the clinic, treatment and time.");
      return;
    }
    if (!pkg && promo.trim() && !quote?.promo) {
      setSubmitErr("Press Apply to use your promo code, or clear it.");
      return;
    }
    setSubmitting(true);
    let leaving = false;
    try {
      const res = await fetch("/api/booking/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, locationId, serviceId, sessions: pkg ? pkg.sessions : sessions, packageId: pkg?.id ?? null, gender, practitionerId: finalDoctor, promoCode: pkg ? null : (quote?.promo?.code ?? null), date, time, idempotencyKey: idem }),
      });
      const j = await res.json();
      if (!res.ok) {
        if (j.fieldErrors) setErrors(j.fieldErrors);
        setSubmitErr(j.error || "Booking failed");
        setIdem(newKey());
        setNonce((n) => n + 1); // the time may have been taken meanwhile: reload it
        if (res.status === 409 && !/promo code/i.test(j.error || "")) go(TIME);
        return;
      }
      if (j.paymentUrl) {
        leaving = true;
        window.location.assign(j.paymentUrl);
        return;
      }
      setDone({ reference: j.reference, status: j.status });
      topRef.current?.scrollIntoView({ behavior: "smooth" });
    } catch {
      setSubmitErr("Network error. Please try again.");
    } finally {
      if (!leaving) setSubmitting(false);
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
          <Summary icon="spa" label="Treatment" value={service ? `${treatmentLabel} · ${service.durationLabel || service.durationMin + " min"} · ${plural(pkg ? pkg.sessions : totalSessions)}` : ""} />
          <Summary icon="location_on" label="Clinic" value={location ? `${location.name} – ${location.address}` : ""} />
          <Summary icon="event" label={totalSessions > 1 ? "First session" : "Date"} value={`${dayLabel(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, ${t12(time)}`} />
          <Summary icon="medical_services" label="Doctor" value={doctor?.name ?? "Any available"} />
          <Summary icon="person" label="Name" value={form.name} />
          <Summary icon="payments" label="Total" value={`${gbp(total)}${opts.payOnline || total === 0 ? "" : ", pay at the clinic"}`} />
        </dl>
        <div className="flex flex-col gap-3 border-t border-line bg-gold-50 p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm">
            <Icon name="assignment" className="text-gold-600" /> Please fill in your short health form before your visit. It is encrypted and only your practitioner can read it.
          </p>
          <Link href={`/account/health-form/?ref=${done.reference}`} className="btn btn-primary shrink-0">
            <Icon name="assignment" /> Fill in health form
          </Link>
        </div>
        <div className="flex flex-col gap-3 border-t border-line p-6 sm:flex-row">
          <Link href={`/account/?ref=${done.reference}`} className="btn btn-outline">
            <Icon name="manage_search" /> {totalSessions > 1 ? "Schedule my other sessions" : "View my booking"}
          </Link>
          <Link href="/" className="btn btn-outline">
            Back to home
          </Link>
        </div>
      </div>
    );

  const stepper = (
    <div className="inline-flex items-center rounded-full border border-line bg-white" role="group" aria-label="Number of sessions">
      <button type="button" onClick={() => setSessions((n) => Math.max(1, n - 1))} disabled={sessions <= 1} aria-label="One session less" className="grid size-11 place-items-center rounded-full text-brand-700 disabled:text-gray-400">
        <Icon name="remove" />
      </button>
      <span className="min-w-8 text-center text-lg font-bold tabular-nums" aria-live="polite">
        {sessions}
      </span>
      <button type="button" onClick={() => setSessions((n) => Math.min(opts.settings.maxSessions, n + 1))} disabled={sessions >= opts.settings.maxSessions} aria-label="One session more" className="grid size-11 place-items-center rounded-full text-brand-700 disabled:text-gray-400">
        <Icon name="add" />
      </button>
    </div>
  );

  return (
    <div ref={topRef} className="scroll-mt-24">
      {unfinished && (
        <div role="status" className="mb-6 flex flex-col gap-3 rounded-2xl border border-gold-500/40 bg-gold-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex gap-2 text-sm">
            <Icon name="info" className="text-gold-600" />
            {unfinished.state === "expired" ? "The time to pay for that booking has run out, so it was released and nothing was charged. Please book again." : "Your payment wasn't completed and nothing was charged. We'll keep your time for up to 30 minutes from when you booked it."}
          </p>
          {unfinished.state !== "expired" && unfinished.order && unfinished.token && (
            <a href={`/api/booking/pay/?order=${encodeURIComponent(unfinished.order)}&t=${encodeURIComponent(unfinished.token)}`} className="btn btn-primary shrink-0">
              <Icon name="credit_card" /> Pay now
            </a>
          )}
        </div>
      )}

      {/* Stepper */}
      <ol className="mb-6 grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr_auto_1fr] items-center" aria-label="Booking steps">
        {STEPS.map((s, i) => (
          <Fragment key={s.key}>
            {i > 0 && (
              <li aria-hidden="true" className="grid place-items-center px-px sm:px-1">
                <Icon name="chevron_right" className={cn("text-base sm:text-2xl", i <= step ? "text-brand-600" : "text-gray-400")} />
              </li>
            )}
            <li className="h-full min-w-0">
              <button
                type="button"
                disabled={i > step}
                onClick={() => i < step && go(i)}
                aria-current={i === step ? "step" : undefined}
                className={cn(
                  "flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-2xl px-0.5 py-2 text-center transition lg:flex-row lg:gap-2 lg:px-3",
                  i === step ? "bg-brand-600 text-white shadow-soft" : i < step ? "bg-brand-50 text-brand-800 hover:bg-brand-100" : "bg-sand/60 text-muted",
                )}
              >
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", i === step ? "bg-white/20" : i < step ? "bg-brand-600 text-white" : "bg-white")}>
                  <Icon name={i < step ? "check" : s.icon} className="text-lg" />
                </span>
                <span className="w-full break-words text-[10px] font-semibold leading-tight min-[400px]:text-[11px] sm:text-sm lg:w-auto">{s.label}</span>
              </button>
            </li>
          </Fragment>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="card min-w-0 p-4 sm:p-6">
          {step > 0 && (
            <div className="-mt-1 mb-4 flex items-center justify-between gap-3 border-b border-line pb-3">
              <button
                type="button"
                onClick={() => {
                  setSubmitErr("");
                  go(step - 1);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 transition hover:bg-brand-50"
              >
                <Icon name="arrow_back" /> Back
              </button>
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                Step {step + 1} of {STEPS.length}
              </span>
            </div>
          )}
          {step === 0 && (
            <fieldset className="min-w-0">
              <legend className="text-xl font-semibold">Choose your clinic</legend>
              <p className="mt-1 text-sm text-muted">{opts.settings.intro}</p>
              {(opts.notice || opts.closedNotes.length > 0) && (
                <div role="note" className="mt-4 space-y-1.5 rounded-2xl bg-gold-50 px-4 py-3 text-sm ring-1 ring-gold-200">
                  {opts.notice && (
                    <p className="flex items-start gap-2 font-medium">
                      <Icon name="campaign" className="text-lg text-gold-600" /> {opts.notice}
                    </p>
                  )}
                  {opts.closedNotes.map((c) => (
                    <p key={c.name} className="flex items-start gap-2">
                      <Icon name="info" className="text-lg text-gold-600" />
                      <span>
                        <strong>{c.name}:</strong> {c.note}
                      </span>
                    </p>
                  ))}
                </div>
              )}
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {opts.locations.map((l) => (
                  <Choice
                    key={l.id}
                    active={locationId === l.id}
                    onClick={() => {
                      setLocationId(l.id);
                      go(1);
                    }}
                  >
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
                      {l.bookingNote && (
                        <span className="mt-1.5 flex items-start gap-1 text-xs font-medium text-gold-700">
                          <Icon name="info" className="text-sm" /> {l.bookingNote}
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
              <p className="mt-1 text-sm text-muted">Tap a treatment to continue. Prices are per session; you can choose how many sessions at the last step.</p>
              {opts.packages.some((p) => opts.services.some((x) => x.id === p.serviceId)) && (
                <div className="mt-5">
                  <p className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-gold-700">
                    <Icon name="redeem" className="text-lg" /> Packages
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {opts.packages
                      .filter((p) => opts.services.some((x) => x.id === p.serviceId))
                      .map((p) => (
                        <Choice
                          key={p.id}
                          active={packageId === p.id}
                          onClick={() => {
                            setPackageId(p.id);
                            setServiceId(p.serviceId);
                            setSessions(p.sessions);
                            go(2);
                          }}
                        >
                          <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-gold-50 text-gold-700">
                            <Icon name={p.persons > 1 ? "favorite" : "workspace_premium"} className="text-3xl" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block pr-6 font-semibold leading-snug text-ink">{p.name}</span>
                            {p.includes && <span className="block text-xs text-muted">{p.includes}</span>}
                            <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
                              <span className="inline-flex items-center gap-1 text-brand-700">
                                <Icon name="timer" className="text-sm" /> {p.durationMin} min · {plural(p.sessions)}
                              </span>
                              <span className="text-muted">valid {p.validityMonths} months</span>
                              <span>
                                {p.regularPrice && p.regularPrice > p.price && <s className="mr-1 text-muted">{gbp(p.regularPrice)}</s>}
                                <span className="text-sm font-bold text-ink">{gbp(p.price)}</span>
                              </span>
                            </span>
                          </span>
                        </Choice>
                      ))}
                  </div>
                  <p className="mt-5 flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-brand-700">
                    <Icon name="spa" className="text-lg" /> Single treatments
                  </p>
                </div>
              )}
              <div className="no-scrollbar -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1">
                {categories.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCat(c)}
                    aria-pressed={cat === c}
                    className={cn("min-h-10 shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition", cat === c ? "bg-brand-600 text-white" : "bg-sand text-ink/80 hover:bg-brand-50")}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {opts.services
                  .filter((s) => cat === "All" || s.category === cat)
                  .map((s) => (
                    <Choice
                      key={s.id}
                      active={serviceId === s.id && !pkg}
                      onClick={() => {
                        if (packageId) setSessions(1);
                        setPackageId(null);
                        setServiceId(s.id);
                        go(2);
                      }}
                    >
                      {s.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.image} alt={s.imageAlt || s.name} loading="lazy" className="size-16 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                          <Icon name="spa" className="text-2xl" />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block pr-6 font-semibold leading-snug text-ink">{s.name}</span>
                        {s.subtitle && <span className="block text-xs text-muted">{s.subtitle}</span>}
                        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
                          <span className="inline-flex items-center gap-1 text-brand-700">
                            <Icon name="timer" className="text-sm" /> {s.durationLabel || `${s.durationMin} min`}
                          </span>
                          <span className="text-sm font-bold text-ink">{gbp(s.price)}</span>
                        </span>
                      </span>
                    </Choice>
                  ))}
              </div>
            </fieldset>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <fieldset className="min-w-0">
                <legend className="text-xl font-semibold">Who is the treatment for?</legend>
                <p className="mt-1 text-sm text-muted">Women are treated by female practitioners, and men by male practitioners.</p>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-md">
                  {(["FEMALE", "MALE"] as const).map((g) => (
                    <Choice key={g} active={gender === g} onClick={() => setGender(g)}>
                      <Icon name={g === "FEMALE" ? "female" : "male"} className="text-2xl text-brand-700" />
                      <span className="self-center font-semibold">{g === "FEMALE" ? "Female" : "Male"}</span>
                    </Choice>
                  ))}
                </div>
              </fieldset>
              {gender && (
                <fieldset className="min-w-0">
                  <legend className="text-xl font-semibold">Choose your doctor</legend>
                  {doctors.length === 0 ? (
                    <p className="mt-3 rounded-xl bg-gold-50 px-4 py-3 text-sm">
                      No {gender.toLowerCase()} practitioner takes online bookings at {location?.name}. Please choose another clinic{location?.landline ? ` or call ${location.landline}` : ""}.
                    </p>
                  ) : (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <Choice
                        active={doctorId === null}
                        onClick={() => {
                          setDoctorPick(null);
                          go(TIME);
                        }}
                      >
                        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
                          <Icon name="groups" className="text-2xl" />
                        </span>
                        <span className="self-center">
                          <span className="block font-semibold text-ink">Any available doctor</span>
                          <span className="block text-sm text-muted">Shows the most times</span>
                        </span>
                      </Choice>
                      {doctors.map((d) => (
                        <Choice
                          key={d.id}
                          active={doctorId === d.id}
                          onClick={() => {
                            setDoctorPick(d.id);
                            go(TIME);
                          }}
                        >
                          {d.photo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={d.photo} alt="" loading="lazy" className="size-14 shrink-0 rounded-full object-cover object-top" />
                          ) : (
                            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
                              <Icon name="person" className="text-2xl" />
                            </span>
                          )}
                          <span className="min-w-0 self-center pr-5">
                            <span className="block font-semibold leading-snug text-ink">{d.name}</span>
                            <span className="block text-sm text-muted">{[d.role, d.experience].filter(Boolean).join(" · ")}</span>
                          </span>
                        </Choice>
                      ))}
                    </div>
                  )}
                </fieldset>
              )}
            </div>
          )}

          {step === TIME && (
            <fieldset className="min-w-0">
              <legend className="text-xl font-semibold">Pick a date & time</legend>
              <p className="mt-1 text-sm text-muted">
                Times when {doctorId ? doctors.find((d) => d.id === doctorId)?.name : "a doctor"} is free at {location?.name}. Tap a time to continue.
              </p>
              <DateStrip days={days} value={date} onChange={setDate} />
              <div className="mt-5" aria-live="polite">
                {slotsLoading ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="h-11 animate-pulse rounded-xl bg-sand" />
                    ))}
                  </div>
                ) : closed ? (
                  <p className="flex items-center gap-2 rounded-xl bg-gold-50 px-4 py-3 text-sm text-ink">
                    <Icon name="event_busy" className="text-gold-600" /> {closed}. Please choose another date.
                  </p>
                ) : !slots.some((s) => s.available) ? (
                  <p className="flex items-center gap-2 rounded-xl bg-gold-50 px-4 py-3 text-sm text-ink">
                    <Icon name="event_busy" className="text-gold-600" /> No times left on this day. Please choose another date{doctorId ? " or another doctor" : ""}.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {slots.map((s) => (
                      <button
                        key={s.time}
                        type="button"
                        disabled={!s.available}
                        onClick={() => {
                          setSubmitErr("");
                          setPick({ key: slotKey, time: s.time, doctorId: null });
                          go(DETAILS);
                        }}
                        aria-pressed={time === s.time}
                        className={cn(
                          "min-h-11 rounded-xl border text-sm font-semibold transition",
                          !s.available
                            ? "cursor-not-allowed border-transparent bg-gray-100 text-gray-500 line-through"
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
              {submitErr && (
                <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {submitErr}
                </p>
              )}
            </fieldset>
          )}

          {step === DETAILS && (
            <form onSubmit={submit} noValidate>
              <h2 className="text-xl font-semibold">Your details</h2>
              <p className="mt-1 text-sm text-muted">Your confirmation goes to this email and mobile number.</p>
              {service && pkg && (
                <div className="mt-5 rounded-2xl bg-gold-50 p-4 ring-1 ring-gold-200">
                  <p className="font-semibold">
                    {pkg.name}: {plural(pkg.sessions)}
                    {pkg.persons > 1 ? " (for a couple)" : ""}
                  </p>
                  <p className="text-sm text-muted">
                    {pkg.regularPrice && pkg.regularPrice > pkg.price && <s className="mr-1.5">{gbp(pkg.regularPrice)}</s>}
                    <strong className="text-ink">{gbp(pkg.price)}</strong> for the package · use within {pkg.validityMonths} months of your first session.
                    <span className="block text-xs">The time you picked is your first session; schedule the others from your account.</span>
                  </p>
                </div>
              )}
              {service && !pkg && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand-50/70 p-4">
                  <div>
                    <p className="font-semibold">How many sessions?</p>
                    <p className="text-sm text-muted">
                      {sessions} × {gbp(service.price)} = <strong className="text-ink">{gbp(subtotal)}</strong>
                      {sessions > 1 && <span className="block text-xs">The time you picked is your first session; schedule the others from your account.</span>}
                    </p>
                  </div>
                  {stepper}
                </div>
              )}
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className={cn("sm:col-span-2", pkg && "hidden")}>
                  <label htmlFor="promo" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium">
                    <Icon name="local_offer" className="text-base text-gold-600" /> Promo / discount code <span className="text-muted">(optional)</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="promo"
                      value={promo}
                      autoComplete="off"
                      onChange={(e) => {
                        setPromo(e.target.value.toUpperCase());
                        setQuoteState({ key: "", quote: null, error: "" });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          applyPromo();
                        }
                      }}
                      className="block min-w-0 flex-1 rounded-xl border border-line px-3.5 py-2.5 font-mono text-sm uppercase focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
                    />
                    <button type="button" onClick={applyPromo} disabled={quoting || !promo.trim()} className="btn btn-outline shrink-0 disabled:opacity-60">
                      {quoting ? "Checking…" : "Apply"}
                    </button>
                  </div>
                  <p aria-live="polite" className="text-sm">
                    {promoErr && <span className="mt-1.5 block font-medium text-red-700">{promoErr}</span>}
                    {quote?.promo && (
                      <span className="mt-1.5 flex items-center gap-1 font-medium text-brand-700">
                        <Icon name="check_circle" className="text-base" /> {quote.promo.code}: {quote.promo.label}
                      </span>
                    )}
                  </p>
                </div>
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
                    maxLength={1500}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="block w-full rounded-xl border border-line px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
                    placeholder="Anything we should know before your visit?"
                  />
                  <p className="mt-1.5 text-xs text-muted">Only your practitioner can read these notes. They are stored encrypted.</p>
                  {form.notes.trim() && (
                    <label className="mt-3 flex items-start gap-3 rounded-xl border border-gold-200 bg-gold-50/60 p-3 text-sm">
                      <input type="checkbox" aria-invalid={!!errors.healthConsent} checked={form.healthConsent} onChange={(e) => setForm({ ...form, healthConsent: e.target.checked })} className="mt-0.5 size-5 shrink-0 accent-[var(--color-brand-600)]" />
                      <span>
                        {CONSENT.health}
                        {errors.healthConsent && <span className="mt-1 block font-medium text-red-600">{errors.healthConsent}</span>}
                      </span>
                    </label>
                  )}
                </div>
                <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} aria-hidden />
                <div className="rounded-xl bg-sand/60 p-4 text-sm sm:col-span-2">
                  <p className="font-semibold">Cancellation policy</p>
                  <p className="mt-1">{opts.settings.cancellationPolicy}</p>
                  <label className="mt-3 flex items-start gap-3">
                    <input type="checkbox" aria-invalid={!!errors.agree} checked={form.agree} onChange={(e) => setForm({ ...form, agree: e.target.checked })} className="mt-0.5 size-5 shrink-0 accent-[var(--color-brand-600)]" />
                    <span>
                      I agree to the cancellation policy, the{" "}
                      <Link href="/terms-conditions/" target="_blank" className="font-semibold text-brand-700 underline">
                        Terms & Conditions
                      </Link>{" "}
                      and the{" "}
                      <Link href="/privacy-policy/" target="_blank" className="font-semibold text-brand-700 underline">
                        Privacy Policy
                      </Link>
                      .{errors.agree && <span className="mt-1 block font-medium text-red-600">{errors.agree}</span>}
                    </span>
                  </label>
                </div>
              </div>
              {/* What they are about to book, right above the button (on a phone the summary panel is far below). */}
              <div className="mt-6 rounded-2xl border border-brand-100 bg-brand-50/60 p-4 text-sm">
                <p className="eyebrow">You are booking</p>
                <dl className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                  <div>
                    <dt className="sr-only">Treatment</dt>
                    <dd className="font-semibold text-ink">{service ? `${treatmentLabel} · ${service.durationLabel || service.durationMin + " min"}${pkg ? ` · ${plural(pkg.sessions)}` : ""}` : "—"}</dd>
                  </div>
                  <div>
                    <dt className="sr-only">Date and time</dt>
                    <dd>{date && time ? `${dayLabel(date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}, ${t12(time)}` : "—"}</dd>
                  </div>
                  <div>
                    <dt className="sr-only">Clinic</dt>
                    <dd>{location?.name ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="sr-only">Practitioner and total</dt>
                    <dd>
                      {doctor?.name ?? "Any available practitioner"} · <span className="font-semibold">{gbp(total)}</span>
                    </dd>
                  </div>
                </dl>
              </div>
              {submitErr && (
                <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 ring-1 ring-red-200">
                  <Icon name="error" className="text-lg" /> {submitErr}
                </p>
              )}
              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                <button type="button" onClick={() => go(TIME)} className="btn btn-ghost">
                  <Icon name="arrow_back" /> Back
                </button>
                <button type="submit" disabled={submitting} className="btn btn-primary">
                  <Icon name={submitting ? "hourglass_top" : opts.payOnline && total > 0 ? "credit_card" : "event_available"} className={submitting ? "animate-spin" : ""} />
                  {submitting ? "Please wait…" : opts.payOnline && total > 0 ? `Pay ${gbp(total)} and book` : "Confirm booking"}
                </button>
              </div>
              <p className="mt-3 text-right text-xs text-muted">{total === 0 ? "Nothing to pay." : opts.payOnline ? "You pay on Stripe's secure page. Your appointment is confirmed as soon as the payment goes through." : `${gbp(total)} to pay at the clinic.`}</p>
            </form>
          )}

        </div>

        {/* Summary */}
        <aside className="h-max rounded-2xl border border-brand-100 bg-brand-50/60 p-5 lg:sticky lg:top-24" aria-label="Booking summary">
          <p className="eyebrow">Your appointment</p>
          <dl className="mt-4 space-y-3">
            <Summary icon="location_on" label="Clinic" value={location?.name} />
            <Summary icon="spa" label="Treatment" value={service ? `${treatmentLabel} · ${service.durationLabel || service.durationMin + " min"}` : undefined} />
            <Summary icon="medical_services" label="Doctor" value={gender ? (doctor?.name ?? "Any available") : undefined} />
            <Summary icon="event" label={sessions > 1 || pkg ? "First session" : "Date & time"} value={time ? `${dayLabel(date, { weekday: "short", day: "numeric", month: "short" })}, ${t12(time)}` : undefined} />
          </dl>
          {service && (
            <div className="mt-4 space-y-1.5 border-t border-brand-100 pt-4 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted">{pkg ? `${pkg.name} (${plural(pkg.sessions)})` : `${sessions} × ${gbp(service.price)}`}</span>
                <span className="tabular-nums">{gbp(subtotal)}</span>
              </div>
              {!!quote?.discount && (
                <div className="flex justify-between gap-3 text-brand-700">
                  <span>{quote.promo?.code}</span>
                  <span className="tabular-nums">−{gbp(quote.discount)}</span>
                </div>
              )}
              {!!quote?.freeSessions && (
                <div className="flex justify-between gap-3 text-brand-700">
                  <span>{quote.promo?.code}</span>
                  <span>+{plural(quote.freeSessions)} free</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1">
                <span className="font-semibold">Total</span>
                <span className="text-xl font-bold tabular-nums text-brand-800">{gbp(total)}</span>
              </div>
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

/** One key per attempt, so a double click or a retry never books twice. */
function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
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
