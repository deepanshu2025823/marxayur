"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, type ActionState } from "@/components/admin/client";
import { Field, inputCls } from "@/components/admin/ui";
import { cn } from "@/lib/utils";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;
type Choice = { inTime: boolean; single: boolean; maxRefund: number; cutoff: number };

/** What happens to the money / session when a session is cancelled. */
export function CancelChoice({ inTime, single, maxRefund, cutoff }: Choice) {
  const opts = [
    ...(inTime && !single ? [{ v: "CREDIT", label: "Give the session back to the package", hint: "The customer can book it again for another day." }] : []),
    ...(maxRefund > 0 ? [{ v: "REFUND", label: "Refund this session", hint: `Up to £${maxRefund.toFixed(2)}. Online payments go back to the card.` }] : []),
    { v: "NONE", label: "No refund", hint: inTime ? "Nothing was paid for this session, or no refund is due." : `Less than ${cutoff} hours before the appointment: not eligible for a refund.` },
  ];
  const [v, setV] = useState(opts[0].v);
  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Refund</legend>
        {opts.map((o) => (
          <label key={o.v} className={cn("flex cursor-pointer gap-3 rounded-xl border p-3 text-sm", v === o.v ? "border-brand-600 bg-brand-50/60" : "border-line bg-white")}>
            <input type="radio" name="outcome" value={o.v} checked={v === o.v} onChange={() => setV(o.v)} className="mt-0.5 size-4 accent-[var(--color-brand-600)]" />
            <span>
              <span className="block font-semibold">{o.label}</span>
              <span className="block text-xs text-muted">{o.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {v === "REFUND" && (
        <Field label="Refund amount (£)" name="amount" required>
          <input type="number" step="0.01" min="0.01" max={maxRefund} name="amount" id="amount" required defaultValue={maxRefund.toFixed(2)} className={inputCls} />
        </Field>
      )}
      <Field label="Note (optional)" name="note">
        <textarea name="note" id="note" rows={2} className={inputCls} />
      </Field>
    </div>
  );
}

export function DecideCancel({ action, requestId, ...choice }: Choice & { action: Action; requestId: number }) {
  const [mode, setMode] = useState<"" | "approve" | "reject">("");
  if (!mode)
    return (
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setMode("approve")} className="min-h-10 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
          Approve…
        </button>
        <button type="button" onClick={() => setMode("reject")} className="min-h-10 rounded-xl border border-line bg-white px-4 text-sm font-semibold hover:bg-gray-50">
          Decline…
        </button>
      </div>
    );
  return (
    <ActionForm action={action} onSuccess={() => setMode("")} className="space-y-4 rounded-xl bg-white p-4 ring-1 ring-line">
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="decision" value={mode} />
      {mode === "approve" ? (
        <CancelChoice {...choice} />
      ) : (
        <Field label="Message to the customer" name="note" hint="Sent with the email that says the appointment is still booked.">
          <textarea name="note" id="note" rows={3} className={inputCls} />
        </Field>
      )}
      <div className="flex gap-2">
        <SubmitButton icon={mode === "approve" ? "check" : "close"} variant={mode === "approve" ? "primary" : "danger"} pendingText="Working…">
          {mode === "approve" ? "Approve cancellation" : "Decline request"}
        </SubmitButton>
        <button type="button" onClick={() => setMode("")} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-gray-100">
          Back
        </button>
      </div>
    </ActionForm>
  );
}
