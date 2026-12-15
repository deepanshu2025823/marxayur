"use server";

import path from "node:path";
import { unlink } from "node:fs/promises";
import { z } from "zod";
import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";

export const updateMedia = guarded("media.create", async (user, f) => {
  const id = fd.int(f, "id");
  const data = z.object({ alt: z.string().max(255).nullable(), title: z.string().max(255).nullable() }).parse({ alt: fd.opt(f, "alt"), title: fd.opt(f, "title") });
  await db.media.update({ where: { id }, data });
  await audit(user, "media.update", "media", id, "Updated media details");
  return { ok: true, message: "Saved" };
});

export const deleteMedia = guarded("media.delete", async (user, f) => {
  const id = fd.int(f, "id");
  const m = await db.media.delete({ where: { id } });
  if (m.url.startsWith("/uploads/")) {
    const root = path.join(process.cwd(), "public", "uploads");
    const abs = path.normalize(path.join(process.cwd(), "public", m.url));
    if (abs.startsWith(root + path.sep)) await unlink(abs).catch(() => {});
  } else if (process.env.BLOB_READ_WRITE_TOKEN && /blob\.vercel-storage\.com/.test(m.url)) {
    try {
      const mod = (await import(/* webpackIgnore: true */ "@vercel/blob" as string)) as { del: (u: string) => Promise<void> };
      await mod.del(m.url);
    } catch {}
  }
  await audit(user, "media.delete", "media", id, `Deleted ${m.filename}`, m);
  return { ok: true, message: "Deleted" };
});
