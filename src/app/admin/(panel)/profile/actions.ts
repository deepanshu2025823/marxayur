"use server";

import { invalidateAuthCache } from "@/lib/auth";

import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { fd, toActionError, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";

export async function updateProfile(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    const data = z
      .object({ name: z.string().min(2, "Name is too short").max(160), phone: z.string().max(40).nullable() })
      .parse({ name: fd.str(f, "name"), phone: fd.opt(f, "phone") });
    await db.user.update({ where: { id: user.id }, data });
    await audit(user, "profile.update", "user", user.id, "Updated own profile");
    invalidateAuthCache();
    return { ok: true, message: "Profile updated" };
  } catch (e) {
    return toActionError(e);
  }
}

export async function changePassword(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    const current = String(f.get("current") || "");
    const next = String(f.get("password") || "");
    const confirm = String(f.get("confirm") || "");
    if (next.length < 8) return { ok: false, error: "New password must be at least 8 characters.", fieldErrors: { password: "Too short" } };
    if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) return { ok: false, error: "Use letters and at least one number." };
    if (next !== confirm) return { ok: false, error: "Passwords do not match.", fieldErrors: { confirm: "Mismatch" } };
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await verifyPassword(current, row.passwordHash))) return { ok: false, error: "Current password is incorrect.", fieldErrors: { current: "Incorrect" } };
    const updated = await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next), sessionVersion: { increment: 1 } } });
    // signs out every other device; keep this one signed in
    await createSession(updated.id, updated.sessionVersion);
    await audit(user, "profile.password", "user", user.id, "Changed own password");
    invalidateAuthCache();
    return { ok: true, message: "Password changed. Other devices have been signed out." };
  } catch (e) {
    return toActionError(e);
  }
}
