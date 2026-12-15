"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { ActionForm, Modal, SubmitButton, type ActionState } from "@/components/admin/client";
import { inputCls, Field } from "@/components/admin/ui";
import { cn } from "@/lib/utils";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;
type Opt = { id: number; name: string };
type Slot = { time: string; available: boolean; remaining: number; reason?: string };

const t12 = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

/** Live slot picker: writes hidden inputs `date` and `time`. */
export function SlotPicker({
  locationId,
  serviceId,
  excludeBookingId,
  defaultDate,
  today,
}: {
  locationId: number | null;
  serviceId?: number | null;
  excludeBookingId?: number;
  defaultDate: string;
  today: string;
}) {
  const [date, setDate] = useState(defaultDate);
  const key = `${locationId}|${serviceId ?? ""}|${date}|${excludeBookingId ?? ""}`;
  const [pick, setPick] = useState({ key: "", time: "" });
  const time = pick.key === key ? pick.time : "";
  const setTime = (t: string) => setPick({ key, time: t });
  const [data, setData] = useState<{ key: string; slots: Slot[]; closed: string }>({ key: "", slots: [], closed: "" });
  const loading = !!locationId && !!date && data.key !== key;
  const slots = data.slots;
  const closed = data.closed;
  useEffect(() => {
    if (!locationId || !date) return;
    let alive = true;
    const q = new URLSearchParams({ location: String(locationId), date });
    if (serviceId) q.set("service", String(serviceId));
    if (excludeBookingId) q.set("exclude", String(excludeBookingId));
    fetch(`/api/booking/slots/?${q}`)
      .then((r) => r.json())
      .then((j) => alive && setData({ key, slots: j.slots ?? [], closed: j.open ? "" : j.closedReason || "Closed" }))
      .catch(() => alive && setData({ key, slots: [], closed: "Couldn't load availability" }));
    return () => {
      alive = false;
    };
  }, [key, locationId, serviceId, date, excludeBookingId]);
  return (
    <div className="space-y-3">
      <input type="hidden" name="time" value={time} />
      <Field label="Date" name="date" required>
        <input type="date" name="date" id="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} required />
      </Field>
      <div>
        <p className="mb-1.5 text-sm font-medium">
          Time slot <span className="text-red-600">*</span>
        </p>
        {!locationId ? (
          <p className="text-sm text-muted">Choose a clinic first.</p>
        ) : loading ? (
          <p className="text-sm text-muted">Loading availability…</p>
        ) : closed ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{closed}</p>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {slots?.map((s) => (
              <button
                key={s.time}
                type="button"
                disabled={!s.available}
                onClick={() => setTime(s.time)}
                title={s.available ? `${s.remaining} place(s) left` : s.reason}
                className={cn(
                  "rounded-lg border px-2 py-2 text-xs font-semibold",
                  !s.available ? "cursor-not-allowed border-transparent bg-gray-100 text-gray-400 line-through" : time === s.time ? "border-brand-600 bg-brand-600 text-white" : "border-line hover:bg-brand-50",
                )}
              >
                {t12(s.time)}
                {s.available && <span className="block text-[10px] font-normal opacity-75">{s.remaining} left</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function NewBookingForm({
  action,
  locations,
  services,
  doctors,
  today,
  canAssign,
  canConfirm,
}: {
  action: Action;
  locations: Opt[];
  services: (Opt & { price: string; duration: number })[];
  doctors: Opt[];
  today: string;
  canAssign: boolean;
  canConfirm: boolean;
}) {
  const [loc, setLoc] = useState<number | null>(locations.length === 1 ? locations[0].id : null);
  const [svc, setSvc] = useState<number | null>(null);
  const [idem] = useState(() => `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  return (
    <ActionForm action={action} className="grid gap-6 lg:grid-cols-2">
      {(s) => (
        <>
          <input type="hidden" name="idem" value={idem} />
          <section className="space-y-4 rounded-2xl border border-line bg-white p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Icon name="person" className="text-brand-600" /> Customer
            </h2>
            <Field label="Full name" name="name" required error={s.fieldErrors?.name}>
              <input name="name" id="name" required className={inputCls} />
            </Field>
            <Field label="Mobile (UK)" name="mobile" required hint="Existing customers are matched by mobile." error={s.fieldErrors?.mobile}>
              <input name="mobile" id="mobile" type="tel" required className={inputCls} placeholder="07123 456789" />
            </Field>
            <Field label="Email" name="email" error={s.fieldErrors?.email}>
              <input name="email" id="email" type="email" className={inputCls} />
            </Field>
            <Field label="Customer notes" name="notes">
              <textarea name="notes" id="notes" rows={3} className={inputCls} />
            </Field>
            <Field label="Internal notes (staff only)" name="internalNotes">
              <textarea name="internalNotes" id="internalNotes" rows={2} className={inputCls} />
            </Field>
          </section>
          <section className="space-y-4 rounded-2xl border border-line bg-white p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Icon name="event" className="text-brand-600" /> Appointment
            </h2>
            <Field label="Clinic" name="locationId" required>
              <select name="locationId" id="locationId" required className={inputCls} value={loc ?? ""} onChange={(e) => setLoc(Number(e.target.value) || null)}>
                <option value="">Select clinic…</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Treatment / service" name="serviceId" required>
              <select name="serviceId" id="serviceId" required className={inputCls} value={svc ?? ""} onChange={(e) => setSvc(Number(e.target.value) || null)}>
                <option value="">Select service…</option>
                {services.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.duration} min · {x.price}
                  </option>
                ))}
              </select>
            </Field>
            <SlotPicker locationId={loc} serviceId={svc} defaultDate={today} today={today} />
            <div className="grid gap-4 sm:grid-cols-2">
              {canAssign && (
                <Field label="Doctor" name="doctorId">
                  <select name="doctorId" id="doctorId" className={inputCls}>
                    <option value="">Unassigned</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Initial status" name="status">
                <select name="status" id="status" className={inputCls} defaultValue={canConfirm ? "CONFIRMED" : "PENDING"}>
                  <option value="PENDING">Pending</option>
                  {canConfirm && <option value="CONFIRMED">Confirmed</option>}
                </select>
              </Field>
              <Field label="Source" name="source">
                <select name="source" id="source" className={inputCls}>
                  <option value="phone">Phone</option>
                  <option value="walk-in">Walk-in</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="admin">Other</option>
                </select>
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="notify" defaultChecked className="size-4 accent-[var(--color-brand-600)]" /> Send confirmation to customer
            </label>
            <SubmitButton icon="event_available">Create booking</SubmitButton>
          </section>
        </>
      )}
    </ActionForm>
  );
}

/** Button that opens a modal containing an ActionForm. */
export function ModalAction({ label, icon, title, variant = "secondary", children, action, hidden, wide }: { label: string; icon: string; title: string; variant?: "primary" | "secondary" | "danger" | "soft"; children: React.ReactNode; action: Action; hidden: Record<string, string | number>; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const cls = {
    primary: "bg-brand-600 text-white hover:bg-brand-700",
    secondary: "border border-line bg-white hover:bg-gray-50",
    danger: "bg-red-600 text-white hover:bg-red-700",
    soft: "bg-brand-50 text-brand-700 hover:bg-brand-100",
  }[variant];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn("inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold", cls)}>
        <Icon name={icon} className="text-lg" /> {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} wide={wide}>
        <ActionForm action={action} onSuccess={() => setOpen(false)} className="space-y-4">
          {Object.entries(hidden).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={String(v)} />
          ))}
          {children}
        </ActionForm>
      </Modal>
    </>
  );
}
