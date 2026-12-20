"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, type ActionState } from "@/components/admin/client";
import { Card, Field, Input, inputCls, Toggle } from "@/components/admin/ui";

type Promo = {
  id: number;
  code: string;
  description: string | null;
  type: string;
  value: number;
  freeSessions: number;
  minSessions: number;
  startsOn: string;
  endsOn: string;
  maxUses: number | null;
  perCustomerLimit: number | null;
  serviceIds: number[];
  isActive: boolean;
};

export function PromoForm({ action, services, initial, canSave }: { action: (p: ActionState, f: FormData) => Promise<ActionState>; services: { id: number; name: string; subtitle: string | null }[]; initial: Promo | null; canSave: boolean }) {
  const [type, setType] = useState(initial?.type ?? "PERCENT");
  const [cap, setCap] = useState(initial?.maxUses != null ? "limited" : "unlimited");
  const [per, setPer] = useState(!initial || initial.perCustomerLimit === 1 ? "once" : initial.perCustomerLimit == null ? "unlimited" : "limited");
  return (
    <ActionForm action={action}>
      {(s) => (
        <fieldset disabled={!canSave} className="grid gap-6 lg:grid-cols-2">
          {initial && <input type="hidden" name="id" value={initial.id} />}
          <Card title="Offer">
            <div className="space-y-4">
              <Field label="Code" name="code" required hint="What the customer types, e.g. WELLNESS10" error={s.fieldErrors?.code}>
                <Input name="code" defaultValue={initial?.code} required className="font-mono uppercase" />
              </Field>
              <Field label="Customer gets" name="type" required>
                <select name="type" id="type" value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
                  <option value="PERCENT">Percentage off the price</option>
                  <option value="FIXED">Fixed amount off the price</option>
                  <option value="FREE_SESSION">Free sessions</option>
                </select>
              </Field>
              {type === "FREE_SESSION" ? (
                <Field label="Free sessions" name="freeSessions" required hint="Added on top of the sessions the customer pays for." error={s.fieldErrors?.freeSessions}>
                  <Input type="number" name="freeSessions" min={1} max={20} defaultValue={initial?.freeSessions || 1} required />
                </Field>
              ) : (
                <Field label={type === "PERCENT" ? "Discount (%)" : "Discount (£)"} name="value" required error={s.fieldErrors?.value}>
                  <Input type="number" name="value" min={0.01} max={type === "PERCENT" ? 100 : undefined} step="0.01" defaultValue={initial?.value || ""} required />
                </Field>
              )}
              <Field label="Minimum sessions to buy" name="minSessions" required hint="1 = works on any booking. With 5 and one free session, the customer buys 5 and gets 6." error={s.fieldErrors?.minSessions}>
                <Input type="number" name="minSessions" min={1} max={50} defaultValue={initial?.minSessions ?? 1} required />
              </Field>
              <Field label="Note for staff" name="description">
                <Input name="description" defaultValue={initial?.description ?? ""} />
              </Field>
              <Toggle name="isActive" label="Active" defaultChecked={initial?.isActive ?? true} />
            </div>
          </Card>
          <div className="space-y-6">
            <Card title="Limits">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Start date" name="startsOn" hint="Empty = now">
                    <Input type="date" name="startsOn" defaultValue={initial?.startsOn} />
                  </Field>
                  <Field label="End date" name="endsOn" hint="Empty = no end" error={s.fieldErrors?.endsOn}>
                    <Input type="date" name="endsOn" defaultValue={initial?.endsOn} />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Each customer can use it" name="perCustomer">
                    <select name="perCustomer" id="perCustomer" value={per} onChange={(e) => setPer(e.target.value)} className={inputCls}>
                      <option value="once">One time</option>
                      <option value="limited">A set number of times</option>
                      <option value="unlimited">Unlimited times</option>
                    </select>
                  </Field>
                  {per === "limited" && (
                    <Field label="Times per customer" name="perCustomerLimit" error={s.fieldErrors?.perCustomerLimit}>
                      <Input type="number" name="perCustomerLimit" min={1} defaultValue={initial?.perCustomerLimit ?? 2} />
                    </Field>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Total uses" name="maxUsesMode">
                    <select name="maxUsesMode" id="maxUsesMode" value={cap} onChange={(e) => setCap(e.target.value)} className={inputCls}>
                      <option value="unlimited">Unlimited</option>
                      <option value="limited">Limited</option>
                    </select>
                  </Field>
                  {cap === "limited" && (
                    <Field label="Number of uses" name="maxUses" error={s.fieldErrors?.maxUses}>
                      <Input type="number" name="maxUses" min={1} defaultValue={initial?.maxUses ?? 100} />
                    </Field>
                  )}
                </div>
              </div>
            </Card>
            <Card title="Treatments" subtitle="Leave all unticked to allow every treatment.">
              <div className="max-h-72 space-y-1 overflow-y-auto">
                {services.map((x) => (
                  <label key={x.id} className="flex min-h-9 items-center gap-2 text-sm">
                    <input type="checkbox" name="serviceIds" value={x.id} defaultChecked={initial?.serviceIds.includes(x.id)} className="size-4 accent-[var(--color-brand-600)]" />
                    {x.name} {x.subtitle && <span className="text-xs text-muted">{x.subtitle}</span>}
                  </label>
                ))}
              </div>
            </Card>
            {canSave && <SubmitButton>Save promo code</SubmitButton>}
          </div>
        </fieldset>
      )}
    </ActionForm>
  );
}
