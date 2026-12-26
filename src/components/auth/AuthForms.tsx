"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { forgotPasswordAction, loginAction, resetPasswordAction, verifyTwoFactorAction, type AuthState } from "@/app/admin/login/actions";

const fieldCls =
  "peer block h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-[15px] text-ink outline-none transition placeholder:text-gray-400 hover:border-gray-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 aria-[invalid=true]:border-red-400 aria-[invalid=true]:focus:ring-red-100";

function Submit({ children, icon }: { children: React.ReactNode; icon?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="group inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-[15px] font-medium tracking-wide text-white shadow-[0_8px_20px_-8px_rgb(11_92_55/0.6)] transition hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200 active:scale-[0.99] disabled:cursor-wait disabled:opacity-75"
    >
      {pending ? (
        <>
          <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          Please wait…
        </>
      ) : (
        <>
          {children}
          {icon && <Icon name={icon} className="text-xl transition-transform group-hover:translate-x-0.5" />}
        </>
      )}
    </button>
  );
}

function Alert({ state }: { state: AuthState }) {
  if (!state.error && !state.message) return null;
  const err = Boolean(state.error);
  return (
    <div
      role={err ? "alert" : "status"}
      className={cn(
        "mb-5 flex items-start gap-3 rounded-xl px-4 py-3 text-sm leading-snug ring-1",
        err ? "bg-red-50 text-red-800 ring-red-100" : "bg-brand-50 text-brand-800 ring-brand-100",
      )}
    >
      <Icon name={err ? "error_outline" : "check_circle_outline"} className="mt-px text-xl" />
      <span>{state.error || state.message}</span>
    </div>
  );
}

function Field({
  id,
  label,
  icon,
  action,
  hint,
  children,
}: {
  id: string;
  label: string;
  icon: string;
  action?: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
        </label>
        {action}
      </div>
      <div className="relative">
        {children}
        <Icon name={icon} className="pointer-events-none absolute left-3.5 top-3.5 text-[22px] leading-none text-gray-400 transition peer-focus:text-brand-600" />
      </div>
      {hint}
    </div>
  );
}

function PasswordInput({
  id,
  name,
  autoComplete,
  minLength,
  placeholder,
  invalid,
}: {
  id: string;
  name: string;
  autoComplete: string;
  minLength?: number;
  placeholder?: string;
  invalid?: boolean;
}) {
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const capsCheck = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.("CapsLock") ?? false);
  return (
    <>
      <input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        minLength={minLength}
        required
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        aria-describedby={caps ? `${id}-caps` : undefined}
        onKeyDown={capsCheck}
        onKeyUp={capsCheck}
        onBlur={() => setCaps(false)}
        className={cn(fieldCls, "pr-12")}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        aria-controls={id}
        className="absolute right-1 top-1 grid size-10 place-items-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
      >
        <Icon name={show ? "visibility_off" : "visibility"} className="text-[22px]" />
      </button>
      {caps && (
        <p id={`${id}-caps`} className="mt-1.5 flex items-center gap-1 text-xs font-medium text-gold-700">
          <Icon name="keyboard_capslock" className="text-sm" /> Caps Lock is on
        </p>
      )}
    </>
  );
}

export function LoginForm({ next, panel, notice }: { next?: string; panel: "admin" | "doctor"; notice?: string }) {
  const [state, action] = useActionState(loginAction, {});
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next ?? ""} />
      <input type="hidden" name="panel" value={panel} />
      {notice && !state.error ? <Alert state={{ message: notice }} /> : <Alert state={state} />}
      <Field id="email" label="Email address" icon="mail_outline">
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoFocus
          aria-invalid={state.error ? true : undefined}
          className={fieldCls}
          placeholder="name@marxayur.com"
        />
      </Field>
      <Field
        id="password"
        label="Password"
        icon="lock_outline"
        action={
          <Link href="/admin/forgot-password/" className="rounded text-sm font-medium text-brand-700 hover:text-brand-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
            Forgot password?
          </Link>
        }
      >
        <PasswordInput id="password" name="password" autoComplete="current-password" placeholder="Enter your password" invalid={Boolean(state.error)} />
      </Field>
      <div className="pt-3">
        <Submit icon="arrow_forward">Sign in</Submit>
      </div>
    </form>
  );
}

export function ForgotForm() {
  const [state, action] = useActionState(forgotPasswordAction, {});
  return (
    <form action={action} className="space-y-5">
      <Alert state={state} />
      <Field id="email" label="Email address" icon="mail_outline">
        <input id="email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus className={fieldCls} placeholder="name@marxayur.com" />
      </Field>
      <div className="pt-1">
        <Submit icon="send">Send reset link</Submit>
      </div>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, {});
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="token" value={token} />
      <Alert state={state} />
      <Field id="password" label="New password" icon="lock_outline" hint={<p className="mt-1.5 text-xs text-muted">At least 8 characters.</p>}>
        <PasswordInput id="password" name="password" autoComplete="new-password" minLength={8} invalid={Boolean(state.error)} />
      </Field>
      <Field id="confirm" label="Confirm password" icon="lock_reset">
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" minLength={8} invalid={Boolean(state.error)} />
      </Field>
      <div className="pt-2">
        <Submit icon="check">Update password</Submit>
      </div>
    </form>
  );
}

export function TwoFactorForm({ setup }: { setup?: string }) {
  const [state, action] = useActionState(verifyTwoFactorAction, {});
  return (
    <form action={action} className="space-y-5">
      {setup && <input type="hidden" name="setup" value={setup} />}
      <Alert state={state} />
      <Field id="code" label="6-digit code from your authenticator app" icon="pin">
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          required
          autoFocus
          aria-invalid={state.error ? true : undefined}
          className={cn(fieldCls, "tracking-[0.4em]")}
          placeholder="123456"
        />
      </Field>
      <div className="pt-3">
        <Submit icon="verified_user">{setup ? "Turn on & sign in" : "Verify & sign in"}</Submit>
      </div>
    </form>
  );
}
