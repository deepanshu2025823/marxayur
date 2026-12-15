import type { MetadataRoute } from "next";
import { getSetting } from "@/lib/settings";
import { siteUrl } from "@/lib/utils";

export const revalidate = 3600;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const g = await getSetting("seo.global");
  const extra: { userAgent: string; allow?: string[]; disallow?: string[] }[] = [];
  // robotsTxtExtra format: lines like "Disallow: /private/" or "Allow: /x" (apply to *)
  const allow: string[] = ["/"];
  const disallow: string[] = ["/admin/", "/doctor/", "/api/", "/booking-status/"];
  for (const line of (g.robotsTxtExtra || "").split("\n")) {
    const [k, ...v] = line.split(":");
    const val = v.join(":").trim();
    if (!val) continue;
    if (/^disallow$/i.test(k.trim())) disallow.push(val);
    if (/^allow$/i.test(k.trim())) allow.push(val);
  }
  return {
    rules: g.noindexSite ? [{ userAgent: "*", disallow: "/" }] : [{ userAgent: "*", allow, disallow }, ...extra],
    sitemap: siteUrl("/sitemap.xml").replace(/\/$/, ""),
    host: siteUrl("/").replace(/\/$/, ""),
  };
}
