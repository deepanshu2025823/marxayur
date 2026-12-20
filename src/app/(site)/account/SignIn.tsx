"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import type { ActionState } from "@/components/admin/client";
import { enterCode, openBooking, sendCode } from "./actions";

const input = "block w-full rounded-xl border border-line px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100";
const Err = ({ s }: { s: ActionState }) =>
  s.error ? (
    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
      {s.error}
    </p>
  ) : null;

export function SignIn({ initialRef, byEmail }: { initialRef: string; byEmail: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"ref" | "email">("ref");
  const [open, openAction, opening] = useActionState(openBooking, {} as ActionState);
  const [sent, sendAction, sending] = useActionState(sendCode, {} as ActionState);
  const [code, codeAction, checking] = useActionState(enterCode, {} as ActionState);
  useEffect(() => {
    if (open.ok || code.ok) router.refresh();
  }, [open, code, router]);
  return (
    <div className="card mx-auto max-w-lg p-5 sm:p-7">
      {byEmail && (
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-sand p-1" role="group" aria-label="Sign-in method">
          {(
            [
              ["ref", "Booking reference"],
              ["email", "Email code"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={cn("min-h-10 rounded-lg text-sm font-semibold", mode === k ? "bg-white text-brand-800 shadow-sm" : "text-muted")}>
              {l}
            </button>
          ))}
        </div>
      )}
      {mode === "ref" ? (
        <form action={openAction} className="space-y-4">
          <div>
            <label htmlFor="reference" className="mb-1.5 block text-sm font-medium">
              Booking reference
            </label>
            <input id="reference" name="reference" required defaultValue={initialRef} placeholder="MA-XXXXXX" autoComplete="off" className={cn(input, "font-mono uppercase")} />
          </div>
          <div>
            <label htmlFor="mobile" className="mb-1.5 block text-sm font-medium">
              Mobile number you booked with
            </label>
            <input id="mobile" name="mobile" required type="tel" inputMode="tel" autoComplete="tel" placeholder="07123 456789" className={input} />
          </div>
          <Err s={open} />
          <button disabled={opening} className="btn btn-primary w-full">
            <Icon name={opening ? "hourglass_top" : "login"} className={opening ? "animate-spin" : ""} /> Open my booking
          </button>
        </form>
      ) : !sent.ok ? (
        <form action={sendAction} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
              Email you booked with
            </label>
            <input id="email" name="email" type="email" required autoComplete="email" className={input} />
          </div>
          <Err s={sent} />
          <button disabled={sending} className="btn btn-primary w-full">
            <Icon name={sending ? "hourglass_top" : "mail"} className={sending ? "animate-spin" : ""} /> Email me a code
          </button>
        </form>
      ) : (
        <form action={codeAction} className="space-y-4">
          <p className="text-sm text-muted">
            If <strong className="text-ink">{String(sent.data)}</strong> has bookings with us, a 6-digit code is on its way.
          </p>
          <input type="hidden" name="email" value={String(sent.data)} />
          <div>
            <label htmlFor="code" className="mb-1.5 block text-sm font-medium">
              Code from the email
            </label>
            <input id="code" name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={8} className={cn(input, "text-center font-mono text-xl tracking-[0.4em]")} />
          </div>
          <Err s={code} />
          <button disabled={checking} className="btn btn-primary w-full">
            <Icon name={checking ? "hourglass_top" : "login"} className={checking ? "animate-spin" : ""} /> Sign in
          </button>
        </form>
      )}
    </div>
  );
}
