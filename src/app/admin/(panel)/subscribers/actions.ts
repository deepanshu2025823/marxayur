"use server";

import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";

export const deleteSubscriber = guarded("subscribers.delete", async (user, f) => {
  const r = await db.subscriber.delete({ where: { id: fd.int(f, "id") } });
  await audit(user, "subscriber.delete", "subscriber", r.id, `Removed ${r.email}`);
  return { ok: true, message: "Removed" };
});
