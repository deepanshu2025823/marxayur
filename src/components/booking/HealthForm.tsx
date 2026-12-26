"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import type { ActionState } from "@/components/admin/client";
import { cn } from "@/lib/utils";
import { CONSENT } from "@/lib/consent";
import { INTAKE_DECLARATION, INTAKE_SECTIONS, NONE_OF_THESE, type IntakeAnswers, type IntakeField } from "@/lib/intake";

type Action = (s: ActionState, f: FormData) => Promise<ActionState>;
const input = "block w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 aria-[invalid=true]:border-red-500";

function Question({ f, value, error }: { f: IntakeField; value: string | string[] | undefined; error?: string }) {
  const id = `q-${f.key}`;
  const errId = error ? `${id}-err` : undefined;
  const label = (
    <>
      {f.label}
      {f.required && <span className="text-red-600"> *</span>}
    </>
  );
  const hint = f.hint && <p className="mt-1 text-xs text-muted">{f.hint}</p>;
  const err = error && (
    <p id={errId} className="mt-1 text-sm font-medium text-red-700">
      {error}
    </p>
  );
  if (f.type === "radio" || f.type === "checks")
    return (
      <fieldset aria-describedby={errId}>
        <legend className="mb-2 text-sm font-medium">{label}</legend>
        {hint}
        <div className={cn("grid gap-2", f.type === "checks" ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
          {f.options.map((o) => {
            const on = Array.isArray(value) ? value.includes(o) : value === o;
            return (
              <label key={o} className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-white px-3 py-2.5 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input
                  type={f.type === "radio" ? "radio" : "checkbox"}
                  name={f.key}
                  value={o}
                  defaultChecked={on}
                  required={f.type === "radio" && f.required}
                  className="mt-0.5 size-4 shrink-0 accent-brand-700"
                  onChange={
                    f.type === "checks"
                      ? (e) => {
                          // "None of these" clears the others, and the other way round.
                          const box = e.currentTarget;
                          if (!box.checked) return;
                          box.form?.querySelectorAll<HTMLInputElement>(`input[name="${f.key}"]`).forEach((x) => {
                            if (x !== box && (o === NONE_OF_THESE || x.value === NONE_OF_THESE)) x.checked = false;
                          });
                        }
                      : undefined
                  }
                />
                <span>{o}</span>
              </label>
            );
          })}
        </div>
        {err}
      </fieldset>
    );
  const common = { id, name: f.key, required: f.required, defaultValue: typeof value === "string" ? value : "", "aria-invalid": !!error, "aria-describedby": errId, className: input };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {f.type === "textarea" ? <textarea rows={3} maxLength={f.max} {...common} /> : <input type={f.type} maxLength={f.type === "date" ? undefined : (f.max ?? 200)} autoComplete={f.type === "tel" ? "tel" : "off"} {...common} />}
      {hint}
      {err}
    </div>
  );
}

export function HealthForm({ orderId, reference, initial, save, remove, sent }: { orderId: number; reference: string; initial: IntakeAnswers; save: Action; remove: Action; sent: string | null }) {
  const router = useRouter();
  const [state, act, pending] = useActionState(save, {} as ActionState);
  const [delState, delAct, deleting] = useActionState(remove, {} as ActionState);
  const top = useRef<HTMLDivElement>(null);
  const fe = state.fieldErrors ?? {};
  useEffect(() => {
    if (state.ok || state.error) top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (state.ok) router.refresh();
  }, [state, router]);
  useEffect(() => {
    if (delState.ok) router.push("/account/");
  }, [delState, router]);

  if (state.ok)
    return (
      <div ref={top} className="card p-6 text-center sm:p-10">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand-50 text-brand-700">
          <Icon name="verified_user" className="text-4xl" />
        </span>
        <h2 className="mt-4 text-2xl font-semibold">Health form sent</h2>
        <p className="mx-auto mt-2 max-w-md text-muted">{state.message} Only your practitioner can read it. You can update it any time before your appointment.</p>
        <Link href={`/account/?ref=${reference}`} className="btn btn-primary mt-6">
          <Icon name="arrow_back" /> Back to my bookings
        </Link>
      </div>
    );

  return (
    <div ref={top} className="scroll-mt-28 space-y-6">
      {state.error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {state.error}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          startTransition(() => act(data));
        }}
        className="space-y-6"
      >
        <input type="hidden" name="orderId" value={orderId} />
        {INTAKE_SECTIONS.map((s) => (
          <section key={s.title} className="card p-5 sm:p-7">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Icon name={s.icon} className="text-brand-600" /> {s.title}
            </h2>
            {s.intro && <p className="mt-1 text-sm text-muted">{s.intro}</p>}
            <div className="mt-5 space-y-5">
              {s.fields.map((f) => (
                <Question key={f.key} f={f} value={initial[f.key]} error={fe[f.key]} />
              ))}
            </div>
          </section>
        ))}
        <section className="card space-y-4 p-5 sm:p-7">
          {(
            [
              ["declaration", INTAKE_DECLARATION],
              ["healthConsent", CONSENT.health],
            ] as const
          ).map(([k, text]) => (
            <div key={k}>
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" name={k} required defaultChecked={false} aria-invalid={!!fe[k]} className="mt-0.5 size-5 shrink-0 accent-brand-700" />
                <span>
                  {text} <span className="text-red-600">*</span>
                </span>
              </label>
              {fe[k] && <p className="ml-8 mt-1 text-sm font-medium text-red-700">{fe[k]}</p>}
            </div>
          ))}
          <p className="flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-xs text-brand-900">
            <Icon name="lock" className="text-base" /> Your answers are encrypted and only your practitioner can read them. Read our{" "}
            <Link href="/privacy-policy/" className="font-semibold underline">
              Privacy Policy
            </Link>
            .
          </p>
          <button disabled={pending} className="btn btn-primary w-full sm:w-auto">
            <Icon name={pending ? "hourglass_top" : "send"} className={pending ? "animate-spin" : ""} /> {pending ? "Sending…" : sent ? "Update my health form" : "Send my health form"}
          </button>
        </section>
      </form>
      {sent && (
        <form
          action={delAct}
          onSubmit={(e) => {
            if (!confirm("Delete your health form? Your practitioner will no longer see it, and may ask you these questions at the clinic.")) e.preventDefault();
          }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4 text-sm"
        >
          <input type="hidden" name="orderId" value={orderId} />
          <span className="text-muted">Changed your mind? You can withdraw your consent and delete this form.</span>
          <button disabled={deleting} className="btn btn-ghost text-red-700">
            <Icon name="delete" /> Delete my health form
          </button>
          {delState.error && <p className="w-full text-red-700">{delState.error}</p>}
        </form>
      )}
    </div>
  );
}
