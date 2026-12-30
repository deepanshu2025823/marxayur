"use server";

import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";

/** Package plans use the Services & Pricing permissions: they are prices too. */
export const savePackagePlan = guarded(["services.create", "services.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  if (!can(user, id ? "services.edit" : "services.create")) return { ok: false, error: "Permission denied" };
  const bad = (field: string, msg: string) => ({ ok: false, error: msg, fieldErrors: { [field]: msg } });
  const name = fd.str(f, "name");
  if (name.length < 2) return bad("name", "Enter the package name, e.g. Gold Package.");
  const serviceId = fd.int(f, "serviceId");
  const service = serviceId ? await db.service.findUnique({ where: { id: serviceId }, select: { id: true, name: true } }) : null;
  if (!service) return bad("serviceId", "Choose the treatment used for each session.");
  const sessions = fd.int(f, "sessions");
  if (sessions < 1 || sessions > 50) return bad("sessions", "Enter the number of sessions (1 to 50).");
  const validityMonths = fd.int(f, "validityMonths");
  if (validityMonths < 1 || validityMonths > 36) return bad("validityMonths", "Enter how many months it is valid for (1 to 36).");
  const price = fd.num(f, "price");
  if (price == null || price < 0) return bad("price", "Enter the package price.");
  const regularPrice = fd.num(f, "regularPrice");
  if (regularPrice != null && regularPrice < price) return bad("regularPrice", "The regular price should be higher than the package price (or leave it empty).");
  const persons = fd.int(f, "persons", 1) === 2 ? 2 : 1;
  const data = {
    name,
    includes: fd.opt(f, "includes"),
    description: fd.opt(f, "description"),
    serviceId: service.id,
    sessions,
    validityMonths,
    price,
    regularPrice,
    persons,
    sortOrder: fd.int(f, "sortOrder"),
    isActive: fd.bool(f, "isActive"),
  };
  if (id) {
    const before = await db.packagePlan.findUnique({ where: { id } });
    await db.packagePlan.update({ where: { id }, data });
    await audit(user, "package.update", "packagePlan", id, `Updated package ${name}`, before, data);
  } else {
    const r = await db.packagePlan.create({ data });
    await audit(user, "package.create", "packagePlan", r.id, `Created package ${name}`, null, data);
  }
  return { ok: true, message: "Package saved", redirectTo: "/admin/package-plans/" };
});

export const togglePackagePlan = guarded("services.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const p = await db.packagePlan.findUniqueOrThrow({ where: { id } });
  await db.packagePlan.update({ where: { id }, data: { isActive: !p.isActive } });
  await audit(user, "package.toggle", "packagePlan", id, `${p.name} ${p.isActive ? "hidden from" : "shown in"} online booking`);
  return { ok: true, message: p.isActive ? "Hidden from booking" : "Shown in booking" };
});

export const deletePackagePlan = guarded("services.delete", async (user, f) => {
  const id = fd.int(f, "id");
  const p = await db.packagePlan.delete({ where: { id } });
  await audit(user, "package.delete", "packagePlan", id, `Deleted package ${p.name}`, p, null);
  return { ok: true, message: "Package deleted. Customers who bought it keep their sessions." };
});
