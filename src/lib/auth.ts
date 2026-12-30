import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { ALL_PERMISSIONS } from "./permissions";
import { SEEN_COOKIE, seenIsFresh, signSeen } from "./idle";

export const SESSION_COOKIE = "ma_session";
const MAX_AGE = 60 * 60 * 12; // 12 hours at most; ends sooner after IDLE_MINUTES without activity
export const MFA_COOKIE = "ma_mfa";
/**
 * Two-factor sign-in is opt-in: each staff member turns it on from My profile,
 * and only then is the code asked for at sign-in. REQUIRE_2FA=1 makes it
 * compulsory for every staff account again (set up on first sign-in).
 */
export const REQUIRE_2FA = process.env.REQUIRE_2FA === "1";

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
}

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}
export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function createSession(userId: number, sessionVersion: number) {
  const token = await new SignJWT({ uid: userId, sv: sessionVersion, mfa: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
  jar.set(SEEN_COOKIE, signSeen(token), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: MAX_AGE });
  jar.delete(MFA_COOKIE);
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(SEEN_COOKIE);
  jar.delete(MFA_COOKIE);
}

/* Step between password and two-factor code: a short-lived cookie that is not a session. */
export type PendingLogin = { uid: number; sv: number; next: string; panel: string };
export async function createPendingLogin(p: PendingLogin) {
  const token = await new SignJWT({ ...p, purpose: "mfa" }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("10m").sign(secret());
  (await cookies()).set(MFA_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600 });
}
export async function readPendingLogin(): Promise<PendingLogin | null> {
  const token = (await cookies()).get(MFA_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.purpose !== "mfa" || typeof payload.uid !== "number") return null;
    return { uid: payload.uid, sv: Number(payload.sv), next: String(payload.next || ""), panel: String(payload.panel || "admin") };
  } catch {
    return null;
  }
}

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  avatar: string | null;
  roleKey: string;
  roleName: string;
  roleLevel: number;
  locationId: number | null;
  isSuperAdmin: boolean;
  permissions: Set<string>;
};

/*
 * The database is a long way from the server (each query is a ~200 ms round trip), and loading a
 * user's role + permissions takes several queries. The resolved user is kept in memory for a short
 * time; every action that changes users, roles or permissions calls invalidateAuthCache(), so
 * changes still apply on the very next request.
 */
const AUTH_TTL = 60_000;
const globalAuth = globalThis as unknown as { __maAuthCache?: Map<number, { sv: number | undefined; exp: number; user: SessionUser }> };
const AUTH_CACHE = (globalAuth.__maAuthCache ??= new Map());

export function invalidateAuthCache(userId?: number) {
  if (userId == null) AUTH_CACHE.clear();
  else AUTH_CACHE.delete(userId);
}

/**
 * Loads the logged-in user and their *effective* permissions from the DB on every request,
 * so permission changes take effect immediately (requirement 2A).
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  let payload: { uid?: number; sv?: number; mfa?: boolean };
  try {
    ({ payload } = (await jwtVerify(token, secret())) as { payload: { uid?: number; sv?: number; mfa?: boolean } });
  } catch {
    return null;
  }
  if (!payload.uid) return null;
  if (REQUIRE_2FA && payload.mfa !== true) return null; // signed in before two-factor was required
  if (!seenIsFresh(jar.get(SEEN_COOKIE)?.value, token)) return null; // idle for too long
  const hit = AUTH_CACHE.get(payload.uid);
  if (hit && hit.sv === payload.sv && hit.exp > Date.now()) return hit.user;
  const loaded = await loadSessionUser(payload.uid);
  if (!loaded || loaded.sessionVersion !== payload.sv) return null;
  AUTH_CACHE.set(payload.uid, { sv: loaded.sessionVersion, exp: Date.now() + AUTH_TTL, user: loaded.user });
  return loaded.user;
});

/** Loads an active staff user with their effective permissions (no session checks). */
export async function loadSessionUser(id: number): Promise<{ user: SessionUser; sessionVersion: number } | null> {
  const user = await db.user.findUnique({
    where: { id },
    include: {
      role: { include: { permissions: { include: { permission: true } } } },
      permissions: { include: { permission: true } },
    },
  });
  if (!user || !user.isActive) return null;

  const isSuperAdmin = user.role.key === "SUPER_ADMIN";
  let perms: Set<string>;
  if (isSuperAdmin) {
    perms = new Set([...ALL_PERMISSIONS.map((p) => p.key), "permissions.manage"]);
  } else {
    perms = new Set(user.role.permissions.map((rp) => rp.permission.key));
    for (const up of user.permissions) {
      if (up.allow) perms.add(up.permission.key);
      else perms.delete(up.permission.key);
    }
    perms.delete("permissions.manage");
  }
  const sessionUser: SessionUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    roleKey: user.role.key,
    roleName: user.role.name,
    roleLevel: user.role.level,
    locationId: user.locationId,
    isSuperAdmin,
    permissions: perms,
  };
  return { user: sessionUser, sessionVersion: user.sessionVersion };
}

export function can(user: SessionUser | null | undefined, perm: string) {
  if (!user) return false;
  return user.isSuperAdmin || user.permissions.has(perm);
}

export function canAny(user: SessionUser | null | undefined, perms: string[]) {
  return perms.some((p) => can(user, p));
}

/** For pages: redirect to login if not signed in, or to /admin/forbidden if lacking permission. */
export async function requireUser(perm?: string | string[]) {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login/");
  if (user.roleKey === "DOCTOR" && !perm) redirect("/doctor/");
  if (perm) {
    const list = Array.isArray(perm) ? perm : [perm];
    if (!canAny(user, list)) redirect("/admin/forbidden/");
  }
  return user;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}

/** For server actions / route handlers: throws instead of redirecting. */
export async function assertPermission(perm: string | string[]) {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Not signed in", 401);
  const list = Array.isArray(perm) ? perm : [perm];
  if (!canAny(user, list)) throw new AuthError("You do not have permission to perform this action.");
  return user;
}

export async function clientIp() {
  const h = await headers();
  // nginx sets X-Real-IP itself; the first X-Forwarded-For entry can be made up by the visitor.
  return (h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "").trim() || null;
}

// Simple in-memory login throttle (per instance)
const attempts = new Map<string, { n: number; t: number }>();
export function throttle(key: string, limit = 8, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const rec = attempts.get(key);
  if (!rec || now - rec.t > windowMs) {
    attempts.set(key, { n: 1, t: now });
    return true;
  }
  rec.n++;
  return rec.n <= limit;
}
