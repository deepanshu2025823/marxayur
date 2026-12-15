"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";

import { ENQUIRY_STATUSES } from "./constants";

export const setEnquiryStatus = guarded("enquiries.edit", async (user, f) => {
  const id = fd.int(f, "id");
  const status = z.enum(ENQUIRY_STATUSES).parse(fd.str(f, "status"));
  const before = await db.enquiry.findUniqueOrThrow({ where: { id } });
  await db.enquiry.update({ where: { id }, data: { status } });
  await audit(user, "enquiry.status", "enquiry", id, `Enquiry status ${before.status} → ${status}`, { status: before.status }, { status });
  return { ok: true, message: `Marked as ${status.toLowerCase()}` };
});

export const deleteEnquiry = guarded("enquiries.delete", async (user, f) => {
  const r = await db.enquiry.delete({ where: { id: fd.int(f, "id") } });
  await audit(user, "enquiry.delete", "enquiry", r.id, `Deleted enquiry from ${r.name}`, r);
  return { ok: true, message: "Deleted", redirectTo: "/admin/enquiries/" };
});
