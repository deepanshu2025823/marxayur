import type { Metadata } from "next";
import { can, requireUser } from "@/lib/auth";
import { DEFAULTS, readSettingFresh, type SettingKey } from "@/lib/settings";
import { PageHeader } from "@/components/admin/ui";
import { ActionForm, SubmitButton, Tabs } from "@/components/admin/client";
import { SettingsFields } from "@/components/admin/cms/SettingsFields";
import { saveSetting } from "./actions";

export const metadata: Metadata = { title: "Settings" };

const TABS: { key: SettingKey; label: string; icon: string; desc: string }[] = [
  { key: "general", label: "General", icon: "tune", desc: "Branding, header, footer and site-wide options." },
  { key: "booking", label: "Booking", icon: "event_available", desc: "Online booking rules and messages." },
  { key: "notifications", label: "Notifications", icon: "notifications", desc: "Who gets alerts and which channels are active." },
  { key: "pwa", label: "App (PWA)", icon: "install_mobile", desc: "Installable app name, colours and icons." },
];

export default async function Page() {
  const user = await requireUser("settings.view");
  const values = await Promise.all(TABS.map((t) => readSettingFresh(t.key)));
  const manage = can(user, "settings.manage");
  return (
    <>
      <PageHeader title="Settings" icon="settings" description="Everything here is applied to the live site immediately after saving." />
      <Tabs
        tabs={TABS.map((t, i) => ({
          key: t.key,
          label: t.label,
          icon: t.icon,
          content: (
            <ActionForm action={saveSetting} className="rounded-2xl border border-line bg-white p-5">
              <input type="hidden" name="__key" value={t.key} />
              <p className="mb-5 text-sm text-muted">{t.desc}</p>
              <fieldset disabled={!manage}>
                <SettingsFields settingKey={t.key} value={values[i] as unknown as Record<string, unknown>} defaults={DEFAULTS[t.key] as unknown as Record<string, unknown>} />
              </fieldset>
              <div className="mt-6 flex justify-end border-t border-line pt-4">{manage ? <SubmitButton>Save {t.label.toLowerCase()} settings</SubmitButton> : <span className="text-sm text-muted">Read-only</span>}</div>
            </ActionForm>
          ),
        }))}
      />
    </>
  );
}
