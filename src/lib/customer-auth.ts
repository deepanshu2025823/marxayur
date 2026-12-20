import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";
import type { Prisma } from "@prisma/client";
import { db } from "./db";

/*
 * Customer account sign-in, separate from staff logins. Two ways in:
 *  - booking reference + mobile number: opens that booking only (anyone can type a mobile number when
 *    booking, so it must not open everything that is stored under it);
 *  - a code sent to the email address: opens every booking made with that email.
 */
export const CUSTOMER_COOKIE = "ma_customer";
const MAX_AGE = 60 * 60 * 24 * 30;
export type CustomerSession = { email: string | null; orders: number[] };

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
};

export const getCustomer = cache(async (): Promise<CustomerSession | null> => {
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { audience: "customer" });
    const orders = Array.isArray(payload.orders) ? payload.orders.filter((x): x is number => Number.isInteger(x)) : [];
    const email = typeof payload.email === "string" ? payload.email : null;
    return email || orders.length ? { email, orders } : null;
  } catch {
    return null;
  }
});

/** Adds access to what is already open in this browser. */
export async function grantCustomer(add: { email?: string; order?: number }) {
  const cur = await getCustomer();
  const orders = [...new Set([...(add.order ? [add.order] : []), ...(cur?.orders ?? [])])].slice(0, 20);
  const email = add.email ?? cur?.email ?? undefined;
  const token = await new SignJWT({ ...(email ? { email } : {}), orders }).setProtectedHeader({ alg: "HS256" }).setAudience("customer").setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(secret());
  (await cookies()).set(CUSTOMER_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: MAX_AGE });
}
export async function signOutCustomer() {
  (await cookies()).delete(CUSTOMER_COOKIE);
}

/** Every query for a customer must AND this in. */
export const customerScope = (c: CustomerSession): Prisma.BookingOrderWhereInput => ({ OR: [{ id: { in: c.orders } }, ...(c.email ? [{ contactEmail: c.email }] : [])] });

/** A session of the signed-in customer, or null. */
export async function ownBooking(bookingId: number) {
  const c = await getCustomer();
  if (!c || !Number.isInteger(bookingId)) return null;
  return db.booking.findFirst({ where: { id: bookingId, order: { is: customerScope(c) } }, include: { order: true, customer: { select: { name: true } } } });
}

/* ───────── Email codes (kept in memory: the site runs as one process) ───────── */
const g = globalThis as unknown as { __maCodes?: Map<string, { hash: string; exp: number; tries: number }> };
const codes = (g.__maCodes ??= new Map());
const digest = (email: string, code: string) => crypto.createHmac("sha256", process.env.AUTH_SECRET || "").update(`${email}|${code}`).digest("hex");

export function issueCode(email: string) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  if (codes.size > 5000) for (const [k, v] of codes) if (v.exp < Date.now()) codes.delete(k);
  codes.set(email, { hash: digest(email, code), exp: Date.now() + 10 * 60_000, tries: 0 });
  return code;
}
export function checkCode(email: string, code: string) {
  const rec = codes.get(email);
  if (!rec || rec.exp < Date.now()) return false;
  if (++rec.tries > 5) {
    codes.delete(email);
    return false;
  }
  const ok = crypto.timingSafeEqual(Buffer.from(rec.hash), Buffer.from(digest(email, code)));
  if (ok) codes.delete(email);
  return ok;
}
