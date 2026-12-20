"use server";

import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { isDateStr, toDbDate } from "@/lib/booking";

export const savePromo = guarded(["promos.create", "promos.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  if (!can(user, id ? "promos.edit" : "promos.create")) return { ok: false, error: "Permission denied" };
  const bad = (field: string, msg: string) => ({ ok: false, error: msg, fieldErrors: { [field]: msg } });
  const code = fd.str(f, "code").toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9_-]{3,40}$/.test(code)) return bad("code", "Use 3 to 40 letters, numbers or dashes.");
  const type = fd.str(f, "type");
  if (!["PERCENT", "FIXED", "FREE_SESSION"].includes(type)) return bad("type", "Choose what the customer gets.");
  const value = type === "FREE_SESSION" ? 0 : (fd.num(f, "value") ?? 0);
  if (type === "PERCENT" && !(value > 0 && value <= 100)) return bad("value", "Enter a percentage from 1 to 100.");
  if (type === "FIXED" && !(value > 0)) return bad("value", "Enter the amount to take off.");
  const freeSessions = type === "FREE_SESSION" ? fd.int(f, "freeSessions") : 0;
  if (type === "FREE_SESSION" && (freeSessions < 1 || freeSessions > 20)) return bad("freeSessions", "Enter how many sessions are free (1 to 20).");
  const minSessions = fd.int(f, "minSessions", 1);
  if (minSessions < 1 || minSessions > 50) return bad("minSessions", "Enter a number from 1 to 50.");
  const startsOn = fd.opt(f, "startsOn");
  const endsOn = fd.opt(f, "endsOn");
  if ((startsOn && !isDateStr(startsOn)) || (endsOn && !isDateStr(endsOn)) || (startsOn && endsOn && endsOn < startsOn)) return bad("endsOn", "The end date must be after the start date.");
  // "Unlimited" is stored as no limit.
  const limit = (mode: string, n: string) => (fd.str(f, mode) === "unlimited" ? null : fd.int(f, n));
  const maxUses = limit("maxUsesMode", "maxUses");
  const perCustomerLimit = fd.str(f, "perCustomer") === "once" ? 1 : fd.str(f, "perCustomer") === "unlimited" ? null : fd.int(f, "perCustomerLimit");
  if (maxUses != null && maxUses < 1) return bad("maxUses", "Enter how many times the code can be used in total.");
  if (perCustomerLimit != null && perCustomerLimit < 1) return bad("perCustomerLimit", "Enter how many times each customer can use it.");
  const serviceIds = f.getAll("serviceIds").map(Number).filter(Number.isInteger);
  const data = {
    code,
    description: fd.opt(f, "description"),
    type,
    value,
    freeSessions,
    minSessions,
    startsOn: startsOn ? toDbDate(startsOn) : null,
    endsOn: endsOn ? toDbDate(endsOn) : null,
    maxUses,
    perCustomerLimit,
    serviceIds,
    isActive: fd.bool(f, "isActive"),
  };
  const clash = await db.promoCode.findUnique({ where: { code }, select: { id: true } });
  if (clash && clash.id !== id) return bad("code", "This code already exists.");
  if (id) {
    const before = await db.promoCode.findUnique({ where: { id } });
    await db.promoCode.update({ where: { id }, data });
    await audit(user, "promo.update", "promo", id, `Updated promo code ${code}`, before, data);
  } else {
    const r = await db.promoCode.create({ data });
    await audit(user, "promo.create", "promo", r.id, `Created promo code ${code}`, null, data);
  }
  return { ok: true, message: "Promo code saved", redirectTo: "/admin/promos/" };
});

export const togglePromo = guarded("promos.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const p = await db.promoCode.findUniqueOrThrow({ where: { id } });
  await db.promoCode.update({ where: { id }, data: { isActive: !p.isActive } });
  await audit(user, "promo.toggle", "promo", id, `${p.code} ${p.isActive ? "switched off" : "switched on"}`);
  return { ok: true, message: p.isActive ? "Switched off" : "Switched on" };
});

export const deletePromo = guarded("promos.delete", async (user, f) => {
  const id = fd.int(f, "id");
  const p = await db.promoCode.delete({ where: { id } });
  await audit(user, "promo.delete", "promo", id, `Deleted promo code ${p.code}`, p, null);
  return { ok: true, message: "Promo code deleted. Bookings that used it keep their price." };
});
