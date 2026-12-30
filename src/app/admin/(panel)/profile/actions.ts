"use server";

import { invalidateAuthCache } from "@/lib/auth";

import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { fd, toActionError, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { decrypt, encrypt } from "@/lib/crypto";
import { verifyTotp } from "@/lib/totp";
import { newFeedKey } from "@/lib/calendar-feed";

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

/** Turn on two-factor sign-in from My profile: the user scans the QR code and proves it with one code. */
export async function enableTwoFactor(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { totpEnabledAt: true, email: true } });
    if (row.totpEnabledAt) return { ok: true, message: "Two-factor sign-in is already on." };
    const secret = decrypt(String(f.get("setup") || ""));
    if (!secret || secret === "[could not decrypt]") return { ok: false, error: "Setup expired. Please reload the page and scan the new QR code." };
    if (!verifyTotp(secret, String(f.get("code") || ""))) return { ok: false, error: "That code is not right. Scan the QR code again and enter the newest 6-digit code.", fieldErrors: { code: "Incorrect" } };
    await db.user.update({ where: { id: user.id }, data: { totpSecret: encrypt(secret), totpEnabledAt: new Date() } });
    invalidateAuthCache(user.id);
    await audit(user, "auth.2fa_enabled", "user", user.id, `${row.email} turned on two-factor sign-in`);
    revalidatePath("/admin/profile/");
    return { ok: true, message: "Two-factor sign-in is on. You will be asked for a code from your app at every sign-in." };
  } catch (e) {
    return toActionError(e);
  }
}

/** Turn it off again: needs the account password, so a left-open session can't quietly remove it. */
export async function disableTwoFactor(_: ActionState, f: FormData): Promise<ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true, email: true, totpEnabledAt: true } });
    if (!row.totpEnabledAt) return { ok: true, message: "Two-factor sign-in is already off." };
    if (!(await verifyPassword(String(f.get("current") || ""), row.passwordHash))) return { ok: false, error: "Password is incorrect.", fieldErrors: { current: "Incorrect" } };
    await db.user.update({ where: { id: user.id }, data: { totpSecret: null, totpEnabledAt: null } });
    invalidateAuthCache(user.id);
    await audit(user, "auth.2fa_disabled", "user", user.id, `${row.email} turned off two-factor sign-in`);
    revalidatePath("/admin/profile/");
    return { ok: true, message: "Two-factor sign-in is off." };
  } catch (e) {
    return toActionError(e);
  }
}

/** Create or reset the private calendar feed link (the old link stops working at once). */
export async function resetCalendarFeed(_: ActionState): Promise<ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    const had = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { calendarFeedKey: true } });
    await db.user.update({ where: { id: user.id }, data: { calendarFeedKey: newFeedKey() } });
    await audit(user, had.calendarFeedKey ? "calendar.feed_reset" : "calendar.feed_created", "user", user.id, `${user.email} ${had.calendarFeedKey ? "reset" : "created"} their calendar feed link`);
    revalidatePath("/admin/profile/");
    revalidatePath("/doctor/");
    return { ok: true, message: had.calendarFeedKey ? "New link created. The old link no longer works – add the new one to your calendar." : "Calendar link created." };
  } catch (e) {
    return toActionError(e);
  }
}

/** Turn the calendar feed off. */
export async function removeCalendarFeed(_: ActionState): Promise<ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await db.user.update({ where: { id: user.id }, data: { calendarFeedKey: null } });
    await audit(user, "calendar.feed_removed", "user", user.id, `${user.email} turned off their calendar feed link`);
    revalidatePath("/admin/profile/");
    revalidatePath("/doctor/");
    return { ok: true, message: "Calendar link turned off." };
  } catch (e) {
    return toActionError(e);
  }
}
