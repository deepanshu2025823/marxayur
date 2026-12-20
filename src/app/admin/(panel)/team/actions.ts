"use server";

import { z } from "zod";
import { Prisma } from "@prisma/client";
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
  gender: z.enum(["MALE", "FEMALE"]).nullable(),
  notifyEmail: z.string().email("Enter a valid email").max(191).nullable(),
  isBookable: z.boolean(),
});
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Working days of a practitioner. null = same as the clinic. */
function weekHours(f: FormData) {
  if (fd.str(f, "hoursMode") !== "own") return null;
  const out: Record<string, { open: string; close: string } | null> = {};
  for (let d = 0; d < 7; d++) {
    const open = fd.str(f, `wh_open_${d}`);
    const close = fd.str(f, `wh_close_${d}`);
    if (!fd.bool(f, `wh_on_${d}`)) out[d] = null;
    else if (!TIME.test(open) || !TIME.test(close) || close <= open) return "invalid" as const;
    else out[d] = { open, close };
  }
  return out;
}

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
    gender: fd.opt(f, "gender"),
    notifyEmail: fd.opt(f, "notifyEmail"),
    isBookable: fd.bool(f, "isBookable"),
  });
  if (data.isBookable && (!data.gender || !data.locationId)) return { ok: false, error: "To take online bookings, choose male or female and a clinic." };
  const hours = weekHours(f);
  if (hours === "invalid") return { ok: false, error: "Check the working hours: each working day needs a start and a later end time." };
  const row = { ...data, weekHours: hours ?? Prisma.DbNull };
  if (data.userId) {
    const taken = await db.teamMember.findFirst({ where: { userId: data.userId, NOT: id ? { id } : undefined } });
    if (taken) return { ok: false, error: `That login is already linked to ${taken.name}.` };
  }
  if (id) {
    const before = await db.teamMember.findUnique({ where: { id } });
    await db.teamMember.update({ where: { id }, data: row });
    await audit(user, "team.update", "team", id, `Updated team member ${data.name}`, before, data);
  } else {
    const r = await db.teamMember.create({ data: { ...row, sortOrder: await nextSortOrder("teamMember") } });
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
