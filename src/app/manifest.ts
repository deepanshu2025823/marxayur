import type { MetadataRoute } from "next";
import { getSetting } from "@/lib/settings";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const p = await getSetting("pwa");
  return {
    id: "/",
    name: p.name,
    short_name: p.shortName,
    description: p.description,
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: p.backgroundColor,
    theme_color: p.themeColor,
    categories: ["health", "medical", "lifestyle"],
    icons: [
      { src: p.icon192, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: p.icon512, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Book Appointment", short_name: "Book", url: "/book/", icons: [{ src: p.icon192, sizes: "192x192" }] },
      { name: "Treatments", url: "/treatments/" },
      { name: "Contact", url: "/contact/" },
    ],
  };
}
