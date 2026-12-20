"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { ActionForm, Modal, SubmitButton, type ActionState } from "@/components/admin/client";
import { inputCls, Field } from "@/components/admin/ui";
import { cn } from "@/lib/utils";
import { SlotPicker, type DoctorOpt } from "./SlotPicker";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;
type Opt = { id: number; name: string };
export function NewBookingForm({
  action,
  locations,
  services,
  doctors,
  today,
  canConfirm,
  canPrice,
  maxSessions,
  initial,
}: {
  action: Action;
  locations: Opt[];
  services: (Opt & { price: number | null; duration: number })[];
  doctors: DoctorOpt[];
  today: string;
  canConfirm: boolean;
  canPrice: boolean;
  maxSessions: number;
  initial: { date: string; time: string; locationId: number | null; practitionerId: number | null };
}) {
  const [loc, setLoc] = useState<number | null>(initial.locationId ?? (locations.length === 1 ? locations[0].id : null));
  const [svc, setSvc] = useState<number | null>(null);
  const [gender, setGender] = useState(doctors.find((d) => d.id === initial.practitionerId)?.gender ?? "");
  const [sessions, setSessions] = useState(1);
  const [price, setPrice] = useState("");
  const [idem] = useState(() => `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const service = services.find((x) => x.id === svc);
  const editable = !!service && (canPrice || service.price == null);
  const unit = Number(price) || 0;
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
            <Field label="Male or female" name="gender" required hint="Male customers are booked with male practitioners, female customers with female practitioners." error={s.fieldErrors?.gender}>
              <select name="gender" id="gender" required value={gender} onChange={(e) => setGender(e.target.value)} className={inputCls}>
                <option value="">Select…</option>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
              </select>
            </Field>
            <Field label="Mobile (UK)" name="mobile" required hint="Existing customers are matched by mobile." error={s.fieldErrors?.mobile}>
              <input name="mobile" id="mobile" type="tel" required className={inputCls} placeholder="07123 456789" />
            </Field>
            <Field label="Email" name="email" hint="Confirmations are sent here." error={s.fieldErrors?.email}>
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
            <Field label="Treatment" name="serviceId" required>
              <select
                name="serviceId"
                id="serviceId"
                required
                className={inputCls}
                value={svc ?? ""}
                onChange={(e) => {
                  const id = Number(e.target.value) || null;
                  setSvc(id);
                  setPrice(services.find((x) => x.id === id)?.price?.toFixed(2) ?? "");
                }}
              >
                <option value="">Select treatment…</option>
                {services.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.duration} min{x.price != null ? ` · £${x.price.toFixed(2)}` : " · no price set"}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Sessions" name="sessions" required>
                <input type="number" min={1} max={maxSessions} name="sessions" id="sessions" value={sessions} onChange={(e) => setSessions(Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
              </Field>
              <Field label="Price per session (£)" name="unitPrice" required>
                <input type="number" step="0.01" min={0} name="unitPrice" id="unitPrice" required value={price} readOnly={!editable} onChange={(e) => setPrice(e.target.value)} className={cn(inputCls, !editable && "bg-gray-50")} />
              </Field>
              <Field label="Promo code" name="promoCode">
                <input name="promoCode" id="promoCode" className={cn(inputCls, "uppercase")} />
              </Field>
            </div>
            {service && unit > 0 && (
              <p className="text-sm text-muted">
                {sessions} × £{unit.toFixed(2)} = <strong className="text-ink">£{(sessions * unit).toFixed(2)}</strong> before any promo code. {sessions > 1 && "Book the first session now; the rest can be scheduled later."}
              </p>
            )}
            <SlotPicker locationId={loc} serviceId={svc} gender={gender || null} doctors={doctors} defaultDoctor={initial.practitionerId} defaultDate={initial.date} defaultTime={initial.time} today={today} />
            <div className="grid gap-4 sm:grid-cols-2">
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

/** Clinic + practitioner + time for moving a booking. Availability follows the chosen clinic. */
export function RescheduleFields({
  locations,
  doctors,
  current,
  date,
  today,
}: {
  locations: Opt[];
  doctors: DoctorOpt[];
  current: { id: number; locationId: number; serviceId: number | null; practitionerId: number | null; gender: string | null };
  date: string;
  today: string;
}) {
  const [loc, setLoc] = useState(current.locationId);
  return (
    <>
      <Field label="Clinic" name="locationId">
        <select name="locationId" id="locationId" value={loc} onChange={(e) => setLoc(Number(e.target.value))} className={inputCls}>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </Field>
      <SlotPicker locationId={loc} serviceId={current.serviceId} excludeBookingId={current.id} gender={current.gender} doctors={doctors} defaultDoctor={current.practitionerId} defaultDate={date} today={today} />
    </>
  );
}
