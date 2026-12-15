import "server-only";
import { AuthError, assertPermission, type SessionUser } from "./auth";
import { ZodError } from "zod";

export type ActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
  redirectTo?: string;
  data?: unknown;
};

/**
 * Wrap a server action with permission check + error handling.
 * Usage:
 *   export const saveX = guarded("x.edit", async (user, fd) => { ...; return { ok: true, message: "Saved" } })
 *   // in client: const [state, action] = useActionState(saveX, {})
 */
export function guarded(
  perm: string | string[],
  fn: (user: SessionUser, fd: FormData) => Promise<ActionState>,
) {
  return async (_prev: ActionState, fd: FormData): Promise<ActionState> => {
    try {
      const user = await assertPermission(perm);
      return await fn(user, fd);
    } catch (e) {
      return toActionError(e);
    }
  };
}

export function toActionError(e: unknown): ActionState {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
  if (e instanceof AuthError) return { ok: false, error: e.message };
  if (e instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const i of e.issues) fieldErrors[i.path.join(".")] = i.message;
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }
  const code = (e as { code?: string })?.code;
  if (code === "P2002") return { ok: false, error: "A record with this unique value (e.g. slug/email) already exists." };
  console.error(e);
  return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." };
}

/** FormData helpers */
export const fd = {
  str: (f: FormData, k: string) => {
    const v = f.get(k);
    return typeof v === "string" ? v.trim() : "";
  },
  opt: (f: FormData, k: string) => {
    const v = f.get(k);
    const s = typeof v === "string" ? v.trim() : "";
    return s === "" ? null : s;
  },
  int: (f: FormData, k: string, d = 0) => {
    const n = parseInt(String(f.get(k) ?? ""), 10);
    return Number.isFinite(n) ? n : d;
  },
  optInt: (f: FormData, k: string) => {
    const n = parseInt(String(f.get(k) ?? ""), 10);
    return Number.isFinite(n) ? n : null;
  },
  num: (f: FormData, k: string) => {
    const s = String(f.get(k) ?? "").trim();
    if (s === "") return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  },
  bool: (f: FormData, k: string) => {
    const v = f.get(k);
    return v === "on" || v === "true" || v === "1";
  },
  json: <T = unknown>(f: FormData, k: string, d: T): T => {
    const v = f.get(k);
    if (typeof v !== "string" || !v.trim()) return d;
    try {
      return JSON.parse(v) as T;
    } catch {
      return d;
    }
  },
  lines: (f: FormData, k: string) =>
    String(f.get(k) ?? "")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
};
