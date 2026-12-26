"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { submitContact, type PublicState } from "@/app/(site)/actions";

const field = "block w-full rounded-xl border border-line bg-white px-4 py-3 text-[15px] text-ink placeholder:text-gray-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100";

export function ContactForm({ successMessage, source = "contact" }: { successMessage?: string; source?: string }) {
  const [state, action] = useActionState(submitContact, {} as PublicState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state.ok) return;
    ref.current?.reset();
    // On phones, open WhatsApp straight away with the enquiry filled in; on computers the button below does it.
    if (state.whatsapp && window.matchMedia("(pointer: coarse)").matches) {
      const t = setTimeout(() => window.location.assign(state.whatsapp!), 1200);
      return () => clearTimeout(t);
    }
  }, [state]);
  const err = (k: string) => state.fieldErrors?.[k];
  return (
    <form ref={ref} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="source" value={source} />
      <div className="hidden" aria-hidden="true">
        <label>
          Company <input name="company" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.ok && (
        <p role="status" className="flex gap-2 rounded-2xl bg-brand-50 p-4 text-sm font-medium text-brand-800">
          <Icon name="check_circle" className="text-brand-600" /> {successMessage || state.message}
        </p>
      )}
      {state.ok && state.whatsapp && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#25D366]/40 bg-[#25D366]/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium text-ink">Get a faster reply: send this enquiry to us on WhatsApp too.</p>
          <a href={state.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp shrink-0">
            <Icon name="chat" /> Send on WhatsApp
          </a>
        </div>
      )}
      {state.error && (
        <p role="alert" className="flex gap-2 rounded-2xl bg-red-50 p-4 text-sm font-medium text-red-700">
          <Icon name="error" /> {state.error}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <F label="Full Name" name="name" err={err("name")} required autoComplete="name" />
        <F label="Email Address" name="email" type="email" err={err("email")} required autoComplete="email" />
        <F label="Phone Number" name="phone" type="tel" err={err("phone")} autoComplete="tel" />
        <F label="Subject" name="subject" err={err("subject")} />
      </div>
      <div>
        <label htmlFor="cf-message" className="mb-1.5 block text-sm font-semibold text-ink">
          Your Message <span className="text-red-600">*</span>
        </label>
        <textarea id="cf-message" name="message" rows={5} required className={cn(field, err("message") && "border-red-400")} aria-invalid={!!err("message")} />
        {err("message") && <p className="mt-1 text-xs text-red-600">{err("message")}</p>}
      </div>
      <p className="text-xs leading-relaxed text-muted">
        We use your details only to reply to your enquiry. Please don&apos;t include medical details here; your practitioner will go through them with you. See our{" "}
        <Link href="/privacy-policy/" className="font-semibold text-brand-700 underline">Privacy Policy</Link>.
      </p>
      <Submit />
    </form>
  );
}
function F({ label, name, type = "text", err, required, autoComplete }: { label: string; name: string; type?: string; err?: string; required?: boolean; autoComplete?: string }) {
  return (
    <div>
      <label htmlFor={`cf-${name}`} className="mb-1.5 block text-sm font-semibold text-ink">
        {label} {required && <span className="text-red-600">*</span>}
      </label>
      <input id={`cf-${name}`} name={name} type={type} required={required} autoComplete={autoComplete} className={cn(field, err && "border-red-400")} aria-invalid={!!err} />
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
    </div>
  );
}
function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-primary w-full sm:w-auto">
      <Icon name={pending ? "hourglass_top" : "send"} className={cn(pending && "animate-spin")} />
      {pending ? "Sending…" : "Send Message"}
    </button>
  );
}
