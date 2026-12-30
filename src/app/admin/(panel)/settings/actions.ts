"use server";

import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { guarded } from "@/lib/action";
import { audit } from "@/lib/audit";
import { purgeCms } from "@/lib/revalidate";
import { DEFAULTS, type SettingKey } from "@/lib/settings";
import { parseSettingsForm } from "@/components/admin/cms/SettingsFields";
import { need } from "@/components/admin/cms/server";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const saveSetting = guarded(["settings.manage", "seo.edit"], async (user, f) => {
  const key = String(f.get("__key") || "") as SettingKey;
  if (!(key in DEFAULTS)) return { ok: false, error: "Unknown setting" };
  need(user, key === "seo.global" ? "seo.edit" : "settings.manage");
  const value = parseSettingsForm(DEFAULTS[key] as unknown as Record<string, unknown>, f);
  // validation
  if (key === "notifications") {
    const bad = (value.adminEmails as string[]).filter((e) => !EMAIL.test(e));
    if (bad.length) return { ok: false, error: `Invalid email: ${bad.join(", ")}` };
  }
  if (key === "booking") {
    const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
    for (const k of ["lunchStart", "lunchEnd", "longLastStart", "lastStart"]) {
      const v = String(value[k] ?? "").trim();
      if (v && !HM.test(v)) return { ok: false, error: `${k === "lunchStart" ? "Lunch start" : k === "lunchEnd" ? "Lunch end" : k === "longLastStart" ? "Last start for longer treatments" : "Last start"} must be HH:MM (24-hour), e.g. 18:30.` };
    }
    if (!!String(value.lunchStart ?? "").trim() !== !!String(value.lunchEnd ?? "").trim()) return { ok: false, error: "Enter both lunch times, or leave both empty." };
  }
  if (key === "general" && value.email && !EMAIL.test(String(value.email))) return { ok: false, error: "Public email is invalid." };
  if (key === "booking" && ((value.advanceDays as number) < 1 || (value.minNoticeHours as number) < 0 || !((value.gapAfterMinutes as number) >= 0 && (value.gapAfterMinutes as number) <= 240))) return { ok: false, error: "Booking window values are invalid." };
  if (key === "seo.global" && !String(value.titleTemplate).includes("%s")) return { ok: false, error: "Title template must contain %s." };
  const before = await db.setting.findUnique({ where: { key } });
  await db.setting.upsert({ where: { key }, update: { value: value as Prisma.InputJsonValue }, create: { key, value: value as Prisma.InputJsonValue } });
  await audit(user, "settings.update", "setting", key, `Updated ${key} settings`, before?.value, value);
  purgeCms();
  return { ok: true, message: "Settings saved" };
});
