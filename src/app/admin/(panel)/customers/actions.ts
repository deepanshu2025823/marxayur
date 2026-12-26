"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { normalizeUkMobile } from "@/lib/booking";
import { encrypt } from "@/lib/crypto";

const schema = z.object({
  name: z.string().trim().min(2, "Name is required").max(160),
  mobile: z.string().transform((v, ctx) => {
    const m = normalizeUkMobile(v);
    if (!m) ctx.addIssue({ code: "custom", message: "Enter a valid UK mobile" });
    return m ?? "";
  }),
  email: z.union([z.literal(""), z.string().trim().email("Invalid email")]),
  notes: z.string().max(5000),
});

export const saveCustomer = guarded(["customers.create", "customers.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  if (!can(user, id ? "customers.edit" : "customers.create")) return { ok: false, error: "Permission denied" };
  const data = schema.parse({ name: fd.str(f, "name"), mobile: fd.str(f, "mobile"), email: fd.str(f, "email"), notes: fd.str(f, "notes") });
  const payload = { name: data.name, mobile: data.mobile, email: data.email || null, notes: encrypt(data.notes || null) };
  if (id) {
    const before = await db.customer.findUnique({ where: { id } });
    await db.customer.update({ where: { id }, data: payload });
    await audit(user, "customer.update", "customer", id, `Updated ${data.name}`, before, payload);
    return { ok: true, message: "Customer saved" };
  }
  const c = await db.customer.create({ data: payload });
  await audit(user, "customer.create", "customer", c.id, `Created ${data.name}`);
  return { ok: true, message: "Customer created", redirectTo: `/admin/customers/${c.id}/` };
});

export const deleteCustomer = guarded("customers.delete", async (user, f) => {
  const id = fd.int(f, "id");
  const n = await db.booking.count({ where: { customerId: id } });
  if (n > 0) return { ok: false, error: `This customer has ${n} booking(s). Delete or reassign them first.` };
  const c = await db.customer.delete({ where: { id } });
  await audit(user, "customer.delete", "customer", id, `Deleted ${c.name}`, c, null);
  return { ok: true, message: "Customer deleted", redirectTo: "/admin/customers/" };
});

/**
 * UK GDPR right to erasure. Marketing data goes at once. Treatment and payment records are kept, locked, only for the
 * legal-claims (insurance) and tax periods, and flagged so they are not used for anything else. The retention job
 * deletes them when those periods end.
 */
export const restrictCustomer = guarded("customers.delete", async (user, f) => {
  const id = fd.int(f, "id");
  const c = await db.customer.findUniqueOrThrow({ where: { id } });
  const emails = [...new Set([c.email, ...(await db.bookingOrder.findMany({ where: { customerId: id }, select: { contactEmail: true } })).map((o) => o.contactEmail)].filter(Boolean))] as string[];
  const n = await db.booking.count({ where: { customerId: id } });
  if (emails.length) await db.subscriber.deleteMany({ where: { email: { in: emails } } });
  await db.consentRecord.createMany({ data: emails.map((email) => ({ kind: "marketing", wording: "Erasure requested: marketing consent withdrawn and email removed from the mailing list.", given: false, customerId: id, email })) });
  if (n === 0) {
    await db.customer.delete({ where: { id } });
    await audit(user, "customer.erase", "customer", id, `Erased customer #${id} (no treatment records to keep)`);
    return { ok: true, message: "Customer erased completely (no treatment records to keep).", redirectTo: "/admin/customers/" };
  }
  await db.customer.update({ where: { id }, data: { restrictedAt: new Date() } });
  await audit(user, "customer.restrict", "customer", id, `Erasure request: marketing removed, ${n} treatment record(s) locked for the legal retention period`);
  return { ok: true, message: "Marketing data removed. Treatment records are locked and will be deleted at the end of the retention period." };
});
