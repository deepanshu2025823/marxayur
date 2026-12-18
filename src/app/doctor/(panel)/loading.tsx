import { getSetting } from "@/lib/settings";
import { PanelLoading } from "@/components/admin/PanelLoading";

/** Shown instantly on every doctor-panel navigation while the page's data loads. */
export default async function Loading() {
  const g = await getSetting("general");
  return <PanelLoading logo={g.logo || "/brand/logo.png"} spinner={g.adminPreloader !== false} />;
}
