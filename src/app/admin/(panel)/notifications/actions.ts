"use server";

import { db } from "@/lib/db";
import { fd, guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { sendTestEmail } from "@/lib/notify";

export const saveTemplate = guarded("notifications.manage", async (user, f) => {
  const id = fd.int(f, "id");
  const body = fd.str(f, "body");
  if (!body) return { ok: false, error: "Message body is required" };
  const before = await db.notificationTemplate.findUnique({ where: { id } });
  const data = { subject: fd.opt(f, "subject"), body, isActive: fd.bool(f, "isActive") };
  await db.notificationTemplate.update({ where: { id }, data });
  await audit(user, "notification.template", "notificationTemplate", id, `${before?.event} / ${before?.channel} template updated`, before, data);
  return { ok: true, message: "Template saved" };
});

export const testEmail = guarded(["notifications.manage", "notifications.send"], async (user, f) => {
  const to = fd.str(f, "to");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: "Enter a valid email" };
  try {
    await sendTestEmail(to);
    await db.notificationLog.create({ data: { channel: "EMAIL", event: "test", recipient: to, status: "SENT" } });
    await audit(user, "notification.test", "notification", null, `Test email sent to ${to}`);
    return { ok: true, message: `Test email sent to ${to}` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db.notificationLog.create({ data: { channel: "EMAIL", event: "test", recipient: to, status: "FAILED", error: msg } });
    return { ok: false, error: `Sending failed: ${msg}` };
  }
});
