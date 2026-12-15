"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { slugify } from "@/lib/utils";
import { moveRow, need, nextSortOrder } from "@/components/admin/cms/server";

const list = z.array(z.string());
const schema = z.object({
  name: z.string().min(1, "Name is required").max(160),
  slug: z.string().min(1).max(160),
  role: z.string().min(1, "Role/title is required").max(191),
  photo: z.string().max(500).nullable(),
  qualifications: list,
  specialisations: list,
  experience: z.string().max(80).nullable(),
  education: list,
  expertise: list,
  bio: z.string().nullable(),
  locationId: z.number().int().nullable(),
  userId: z.number().int().nullable(),
  isActive: z.boolean(),
});

export const saveTeamMember = guarded(["team.create", "team.edit"], async (user, f) => {
  const id = fd.optInt(f, "id");
  need(user, id ? "team.edit" : "team.create");
  const name = fd.str(f, "name");
  const data = schema.parse({
    name,
    slug: slugify(fd.str(f, "slug") || name).replace(/\//g, "-"),
    role: fd.str(f, "role"),
    photo: fd.opt(f, "photo"),
    qualifications: fd.json(f, "qualifications", []),
    specialisations: fd.json(f, "specialisations", []),
    experience: fd.opt(f, "experience"),
    education: fd.json(f, "education", []),
    expertise: fd.json(f, "expertise", []),
    bio: fd.opt(f, "bio"),
    locationId: fd.optInt(f, "locationId"),
    userId: fd.optInt(f, "userId"),
    isActive: fd.bool(f, "isActive"),
  });
  if (data.userId) {
    const taken = await db.teamMember.findFirst({ where: { userId: data.userId, NOT: id ? { id } : undefined } });
    if (taken) return { ok: false, error: `That login is already linked to ${taken.name}.` };
  }
  if (id) {
    const before = await db.teamMember.findUnique({ where: { id } });
    await db.teamMember.update({ where: { id }, data });
    await audit(user, "team.update", "team", id, `Updated team member ${data.name}`, before, data);
  } else {
    const r = await db.teamMember.create({ data: { ...data, sortOrder: await nextSortOrder("teamMember") } });
    await audit(user, "team.create", "team", r.id, `Added team member ${data.name}`);
  }
  purgeCms();
  return { ok: true, message: "Team member saved", redirectTo: "/admin/team/" };
});

export const deleteTeamMember = guarded("team.delete", async (user, f) => {
  const r = await db.teamMember.delete({ where: { id: fd.int(f, "id") } });
  await audit(user, "team.delete", "team", r.id, `Deleted team member ${r.name}`, r);
  purgeCms();
  return { ok: true, message: "Deleted" };
});

export const moveTeamMember = guarded("team.edit", async (_u, f) => {
  const id = fd.int(f, "id");
  const m = await db.teamMember.findUniqueOrThrow({ where: { id } });
  await moveRow("teamMember", id, fd.str(f, "dir") === "up" ? "up" : "down", { locationId: m.locationId });
  purgeCms();
  return { ok: true };
});

export const toggleTeamMember = guarded("team.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const r = await db.teamMember.findUniqueOrThrow({ where: { id } });
  await db.teamMember.update({ where: { id }, data: { isActive: !r.isActive } });
  await audit(user, "team.toggle", "team", id, `${r.isActive ? "Hid" : "Showed"} ${r.name}`);
  purgeCms();
  return { ok: true, message: r.isActive ? "Hidden" : "Activated" };
});
