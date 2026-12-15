"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { normalizeUkMobile } from "@/lib/booking";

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
  const payload = { name: data.name, mobile: data.mobile, email: data.email || null, notes: data.notes || null };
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
