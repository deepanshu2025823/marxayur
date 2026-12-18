"use server";

import crypto from "node:crypto";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, clientIp, hashPassword, invalidateAuthCache, throttle, verifyPassword } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { emailLayout, sendMail } from "@/lib/mailer";
import { siteUrl } from "@/lib/utils";

export type AuthState = { error?: string; message?: string };

export async function loginAction(_: AuthState, fd: FormData): Promise<AuthState> {
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  const next = String(fd.get("next") || "");
  const panel = String(fd.get("panel") || "admin");
  if (!email || !password) return { error: "Enter your email and password." };
  const ip = (await clientIp()) || "local";
  if (!throttle(`login:${ip}:${email}`)) return { error: "Too many attempts. Please wait 10 minutes and try again." };

  const user = await db.user.findUnique({ where: { email }, include: { role: true } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) return { error: "Invalid email or password." };
  if (!user.isActive) return { error: "Your account has been deactivated. Contact the administrator." };

  await createSession(user.id, user.sessionVersion);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit({ id: user.id }, "auth.login", "user", user.id, `${user.email} signed in (${panel})`);

  const isDoctor = user.role.key === "DOCTOR";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "";
  if (isDoctor) redirect(safeNext.startsWith("/doctor") ? safeNext : "/doctor/");
  redirect(safeNext && safeNext.startsWith("/admin") ? safeNext : "/admin/");
}

export async function forgotPasswordAction(_: AuthState, fd: FormData): Promise<AuthState> {
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const ok: AuthState = { message: "If an account exists for that email, a reset link has been sent." };
  if (!email) return { error: "Enter your email." };
  const ip = (await clientIp()) || "local";
  if (!throttle(`forgot:${ip}`, 5)) return ok;
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.isActive) return ok;
  const token = crypto.randomBytes(32).toString("hex");
  const hashed = crypto.createHash("sha256").update(token).digest("hex");
  await db.user.update({ where: { id: user.id }, data: { resetToken: hashed, resetTokenExpiry: new Date(Date.now() + 60 * 60 * 1000) } });
  const link = siteUrl(`/admin/reset-password/`) + `?token=${token}`;
  try {
    await sendMail({
      to: user.email,
      subject: "Reset your Marx Ayur password",
      html: emailLayout(
        "Reset your password",
        `<p>Hello ${user.name},</p><p>Click the button below to set a new password. This link expires in 1 hour.</p><p><a href="${link}" style="display:inline-block;background:#127345;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Reset password</a></p><p style="color:#5d6b62;font-size:12px">If you didn't request this, you can ignore this email.</p>`,
      ),
    });
  } catch (e) {
    console.error("reset mail failed", e);
  }
  return ok;
}

export async function resetPasswordAction(_: AuthState, fd: FormData): Promise<AuthState> {
  const token = String(fd.get("token") || "");
  const pw = String(fd.get("password") || "");
  const pw2 = String(fd.get("confirm") || "");
  if (pw.length < 8) return { error: "Password must be at least 8 characters." };
  if (pw !== pw2) return { error: "Passwords do not match." };
  const hashed = crypto.createHash("sha256").update(token).digest("hex");
  const user = await db.user.findFirst({ where: { resetToken: hashed, resetTokenExpiry: { gt: new Date() } } });
  if (!user) return { error: "This reset link is invalid or has expired." };
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(pw), resetToken: null, resetTokenExpiry: null, sessionVersion: { increment: 1 } },
  });
  invalidateAuthCache();
  await audit({ id: user.id }, "auth.reset_password", "user", user.id, "Password reset via email link");
  redirect("/admin/login/?reset=1");
}
