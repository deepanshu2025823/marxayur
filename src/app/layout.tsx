import type { Metadata, Viewport } from "next";
import { Manrope, Playfair_Display } from "next/font/google";
import "./globals.css";
import { getSetting } from "@/lib/settings";

const body = Manrope({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const heading = Playfair_Display({ subsets: ["latin"], variable: "--font-heading", display: "swap", weight: ["500", "600", "700"] });

export async function generateMetadata(): Promise<Metadata> {
  const [seo, general] = await Promise.all([getSetting("seo.global"), getSetting("general")]);
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
    applicationName: general.siteName,
    title: { default: seo.defaultTitle, template: seo.titleTemplate || "%s" },
    description: seo.defaultDescription,
    manifest: "/manifest.webmanifest",
    icons: { icon: [{ url: "/favicon.ico" }, { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: general.siteName, statusBarStyle: "default" },
    formatDetection: { telephone: true },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const pwa = await getSetting("pwa");
  return { themeColor: pwa.themeColor, width: "device-width", initialScale: 1, viewportFit: "cover" };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${body.variable} ${heading.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
