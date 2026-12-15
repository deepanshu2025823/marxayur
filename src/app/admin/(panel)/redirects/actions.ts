"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { normalizePath } from "@/lib/utils";

const schema = z.object({
  from: z.string().min(1, "Source path is required").max(255),
  to: z.string().min(1, "Destination is required").max(500),
  statusCode: z.union([z.literal(301), z.literal(302), z.literal(307), z.literal(308), z.literal(410)]),
  isActive: z.boolean(),
});

export const saveRedirect = guarded("redirects.manage", async (user, f) => {
  const id = fd.optInt(f, "id");
  const rawTo = fd.str(f, "to");
  const data = schema.parse({
    from: normalizePath(fd.str(f, "from").replace(/^https?:\/\/[^/]+/i, "")),
    to: /^https?:\/\//i.test(rawTo) ? rawTo : normalizePath(rawTo),
    statusCode: fd.int(f, "statusCode", 301),
    isActive: f.has("hasActive") ? fd.bool(f, "isActive") : true,
  });
  if (data.from === data.to) return { ok: false, error: "Source and destination are the same." };
  if (id) await db.redirect.update({ where: { id }, data });
  else await db.redirect.create({ data });
  await audit(user, id ? "redirect.update" : "redirect.create", "redirect", id, `${data.from} → ${data.to} (${data.statusCode})`);
  purgeCms();
  return { ok: true, message: "Redirect saved", redirectTo: "/admin/redirects/" };
});

export const deleteRedirect = guarded("redirects.manage", async (user, f) => {
  const r = await db.redirect.delete({ where: { id: fd.int(f, "id") } });
  await audit(user, "redirect.delete", "redirect", r.id, `${r.from} → ${r.to}`, r);
  purgeCms();
  return { ok: true, message: "Deleted" };
});

export const toggleRedirect = guarded("redirects.manage", async (user, f) => {
  const id = fd.int(f, "id");
  const r = await db.redirect.findUniqueOrThrow({ where: { id } });
  await db.redirect.update({ where: { id }, data: { isActive: !r.isActive } });
  await audit(user, "redirect.toggle", "redirect", id, `${r.from} ${r.isActive ? "disabled" : "enabled"}`);
  purgeCms();
  return { ok: true, message: r.isActive ? "Disabled" : "Enabled" };
});
